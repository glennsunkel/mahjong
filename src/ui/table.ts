import type { ClaimAction, ClaimOptions, GameEvent, HandState, MatchState, TurnAction, TurnOptions } from '../engine/game';
import { PLAYERS, seatWindOf } from '../engine/game';
import { suggestDiscard } from '../engine/bot';
import { EAST, JOKER, buildTiles, kindName, sortTiles, type Tile } from '../engine/tiles';
import { Sound, type CallName } from './audio';
import { WIND_GLYPHS, faceSvg, glyphSvg, miniTile } from './tileArt';

const BASE_W = 60;
const BASE_H = 80;
const RATIO = BASE_H / BASE_W;

interface Placement {
  x: number;
  y: number;
  /** Tile width in pixels. */
  w: number;
  rot: number;
  down: boolean;
  z: number;
  hidden?: boolean;
  cls?: string;
  /** Position in a left-to-right flip wave. */
  wave?: number;
}

interface TileEl {
  el: HTMLElement;
  kind: number;
}

interface Zone {
  x0: number;
  x1: number;
  y0: number;
  cols: number;
  align: 'left' | 'right' | 'center';
}

export interface PlayerInfo {
  name: string;
  detail: string;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const BANNER: Record<CallName, { glyph: string; label: string }> = {
  pong: { glyph: '碰', label: 'Pong' },
  kong: { glyph: '槓', label: 'Kong' },
  chow: { glyph: '吃', label: 'Chow' },
  win: { glyph: '胡', label: 'Mahjong' },
  flower: { glyph: '花', label: 'Bonus' },
  draw: { glyph: '和', label: 'Draw' },
};

export class TableView {
  readonly sound: Sound;
  speed = 1;
  hints = false;
  /** When true, the player taps the wall to take their tile. When false, it comes to the hand by itself. */
  manualDraw = true;
  players: PlayerInfo[] = [];
  match: MatchState | null = null;

  private root: HTMLElement;
  private tileLayer: HTMLElement;
  private plates: HTMLElement[] = [];
  private actions: HTMLElement;
  private bannerLayer: HTMLElement;
  private tip: HTMLElement;
  private wallChip: HTMLElement;
  private wallCount: HTMLElement;
  private roundLabel: HTMLElement;
  private tiles = new Map<number, TileEl>();
  private state: HandState | null = null;
  private dealShown: number[] | null = null;
  private reveal = false;
  private selectedId: number | null = null;
  private hintId: number | null = null;
  private winTileId: number | null = null;
  private claimTileId: number | null = null;
  /** The player's next tile, still on the wall until they tap it. */
  private takePrompt: { id: number; resolve: () => void } | null = null;
  /** Bonus tiles in the player's hand that wait for a tap to be put out. */
  private bonusPrompt: { ids: number[]; resolve: (id: number) => void } | null = null;
  private turnPrompt: { options: TurnOptions; resolve: (a: TurnAction) => void } | null = null;
  private bannerPos: { x: number; y: number }[] = [];
  /** Each tile's place in the wall as it was built, before any tile was taken. */
  private wallIndex = new Map<number, number>();
  /** True while the wash animation drives the tiles frame by frame. */
  private washing = false;
  /** Where each tile was last put, so the next move can start from there. */
  private last = new Map<number, Placement>();
  private settle = new Map<number, number>();
  formatMoney: (points: number) => string = (points) => points.toLocaleString();

  constructor(root: HTMLElement, sound: Sound) {
    this.root = root;
    this.sound = sound;
    this.tileLayer = root.querySelector('.tile-layer')!;
    this.actions = root.querySelector('.actions')!;
    this.bannerLayer = root.querySelector('.banner-layer')!;
    this.tip = root.querySelector('.tip')!;
    this.wallChip = document.querySelector('.wall-chip')!;
    this.wallCount = document.querySelector('.wall-count')!;
    this.roundLabel = document.querySelector('.round-label')!;
    for (let s = 0; s < PLAYERS; s++) {
      const plate = document.createElement('div');
      plate.className = s === 0 ? 'plate own' : 'plate';
      root.querySelector('.plate-layer')!.appendChild(plate);
      this.plates.push(plate);
    }
    for (const t of buildTiles()) {
      const el = document.createElement('div');
      el.className = 'tile is-hidden';
      el.dataset.id = String(t.id);
      el.innerHTML = `<div class="tile-lift"><div class="tile-flip"><div class="tile-face"></div><div class="tile-back"></div></div></div>`;
      this.tileLayer.appendChild(el);
      this.tiles.set(t.id, { el, kind: -1 });
    }
    this.tileLayer.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('.tile');
      if (el) this.onTileClick(Number(el.dataset.id));
    });
    let pending = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => this.render(true));
    }).observe(root);
  }

  private wait(ms: number): Promise<void> {
    return sleep(ms * this.speed);
  }

  /** Attaches a fresh hand: every tile goes back to the wall, face down. */
  attach(state: HandState): void {
    this.state = state;
    this.dealShown = [0, 0, 0];
    this.reveal = false;
    this.selectedId = null;
    this.hintId = null;
    this.winTileId = null;
    this.takePrompt = null;
    this.bonusPrompt = null;
    this.root.classList.remove('await-draw');
    this.claimTileId = null;
    this.turnPrompt = null;
    this.hideActions();
    const all: Tile[] = [...state.wall];
    for (const p of state.players) all.push(...p.hand);
    this.wallIndex.clear();
    state.wall.forEach((t, i) => this.wallIndex.set(t.id, i));
    this.washing = true;
    for (const t of all) {
      const entry = this.tiles.get(t.id)!;
      if (entry.kind !== t.kind) {
        entry.kind = t.kind;
        entry.el.querySelector('.tile-face')!.innerHTML = faceSvg(t.kind, this.hints);
        entry.el.setAttribute('aria-label', kindName(t.kind));
      }
    }
    this.render(true);
  }

  /**
   * Washes the tiles and builds the walls as one continuous movement.
   * Every tile leaves the place it was in, joins a slow swirl in the middle of the table,
   * and then glides to its wall slot. The walls fill in a wave from one end to the other.
   */
  private runWash(targets: Map<number, Placement>, seconds: number): Promise<void> {
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    const cx = W / 2;
    const cy = H * 0.42;
    const rx = Math.min(W * 0.3, H * 0.62);
    const ry = Math.min(H * 0.25, W * 0.42);
    const direction = Math.random() < 0.5 ? 1 : -1;
    const joinTime = Math.min(0.9, seconds * 0.3);
    const ease = (t: number) => {
      const c = Math.min(1, Math.max(0, t));
      return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
    };
    const mix = (from: number, to: number, t: number) => from + (to - from) * t;

    const movers = [...targets].map(([id, target]) => {
      const el = this.tiles.get(id)!.el;
      const known = this.last.get(id);
      const start = known && !known.hidden ? known : { x: cx, y: cy, w: target.w, rot: 0 };
      const order = (this.wallIndex.get(id) ?? 0) / 84;
      const buildStart = seconds * (0.5 + order * 0.3);
      const turns = (0.7 + Math.random() * 0.8) * direction;
      el.className = 'tile down';
      el.style.zIndex = String(100 + Math.floor(Math.random() * 84));
      return {
        el,
        start,
        target,
        angle: Math.random() * Math.PI * 2,
        radius: 0.18 + Math.sqrt(Math.random()) * 0.82,
        turns,
        phase: Math.random() * Math.PI * 2,
        drift: 0.9 + Math.random() * 1.3,
        rot0: Math.random() * 360,
        spin: (Math.random() - 0.5) * 150,
        size: Math.max(target.w * 1.12, 26),
        buildStart,
        buildTime: seconds * 0.2,
        placed: false,
      };
    });

    this.root.classList.add('washing');
    return new Promise<void>((resolve) => {
      const t0 = performance.now();
      const frame = (now: number) => {
        const t = Math.min(seconds, (now - t0) / 1000);
        for (const m of movers) {
          // The swirl slows to a stop just as the tile leaves for its wall slot.
          const swirlT = Math.min(t, m.buildStart);
          const a = m.angle + m.turns * swirlT * 1.9;
          const r = m.radius * (0.78 + 0.22 * Math.sin(swirlT * m.drift + m.phase));
          const sx = cx + Math.cos(a) * rx * r;
          const sy = cy + Math.sin(a) * ry * r;
          const srot = m.rot0 + m.spin * swirlT;
          const join = ease(t / joinTime);
          const build = ease((t - m.buildStart) / m.buildTime);
          const baseRot = mix(m.start.rot, srot, join);
          const nearRot = m.target.rot + 360 * Math.round((baseRot - m.target.rot) / 360);
          const x = mix(mix(m.start.x, sx, join), m.target.x, build);
          const y = mix(mix(m.start.y, sy, join), m.target.y, build);
          const w = mix(mix(m.start.w, m.size, join), m.target.w, build);
          const rot = mix(baseRot, nearRot, build);
          m.el.style.transform = `translate3d(${(x - BASE_W / 2).toFixed(2)}px, ${(y - BASE_H / 2).toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${(w / BASE_W).toFixed(4)})`;
          if (!m.placed && build > 0.6) {
            m.placed = true;
            m.el.style.zIndex = String(m.target.z);
          }
        }
        if (t < seconds) {
          requestAnimationFrame(frame);
          return;
        }
        resolve();
      };
      requestAnimationFrame(frame);
    });
  }

  refreshFaces(): void {
    for (const entry of this.tiles.values()) {
      if (entry.kind >= 0) entry.el.querySelector('.tile-face')!.innerHTML = faceSvg(entry.kind, this.hints);
    }
  }

  clear(): void {
    this.state = null;
    this.hideActions();
    for (const { el } of this.tiles.values()) el.classList.add('is-hidden');
    for (const plate of this.plates) plate.style.display = 'none';
  }

  // ---------------------------------------------------------------- layout

  private layout(): Map<number, Placement> | null {
    const state = this.state;
    if (!state) return null;
    const W = this.root.clientWidth;
    const H = this.root.clientHeight;
    const out = new Map<number, Placement>();

    const u = Math.min(W / 14.75, H / 9.8, 64);
    const th = u * RATIO;
    const pad = Math.max(12, u * 0.24);
    const handY = H - pad - th / 2;
    const mw = u * 0.72;
    const meldY = handY - th / 2 - u * 0.2 - (mw * RATIO) / 2;
    const M = meldY - (mw * RATIO) / 2 - u * 0.25;

    // The walls: three in front of the players on a wide screen, two across the table on a tall one.
    const landscape = W > H * 1.05;
    const stacksPer = landscape ? 14 : 21;
    const ww = landscape ? Math.min(M / 17, 30) : Math.min((W - 28) / 21, 26);
    const lift = ww * 0.24;
    const wallT = ww * RATIO + lift;
    // On a wide screen the top strip is kept free for the line of advice.
    const yTop = landscape ? 34 : wallT + 12;
    const yBot = M - wallT - 10;
    const Mz = yBot - yTop;
    const midY = yTop + Mz / 2;

    const v = Math.min(Mz / 15.4, W / 14, 44);
    const sv = v * 0.88;
    const col1 = 8 + (v * RATIO) / 2;
    const col2 = col1 + (v * RATIO) / 2 + 5 + (sv * RATIO) / 2;
    const wallCol = col2 + (sv * RATIO) / 2 + 9 + (ww * RATIO) / 2;
    const sideW = landscape ? wallCol + (ww * RATIO) / 2 + 12 : col2 + (sv * RATIO) / 2 + 10;
    let cx0 = sideW;
    let cx1 = W - sideW;
    const cw = cx1 - cx0;

    const dA = Math.min(cw / 13.4, Mz / 12.4);
    const dB = Math.min(cw / 8.7, Mz / 17.9);
    const wide = dA >= dB;
    const d = Math.min(Math.max(dA, dB), 50);
    const zoneH = 5.75 * d;
    // On a wide table the play area keeps to the middle, and the side walls stand right beside it.
    const contentW = (wide ? 17 : 9.2) * d;
    if (landscape && contentW < cw) {
      cx0 = W / 2 - contentW / 2;
      cx1 = W / 2 + contentW / 2;
    }
    const wallX = landscape ? Math.max(wallCol, cx0 - 14 - (ww * RATIO) / 2) : wallCol;
    const zones: Zone[] = [];
    if (wide) {
      const gap = Math.max(0, (Mz - 2 * zoneH) / 3);
      const mid = (cx0 + cx1) / 2;
      zones[0] = { x0: cx0, x1: cx1, y0: yTop + gap * 2 + zoneH, cols: 8, align: 'center' };
      zones[1] = { x0: mid + d * 0.3, x1: cx1, y0: yTop + gap, cols: 6, align: 'right' };
      zones[2] = { x0: cx0, x1: mid - d * 0.3, y0: yTop + gap, cols: 6, align: 'left' };
    } else {
      const gap = Math.max(0, (Mz - 3 * zoneH) / 4);
      zones[2] = { x0: cx0, x1: cx1, y0: yTop + gap, cols: 8, align: 'center' };
      zones[1] = { x0: cx0, x1: cx1, y0: yTop + gap * 2 + zoneH, cols: 8, align: 'center' };
      zones[0] = { x0: cx0, x1: cx1, y0: yTop + gap * 3 + zoneH * 2, cols: 8, align: 'center' };
    }

    this.actions.style.bottom = `${H - yBot + 8}px`;
    this.tip.style.top = `${landscape ? 5 : yTop + 6}px`;
    this.bannerPos = [
      { x: W / 2, y: yBot - u * 1.3 },
      { x: cx1 - d * 2.2, y: midY },
      { x: cx0 + d * 2.2, y: midY },
    ];

    // Where a tile sits in the walls, from its place in the wall order. Two tiles make one stack.
    const slot = (index: number, raised: boolean): Placement => {
      const stack = Math.floor(index / 2);
      const seg = Math.floor(stack / stacksPer);
      const k = stack % stacksPer;
      const c = k - (stacksPer - 1) / 2;
      let x: number;
      let y: number;
      let rot = 0;
      if (landscape && seg === 0) {
        x = wallX;
        y = midY + c * ww;
        rot = 90;
      } else if (landscape && seg === 2) {
        x = W - wallX;
        y = midY - c * ww;
        rot = -90;
      } else if (!landscape && seg === 0) {
        x = W / 2 + c * ww;
        y = 8 + lift + (ww * RATIO) / 2;
      } else {
        x = W / 2 + (landscape ? c : -c) * ww;
        y = M - 6 - (ww * RATIO) / 2;
      }
      return { x, y: y - (raised ? lift : 0), w: ww, rot, down: true, z: raised ? 16 : 4, cls: 'wall' };
    };

    // During the deal, hand tiles not yet handed out still sit at the end of the wall.
    const pending: { t: Tile; key: number }[] = [];
    if (this.dealShown) {
      const shownNow = this.dealShown;
      state.players.forEach((p, seat) =>
        p.hand.forEach((t, i) => {
          if (i >= shownNow[seat]) pending.push({ t, key: Math.floor(i / 4) * PLAYERS + ((seat - state.dealer + PLAYERS) % PLAYERS) });
        }),
      );
      // Tiles dealt first come off the very end of the wall.
      pending.sort((x, y) => y.key - x.key);
    }
    const wallPlace = new Map<number, number>();
    state.wall.forEach((t) => wallPlace.set(t.id, this.wallIndex.get(t.id) ?? 0));
    pending.forEach((entry, j) => wallPlace.set(entry.t.id, state.wall.length + j));
    const occupied = new Set(wallPlace.values());
    const atWall = (t: Tile) => {
      const index = wallPlace.get(t.id) ?? 0;
      out.set(t.id, slot(index, index % 2 === 1 && occupied.has(index - 1)));
    };
    state.wall.forEach(atWall);

    const pitchX = d * 1.05;
    const pitchY = d * RATIO * 1.06;
    const headH = d * 1.3;
    const plateW = wide ? d * 4.3 : d * 4.9;

    state.players.forEach((p, seat) => {
      const zone = zones[seat];
      const gridW = zone.cols * pitchX;
      const gx0 =
        zone.align === 'left' ? zone.x0 : zone.align === 'right' ? Math.max(zone.x0, zone.x1 - Math.max(gridW, 9.5 * d)) : (zone.x0 + zone.x1) / 2 - gridW / 2;

      // Name plate.
      const plate = this.plates[seat];
      plate.style.display = '';
      plate.style.left = `${gx0}px`;
      plate.style.top = `${zone.y0}px`;
      plate.style.width = `${plateW}px`;
      plate.style.height = `${headH}px`;
      plate.style.fontSize = `${Math.max(9.5, Math.min(15, d * 0.36))}px`;

      // Bonus tiles beside the plate.
      const bw = d * 0.8;
      const bx0 = gx0 + plateW + d * 0.2 + bw / 2;
      const bRoom = Math.max(gx0 + gridW, zone.align === 'center' ? gx0 + gridW : zone.x1) - bx0 - bw / 2;
      const bPitch = p.bonus.length > 1 ? Math.min(bw * 1.04, bRoom / (p.bonus.length - 1)) : 0;
      p.bonus.forEach((t, i) => out.set(t.id, { x: bx0 + i * bPitch, y: zone.y0 + headH / 2, w: bw, rot: 0, down: false, z: 20 + i }));

      // Discards in rows.
      const rows = Math.max(3, Math.ceil(p.discards.length / zone.cols));
      const gridTop = zone.y0 + headH + d * 0.12 + (d * RATIO) / 2;
      const rowPitch = rows > 3 ? (zoneH - headH - d * 0.12 - d * RATIO) / (rows - 1) : pitchY;
      p.discards.forEach((t, i) => {
        const col = i % zone.cols;
        const row = Math.floor(i / zone.cols);
        const last = state.lastDiscard?.tile.id === t.id;
        out.set(t.id, {
          x: gx0 + pitchX / 2 + col * pitchX,
          y: gridTop + row * rowPitch,
          w: d,
          rot: 0,
          down: false,
          z: 30 + i,
          cls: last ? (this.claimTileId === t.id ? 'last claimable' : 'last') : '',
        });
      });

      const shown = this.dealShown ? this.dealShown[seat] : Infinity;
      const hand = this.reveal && seat !== 0 ? sortTiles(p.hand.slice()) : p.hand;
      const drawnId = this.reveal ? this.winTileId : state.drawnId;
      const body = hand.filter((t) => t.id !== drawnId);
      const drawn = hand.find((t) => t.id === drawnId);
      const ordered = drawn ? [...body, drawn] : body;

      if (seat === 0) {
        const n = ordered.length;
        const total = n * u + (drawn ? u * 0.35 : 0);
        let x = W / 2 - total / 2 + u / 2;
        ordered.forEach((t, i) => {
          if (i >= shown) return atWall(t);
          if (drawn && t === drawn) x += u * 0.35;
          const cls = ['own'];
          if (this.turnPrompt) cls.push('playable');
          if (this.selectedId === t.id) cls.push('selected');
          if (this.hintId === t.id) cls.push('hint');
          if (this.bonusPrompt?.ids.includes(t.id)) cls.push('pick');
          if (this.reveal && this.winTileId === t.id) cls.push('win-tile');
          out.set(t.id, { x, y: handY, w: u, rot: 0, down: this.dealShown !== null, z: 200 + i, cls: cls.join(' '), wave: drawn && t === drawn ? 0 : i });
          x += u;
        });

        // Sets on the table, in a row above the hand.
        let len = 0;
        for (const m of p.melds) len += m.tiles.length * mw * 1.03 + mw * 0.35;
        let mx = W / 2 - (len - mw * 0.35) / 2 + mw / 2;
        p.melds.forEach((m, mi) => {
          m.tiles.forEach((t, ti) => {
            const down = m.concealed && !this.reveal && (ti === 0 || ti === 3);
            out.set(t.id, { x: mx, y: meldY, w: mw, rot: 0, down, z: 100 + mi * 4 + ti });
            mx += mw * 1.03;
          });
          mx += mw * 0.35;
        });
      } else {
        const left = seat === 2;
        const rot = left ? 90 : -90;
        const hx = left ? col1 : W - col1;
        const n = ordered.length;
        const span = (n - 1) * v + (drawn ? v * 0.4 : 0);
        let y = midY - span / 2;
        ordered.forEach((t, i) => {
          if (i >= shown) return atWall(t);
          if (drawn && t === drawn) y += v * 0.4;
          out.set(t.id, {
            x: hx,
            y,
            w: v,
            rot,
            down: !this.reveal,
            z: 60 + i,
            cls: this.reveal && this.winTileId === t.id ? 'win-tile' : '',
          });
          y += v;
        });

        const mx = left ? col2 : W - col2;
        let count = 0;
        for (const m of p.melds) count += m.tiles.length;
        const gapM = sv * 0.35;
        const natural = count * sv + Math.max(0, p.melds.length - 1) * gapM;
        const squeeze = natural > Mz - 12 ? (Mz - 12) / natural : 1;
        let my = midY - (natural * squeeze) / 2 + (sv * squeeze) / 2;
        p.melds.forEach((m, mi) => {
          m.tiles.forEach((t, ti) => {
            const down = m.concealed && !this.reveal && (ti === 0 || ti === 3);
            out.set(t.id, { x: mx, y: my, w: sv, rot, down, z: 40 + mi * 4 + ti });
            my += sv * squeeze;
          });
          my += gapM * squeeze;
        });
      }
    });

    // The player's next tile waits on the wall, glowing, until they take it.
    if (this.takePrompt) {
      const index = this.wallIndex.get(this.takePrompt.id) ?? 0;
      const place = slot(index, index % 2 === 1 && occupied.has(index - 1));
      out.set(this.takePrompt.id, { ...place, z: place.z + 30, cls: 'wall take' });
    }

    return out;
  }

  render(instant = false): void {
    if (!this.state) return;
    if (this.washing) {
      // The wash animation owns the tiles; only the name plates follow the layout.
      this.layout();
      this.renderPlates();
      this.wallCount.textContent = String(this.tiles.size);
      return;
    }
    const placements = this.layout();
    if (!placements) return;
    this.root.classList.toggle('no-anim', instant);
    const flight = 560 * this.speed;
    for (const [id, pl] of placements) {
      const { el } = this.tiles.get(id)!;
      const before = this.last.get(id);
      const s = pl.w / BASE_W;
      el.style.transform = `translate3d(${(pl.x - BASE_W / 2).toFixed(1)}px, ${(pl.y - BASE_H / 2).toFixed(1)}px, 0) rotate(${pl.rot}deg) scale(${s.toFixed(4)})`;
      el.className = `tile${pl.down ? ' down' : ''}${pl.hidden ? ' is-hidden' : ''}${pl.cls ? ` ${pl.cls}` : ''}`;
      const far = !instant && before !== undefined && Math.hypot(pl.x - before.x, pl.y - before.y) > Math.max(pl.w, before.w) * 1.5;
      if (far) {
        // A tile in flight rides above everything, rises a little off the table, and lands softly.
        clearTimeout(this.settle.get(id));
        el.style.zIndex = String(1000 + pl.z);
        this.settle.set(
          id,
          window.setTimeout(() => {
            el.style.zIndex = String(pl.z);
            this.settle.delete(id);
          }, flight * 0.82),
        );
        (el.firstElementChild as HTMLElement).animate(
          [
            { transform: 'translateY(0) scale(1)', easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
            { transform: 'translateY(-7px) scale(1.13)', offset: 0.42, easing: 'cubic-bezier(0.5, 0, 0.5, 1)' },
            { transform: 'translateY(0) scale(1)' },
          ],
          { duration: flight },
        );
      } else if (instant || !this.settle.has(id)) {
        el.style.zIndex = String(pl.z);
      }
      el.style.setProperty('--wave', String(pl.wave ?? 0));
      this.last.set(id, pl);
    }
    if (instant) {
      // Force the browser to apply the positions before animation is switched back on.
      void this.root.offsetWidth;
      this.root.classList.remove('no-anim');
    }
    this.renderPlates();
    this.wallCount.textContent = String(this.state.wall.length + (this.takePrompt ? 1 : 0));
    this.wallChip.classList.toggle('low', this.state.wall.length <= 8);
  }

  private renderPlates(): void {
    const state = this.state!;
    const match = this.match;
    state.players.forEach((_, seat) => {
      const wind = seatWindOf(state, seat);
      const plate = this.plates[seat];
      const dealer = state.dealer === seat;
      const score = match ? match.scores[seat] : 0;
      const html =
        `<span class="plate-wind${dealer ? ' dealer' : ''}">${glyphSvg(WIND_GLYPHS[wind - EAST], 'currentColor')}</span>` +
        `<span class="plate-text"><span class="plate-name">${this.players[seat]?.name ?? ''}</span>` +
        `<span class="plate-score${score < 0 ? ' owing' : ''}">${this.formatMoney(score)}</span></span>` +
        (dealer ? `<span class="plate-dealer">Dealer</span>` : '');
      if (plate.dataset.html !== html) {
        plate.innerHTML = html;
        plate.dataset.html = html;
      }
      plate.title = `${this.players[seat]?.name} · ${this.players[seat]?.detail}${dealer ? ' · Dealer' : ''}`;
      plate.classList.toggle('active', state.turn === seat && !this.reveal && this.dealShown === null);
    });
    if (match) {
      const round = ['East', 'South', 'West'][match.round] ?? 'East';
      this.roundLabel.innerHTML = `<span class="round-wind">${glyphSvg(WIND_GLYPHS[match.round] ?? '東', 'currentColor')}</span><span>${round}<span class="wide-only"> round</span> · Hand ${match.handNumber}</span>`;
    }
  }

  // ---------------------------------------------------------------- events

  private banner(seat: number, call: CallName): void {
    const pos = this.bannerPos[seat];
    if (!pos) return;
    const b = BANNER[call];
    const el = document.createElement('div');
    el.className = `banner banner-${call}${seat === 0 ? ' own' : ''}`;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.innerHTML = `<span class="banner-glyph">${glyphSvg(b.glyph, 'currentColor')}</span><span class="banner-label">${b.label}</span>`;
    this.bannerLayer.appendChild(el);
    setTimeout(() => el.remove(), 1700);
  }

  async onEvent(e: GameEvent, state: HandState): Promise<void> {
    this.state = state;
    switch (e.type) {
      case 'deal': {
        // Wash the tiles and build the walls in one flowing movement.
        this.dealShown = [0, 0, 0];
        this.washing = false;
        const walls = this.layout();
        this.washing = true;
        this.renderPlates();
        if (walls) {
          const seconds = 3.4 * this.speed;
          this.sound.shuffle(seconds * 0.72);
          setTimeout(() => this.sound.buildWalls(seconds * 0.3), seconds * 620);
          await this.runWash(walls, seconds);
          for (const [id, pl] of walls) this.last.set(id, pl);
        }
        this.washing = false;
        this.render(true);
        this.root.classList.remove('washing');
        await this.wait(260);
        const shown = [0, 0, 0];
        this.dealShown = shown;
        // Four tiles at a time for three rounds, then one each. Tiles leave the wall one by one.
        for (const batch of [4, 4, 4, 1]) {
          for (let i = 0; i < PLAYERS; i++) {
            const seat = (state.dealer + i) % PLAYERS;
            for (let n = 0; n < batch; n++) {
              shown[seat]++;
              this.render();
              if (n % 2 === 0) this.sound.place();
              await this.wait(46);
            }
            await this.wait(batch === 1 ? 30 : 95);
          }
        }
        await this.wait(420);
        this.dealShown = null;
        this.render();
        this.sound.place();
        await this.wait(760);
        break;
      }
      case 'bonus':
        this.render();
        this.sound.call('flower');
        this.banner(e.seat, 'flower');
        await this.wait(520);
        break;
      case 'draw':
        if (e.seat === 0 && this.manualDraw && state.drawnId !== null) await this.promptTake(state.drawnId);
        this.render();
        this.sound.draw();
        await this.wait(e.seat === 0 ? 300 : 400);
        break;
      case 'discard':
        this.selectedId = null;
        this.hintId = null;
        this.render();
        setTimeout(() => this.sound.discard(), 360 * this.speed);
        await this.wait(e.seat === 0 ? 520 : 700);
        break;
      case 'claim':
        this.claimTileId = null;
        this.banner(e.seat, e.call);
        this.sound.call(e.call);
        this.render();
        this.sound.meld();
        await this.wait(900);
        break;
      case 'swap':
        this.render();
        this.sound.meld();
        await this.wait(650);
        break;
      case 'kong':
        this.banner(e.seat, 'kong');
        this.sound.call('kong');
        this.render();
        this.sound.meld();
        await this.wait(900);
        break;
      case 'win':
        this.hideActions();
        this.reveal = true;
        this.winTileId = e.result.winningTileId;
        this.banner(e.result.winner!, 'win');
        this.sound.call('win');
        this.render();
        await this.wait(2100);
        break;
      case 'exhausted':
        this.hideActions();
        this.reveal = true;
        this.banner(0, 'draw');
        this.sound.call('draw');
        this.render();
        await this.wait(1700);
        break;
    }
  }

  // ---------------------------------------------------------------- the human player

  private hideActions(): void {
    this.actions.innerHTML = '';
    this.actions.classList.remove('show');
    this.tip.classList.remove('show');
  }

  private showActions(buttons: { html: string; cls: string; onClick: () => void }[], tip: string): void {
    this.actions.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = `act ${b.cls}`;
      el.innerHTML = b.html;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.sound.unlock();
        b.onClick();
      });
      this.actions.appendChild(el);
    }
    this.actions.classList.toggle('show', buttons.length > 0);
    this.tip.textContent = tip;
    this.tip.classList.toggle('show', tip !== '');
  }

  private callButton(glyph: string, label: string): string {
    return `<span class="act-glyph">${glyphSvg(glyph, 'currentColor')}</span><span class="act-label">${label}</span>`;
  }

  /** Leaves the player's next tile on the wall, glowing, and waits for a tap on the wall. */
  private promptTake(id: number): Promise<void> {
    return new Promise<void>((resolve) => {
      this.takePrompt = { id, resolve };
      this.root.classList.add('await-draw');
      this.showActions([], 'Your turn — tap the glowing tile on the wall');
      this.render();
    });
  }

  private onTileClick(id: number): void {
    const state = this.state;
    const take = this.takePrompt;
    if (take && state) {
      // A tap anywhere on the wall counts, because wall tiles are small on a phone.
      if (id !== take.id && !state.wall.some((t) => t.id === id)) return;
      this.sound.unlock();
      this.takePrompt = null;
      this.root.classList.remove('await-draw');
      this.hideActions();
      take.resolve();
      return;
    }
    const bonus = this.bonusPrompt;
    if (bonus) {
      if (!bonus.ids.includes(id)) return;
      this.sound.unlock();
      this.bonusPrompt = null;
      this.hideActions();
      bonus.resolve(id);
      return;
    }
    const prompt = this.turnPrompt;
    if (!prompt || !state) return;
    if (!state.players[0].hand.some((t) => t.id === id)) return;
    this.sound.unlock();
    if (this.selectedId === id) {
      this.turnPrompt = null;
      this.hideActions();
      prompt.resolve({ type: 'discard', tileId: id });
      return;
    }
    this.selectedId = id;
    this.sound.select();
    this.render();
  }

  /** Makes the bonus tiles in the player's hand glow and waits for a tap on one of them. */
  promptBonus(state: HandState, tiles: Tile[]): Promise<number> {
    this.state = state;
    return new Promise<number>((resolve) => {
      this.bonusPrompt = { ids: tiles.map((t) => t.id), resolve };
      const many = tiles.length > 1;
      this.showActions([], many ? 'Tap each glowing bonus tile to put it out' : 'Tap the glowing bonus tile to put it out');
      this.render();
    });
  }

  promptTurn(state: HandState, options: TurnOptions): Promise<TurnAction> {
    this.state = state;
    return new Promise<TurnAction>((resolve) => {
      const done = (a: TurnAction) => {
        this.turnPrompt = null;
        this.hideActions();
        resolve(a);
      };
      this.turnPrompt = { options, resolve };
      const buttons: { html: string; cls: string; onClick: () => void }[] = [];
      if (options.canWin) buttons.push({ html: this.callButton('胡', 'Win'), cls: 'act-win', onClick: () => done({ type: 'win' }) });
      for (const k of options.kongs) {
        buttons.push({
          html: this.callButton('槓', 'Kong') + miniTile(k, this.hints),
          cls: 'act-call',
          onClick: () => done({ type: 'kong', kind: k }),
        });
      }
      for (const swap of options.swaps) {
        buttons.push({
          html: `<span class="act-label">Take back Fei</span><span class="act-tiles">${miniTile(swap.kind, this.hints)}${miniTile(JOKER, this.hints, 'claimed')}</span>`,
          cls: 'act-call',
          onClick: () => done({ type: 'swap', meld: swap.meld, kind: swap.kind }),
        });
      }
      buttons.push({
        html: `<span class="act-label">Hint</span>`,
        cls: 'act-ghost',
        onClick: () => {
          this.hintId = suggestDiscard(state, 0, Math.random).id;
          this.render();
        },
      });
      this.showActions(buttons, 'Your turn — tap a tile to lift it, tap again to discard');
      this.render();
    });
  }

  promptClaim(state: HandState, options: ClaimOptions): Promise<ClaimAction> {
    this.state = state;
    return new Promise<ClaimAction>((resolve) => {
      const done = (a: ClaimAction) => {
        this.claimTileId = null;
        this.hideActions();
        this.render();
        resolve(a);
      };
      const buttons: { html: string; cls: string; onClick: () => void }[] = [];
      if (options.canWin) buttons.push({ html: this.callButton('胡', 'Win'), cls: 'act-win', onClick: () => done({ type: 'win' }) });
      // When a joker would be used, the button shows the tiles, so the joker is not spent by surprise.
      const withJoker = (tiles: Tile[]) =>
        tiles.some((t) => t.kind === JOKER)
          ? `<span class="act-tiles">${[...tiles.map((t) => miniTile(t.kind, this.hints)), miniTile(options.tile.kind, this.hints, 'claimed')].join('')}</span>`
          : '';
      if (options.canKong) buttons.push({ html: this.callButton('槓', 'Kong') + withJoker(options.kongTiles), cls: 'act-call', onClick: () => done({ type: 'kong' }) });
      if (options.canPong) buttons.push({ html: this.callButton('碰', 'Pong') + withJoker(options.pongTiles), cls: 'act-call', onClick: () => done({ type: 'pong' }) });
      for (const [a, b] of options.chows) {
        // A joker is shown in the place it fills.
        const d = options.tile.kind;
        const spot = (t: Tile) => {
          if (t.kind !== JOKER) return t.kind;
          const real = (t === a ? b : a).kind;
          if (t === a) return real === d - 1 ? d - 2 : real === d + 1 ? d - 1 : d + 1;
          return real === d - 2 ? d - 1 : real === d - 1 ? d + 1 : d + 2;
        };
        const trio = [a, b, options.tile].sort((x, y) => spot(x) - spot(y));
        const tiles = trio.map((t) => miniTile(t.kind, this.hints, t.id === options.tile.id ? 'claimed' : '')).join('');
        buttons.push({
          html: this.callButton('吃', 'Chow') + `<span class="act-tiles">${tiles}</span>`,
          cls: 'act-call',
          onClick: () => done({ type: 'chow', tileIds: [a.id, b.id] }),
        });
      }
      buttons.push({ html: `<span class="act-label">Pass</span>`, cls: 'act-ghost', onClick: () => done({ type: 'pass' }) });
      this.claimTileId = options.tile.id;
      this.showActions(buttons, `${this.players[options.from]?.name ?? 'Opponent'} discarded ${kindName(options.tile.kind)}`);
      this.render();
    });
  }
}
