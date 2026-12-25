/**
 * Saved progress.
 *
 * Everything is written to the device first, so the game works without a connection.
 * When a player is signed in, each saved item is also copied to their account and
 * items changed on another device are copied back.
 *
 * No browser or network code lives here: the device storage and the account storage are passed in.
 */

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** One saved item as the account holds it. A null value means the item was removed. */
export interface CloudDoc {
  key: string;
  value: unknown;
  updatedAt: number;
}

export interface CloudBackend {
  load(): Promise<CloudDoc[]>;
  save(doc: CloudDoc): Promise<void>;
}

/** Combines two copies of one item. `newer` is the copy saved last. */
export type Merger = (newer: unknown, older: unknown) => unknown;

export type SyncState = 'device' | 'saved' | 'pending' | 'syncing' | 'offline';

interface Meta {
  /** When the item was last changed, in milliseconds. */
  t: number;
  /** True when the account does not have this version yet. */
  dirty: boolean;
}

const ROOT = 'mahjong3.';
const META = '~meta';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class SaveStore {
  /** Called after a sync changed items on this device, with their keys. */
  onChange: (keys: string[]) => void = () => {};
  /** Called when the sync state changes. */
  onState: (state: SyncState) => void = () => {};

  private userId: string | null = null;
  private cloud: CloudBackend | null = null;
  private state: SyncState = 'device';
  private running: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private storage: KeyValue,
    private mergers: Record<string, Merger> = {},
    private now: () => number = Date.now,
    /** How long to wait after a change before copying it to the account. */
    private delayMs = 1500,
  ) {}

  get syncState(): SyncState {
    return this.state;
  }

  get signedIn(): boolean {
    return this.userId !== null;
  }

  // ---------------------------------------------------------------- reading and writing

  private prefix(): string {
    return this.userId === null ? ROOT : `${ROOT}u.${this.userId}.`;
  }

  private read(fullKey: string): unknown {
    try {
      const raw = this.storage.getItem(fullKey);
      return raw === null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  private write(fullKey: string, value: unknown): void {
    try {
      if (value === null || value === undefined) this.storage.removeItem(fullKey);
      else this.storage.setItem(fullKey, JSON.stringify(value));
    } catch {
      // Storage can be full or blocked. The game still works without saving.
    }
  }

  private meta(): Record<string, Meta> {
    const m = this.read(this.prefix() + META);
    return m && typeof m === 'object' ? (m as Record<string, Meta>) : {};
  }

  /** The saved value, or undefined when there is none. */
  peek(key: string): unknown {
    const v = this.read(this.prefix() + key);
    return v === null ? undefined : v;
  }

  /** The saved value laid over the fallback, so new fields get their starting values. */
  get<T>(key: string, fallback: T): T {
    const v = this.peek(key);
    if (v === undefined) return fallback;
    return typeof v === 'object' && !Array.isArray(v) ? ({ ...fallback, ...(v as object) } as T) : (v as T);
  }

  set(key: string, value: unknown): void {
    // Saving the same value again is not a change, so nothing is sent to the account.
    if (same(this.peek(key) ?? null, value ?? null)) return;
    this.write(this.prefix() + key, value);
    if (this.userId === null) return;
    const meta = this.meta();
    meta[key] = { t: Math.max(this.now(), (meta[key]?.t ?? 0) + 1), dirty: true };
    this.write(this.prefix() + META, meta);
    this.setState('pending');
    this.schedule();
  }

  remove(key: string): void {
    this.set(key, null);
  }

  // ---------------------------------------------------------------- accounts

  /**
   * Switches to the saved items of a signed-in player.
   * Progress made on this device before signing in is carried into the account.
   */
  useAccount(userId: string, cloud: CloudBackend, guestKeys: string[]): void {
    const guest: [string, unknown][] = [];
    this.userId = null;
    for (const key of guestKeys) {
      const v = this.peek(key);
      if (v !== undefined) guest.push([key, v]);
    }
    this.userId = userId;
    this.cloud = cloud;
    const meta = this.meta();
    for (const [key, value] of guest) {
      const mine = this.peek(key);
      if (mine === undefined && !meta[key]) {
        // Marked as very old, so a copy already in the account wins. Shared progress is still combined.
        this.write(this.prefix() + key, value);
        meta[key] = { t: 1, dirty: true };
      } else if (mine !== undefined && this.mergers[key]) {
        const merged = this.mergers[key](mine, value);
        if (!same(merged, mine)) {
          this.write(this.prefix() + key, merged);
          meta[key] = { t: Math.max(this.now(), meta[key].t + 1), dirty: true };
        }
      }
    }
    this.write(this.prefix() + META, meta);
    this.setState('pending');
  }

  /** Back to playing without an account. The account's items stay on the device for the next sign-in. */
  useGuest(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.userId = null;
    this.cloud = null;
    this.setState('device');
  }

  // ---------------------------------------------------------------- copying to and from the account

  private setState(state: SyncState): void {
    if (state === this.state) return;
    this.state = state;
    this.onState(state);
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.delayMs);
  }

  private queue(job: () => Promise<void>): Promise<void> {
    const userId = this.userId;
    const next = this.running.then(async () => {
      // The player may have signed out, or in as someone else, while this waited.
      if (this.userId !== userId || !this.cloud) return;
      this.setState('syncing');
      try {
        await job();
        if (this.userId !== userId) return;
        this.setState(Object.values(this.meta()).some((m) => m.dirty) ? 'pending' : 'saved');
      } catch {
        if (this.userId === userId) this.setState('offline');
      }
    });
    this.running = next;
    return next;
  }

  /** Marks an item as copied, unless it changed again while the copy was on its way. */
  private clean(key: string, t: number): void {
    const meta = this.meta();
    if (meta[key] && meta[key].t === t) {
      meta[key].dirty = false;
      this.write(this.prefix() + META, meta);
    }
  }

  /** Copies the items changed on this device to the account. */
  flush(): Promise<void> {
    if (!this.cloud) return Promise.resolve();
    const cloud = this.cloud;
    return this.queue(async () => {
      for (const [key, m] of Object.entries(this.meta())) {
        if (!m.dirty) continue;
        await cloud.save({ key, value: this.peek(key) ?? null, updatedAt: m.t });
        this.clean(key, m.t);
      }
    });
  }

  /** Brings this device and the account to the same state, in both directions. */
  sync(): Promise<void> {
    if (!this.cloud) return Promise.resolve();
    const cloud = this.cloud;
    return this.queue(async () => {
      const remote = new Map<string, CloudDoc>();
      for (const doc of await cloud.load()) {
        const seen = remote.get(doc.key);
        if (!seen || doc.updatedAt > seen.updatedAt) remote.set(doc.key, doc);
      }
      const changed: string[] = [];
      for (const key of new Set([...Object.keys(this.meta()), ...remote.keys()])) {
        const m = this.meta()[key];
        const r = remote.get(key);
        const mine = this.peek(key) ?? null;
        if (!m) {
          // Only the account has it.
          this.write(this.prefix() + key, r!.value);
          this.stamp(key, r!.updatedAt, false);
          if (r!.value !== null) changed.push(key);
          continue;
        }
        if (!r) {
          await cloud.save({ key, value: mine, updatedAt: m.t });
          this.clean(key, m.t);
          continue;
        }
        const localNewer = m.t >= r.updatedAt;
        let value = localNewer ? mine : r.value;
        const merger = this.mergers[key];
        if (merger && mine !== null && r.value !== null) value = merger(value, localNewer ? r.value : mine);
        const t = Math.max(m.t, r.updatedAt);
        if (!same(value, mine)) {
          this.write(this.prefix() + key, value);
          changed.push(key);
        }
        const push = !same(value, r.value) || (localNewer && m.t !== r.updatedAt && m.dirty);
        this.stamp(key, t, push);
        if (push) {
          await cloud.save({ key, value, updatedAt: t });
          this.clean(key, t);
        }
      }
      if (changed.length > 0) this.onChange(changed);
    });
  }

  private stamp(key: string, t: number, dirty: boolean): void {
    const meta = this.meta();
    meta[key] = { t, dirty };
    this.write(this.prefix() + META, meta);
  }
}

/** A device-only store for tests and for browsers that block storage. */
export function memoryStorage(): KeyValue {
  const items = new Map<string, string>();
  return {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
  };
}
