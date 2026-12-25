import { describe, expect, it } from 'vitest';
import { SaveStore, memoryStorage, type CloudBackend, type CloudDoc, type KeyValue } from '../src/save/store';
import { combineBest, combineSettings } from '../src/save/merge';

/** An account's storage, kept in memory. `online = false` makes every call fail. */
function fakeCloud() {
  const docs = new Map<string, CloudDoc>();
  const cloud: CloudBackend & { docs: Map<string, CloudDoc>; online: boolean; saves: number } = {
    docs,
    online: true,
    saves: 0,
    async load() {
      if (!cloud.online) throw new Error('offline');
      return [...docs.values()].map((d) => structuredClone(d));
    },
    async save(doc) {
      if (!cloud.online) throw new Error('offline');
      cloud.saves++;
      docs.set(doc.key, structuredClone(doc));
    },
  };
  return cloud;
}

const MERGERS = { settings: combineSettings, 'solitaire.best': combineBest };
const GUEST_KEYS = ['settings', 'match', 'solitaire.game', 'solitaire.best'];

function device(storage: KeyValue = memoryStorage(), clock = { t: 1000 }) {
  const store = new SaveStore(storage, MERGERS, () => clock.t++, 5);
  return { store, storage, clock };
}

describe('saved progress on the device', () => {
  it('keeps using the keys the game used before accounts existed', () => {
    const storage = memoryStorage();
    storage.setItem('mahjong3.settings', JSON.stringify({ solCleared: 4 }));
    const { store } = device(storage);
    expect(store.get('settings', { solCleared: 0, speed: 1 })).toEqual({ solCleared: 4, speed: 1 });
    store.set('match', { handNumber: 3 });
    expect(JSON.parse(storage.getItem('mahjong3.match')!)).toEqual({ handNumber: 3 });
  });

  it('gives the fallback when nothing is saved, and after a removal', () => {
    const { store } = device();
    expect(store.get('match', null)).toBeNull();
    store.set('match', { handNumber: 1 });
    store.remove('match');
    expect(store.get('match', null)).toBeNull();
  });
});

describe('saved progress in an account', () => {
  it('copies changes to the account', async () => {
    const { store } = device();
    const cloud = fakeCloud();
    store.useAccount('ann', cloud, GUEST_KEYS);
    await store.sync();
    store.set('career.1', { wallet: 5000 });
    expect(store.syncState).toBe('pending');
    await store.flush();
    expect(cloud.docs.get('career.1')?.value).toEqual({ wallet: 5000 });
    expect(store.syncState).toBe('saved');
  });

  it('brings a career to a second device', async () => {
    const cloud = fakeCloud();
    const first = device();
    first.store.useAccount('ann', cloud, GUEST_KEYS);
    first.store.set('career.1', { wallet: 6200 });
    await first.store.flush();

    const second = device();
    const changed: string[] = [];
    second.store.onChange = (keys) => changed.push(...keys);
    second.store.useAccount('ann', cloud, GUEST_KEYS);
    await second.store.sync();
    expect(second.store.get('career.1', null)).toEqual({ wallet: 6200 });
    expect(changed).toContain('career.1');
  });

  it('keeps the copy that was saved last when two devices changed the same item', async () => {
    const cloud = fakeCloud();
    const clock = { t: 1000 };
    const a = device(memoryStorage(), clock);
    const b = device(memoryStorage(), clock);
    a.store.useAccount('ann', cloud, GUEST_KEYS);
    b.store.useAccount('ann', cloud, GUEST_KEYS);
    a.store.set('career.1', { wallet: 1 });
    await a.store.flush();
    b.store.set('career.1', { wallet: 2 });
    await b.store.sync();
    await a.store.sync();
    expect(a.store.get('career.1', null)).toEqual({ wallet: 2 });
    expect(cloud.docs.get('career.1')?.value).toEqual({ wallet: 2 });
  });

  it('keeps changes made without a connection and sends them later', async () => {
    const { store } = device();
    const cloud = fakeCloud();
    store.useAccount('ann', cloud, GUEST_KEYS);
    cloud.online = false;
    store.set('career.1', { wallet: 4100 });
    await store.flush();
    expect(store.syncState).toBe('offline');
    expect(store.get('career.1', null)).toEqual({ wallet: 4100 });
    cloud.online = true;
    await store.sync();
    expect(cloud.docs.get('career.1')?.value).toEqual({ wallet: 4100 });
    expect(store.syncState).toBe('saved');
  });

  it('removes an item on every device', async () => {
    const cloud = fakeCloud();
    const a = device();
    const b = device();
    a.store.useAccount('ann', cloud, GUEST_KEYS);
    b.store.useAccount('ann', cloud, GUEST_KEYS);
    a.store.set('career.2', { wallet: 10 });
    await a.store.flush();
    await b.store.sync();
    a.clock.t = b.clock.t = 5000;
    b.store.remove('career.2');
    await b.store.flush();
    await a.store.sync();
    expect(a.store.get('career.2', null)).toBeNull();
  });

  it('does not send anything when nothing changed', async () => {
    const { store } = device();
    const cloud = fakeCloud();
    store.useAccount('ann', cloud, GUEST_KEYS);
    store.set('career.1', { wallet: 1 });
    await store.sync();
    const before = cloud.saves;
    await store.sync();
    await store.flush();
    expect(cloud.saves).toBe(before);
  });

  it('keeps two accounts on one device apart', async () => {
    const storage = memoryStorage();
    const { store } = device(storage);
    store.useAccount('ann', fakeCloud(), GUEST_KEYS);
    store.set('career.1', { name: 'Ann' });
    store.useGuest();
    expect(store.get('career.1', null)).toBeNull();
    store.useAccount('ben', fakeCloud(), GUEST_KEYS);
    expect(store.get('career.1', null)).toBeNull();
    store.useAccount('ann', fakeCloud(), GUEST_KEYS);
    expect(store.get('career.1', null)).toEqual({ name: 'Ann' });
  });
});

describe('progress made before signing in', () => {
  it('is carried into a new account', async () => {
    const { store } = device();
    store.set('settings', { solCleared: 5, speed: 2 });
    store.set('solitaire.best', { stones: { timeMs: 90000, moves: 40 } });
    const cloud = fakeCloud();
    store.useAccount('ann', cloud, GUEST_KEYS);
    await store.sync();
    expect(store.get('settings', { solCleared: 0 })).toMatchObject({ solCleared: 5, speed: 2 });
    expect(cloud.docs.get('solitaire.best')?.value).toEqual({ stones: { timeMs: 90000, moves: 40 } });
  });

  it('is combined with an account that already has progress: the further level and the better times are kept', async () => {
    const cloud = fakeCloud();
    cloud.docs.set('settings', { key: 'settings', value: { solCleared: 3, speed: 0.5 }, updatedAt: 500 });
    cloud.docs.set('solitaire.best', { key: 'solitaire.best', value: { stones: { timeMs: 60000, moves: 50 }, pyramid: { timeMs: 200000, moves: 80 } }, updatedAt: 500 });
    const { store } = device();
    store.set('settings', { solCleared: 7, speed: 2 });
    store.set('solitaire.best', { stones: { timeMs: 90000, moves: 40 }, turtle: { timeMs: 300000, moves: 90 } });
    store.useAccount('ann', cloud, GUEST_KEYS);
    await store.sync();
    // The account's own settings win, but the level reached is never lowered.
    expect(store.get('settings', {})).toEqual({ solCleared: 7, speed: 0.5 });
    expect(store.get('solitaire.best', {})).toEqual({ stones: { timeMs: 60000, moves: 50 }, pyramid: { timeMs: 200000, moves: 80 }, turtle: { timeMs: 300000, moves: 90 } });
    expect(cloud.docs.get('settings')?.value).toEqual({ solCleared: 7, speed: 0.5 });
  });

  it('stays on the device for playing without an account', () => {
    const { store } = device();
    store.set('settings', { solCleared: 5 });
    store.useAccount('ann', fakeCloud(), GUEST_KEYS);
    store.set('settings', { solCleared: 9 });
    store.useGuest();
    expect(store.get('settings', {})).toEqual({ solCleared: 5 });
  });
});
