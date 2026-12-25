/**
 * Mahjong Solitaire rules. No browser code here, so everything can be tested.
 *
 * Faces:
 *  0-8   dots 1-9
 *  9-17  bamboo 1-9
 *  18-26 characters 1-9
 *  27-30 winds East, South, West, North
 *  31-33 dragons Red, Green, White
 *  34    flower
 *  38    season
 *
 * The four flowers all carry the same picture, and so do the four seasons,
 * so two tiles match exactly when they look the same.
 * Faces 35-37 and 39-41 are older pictures. A saved game that holds them is changed to 34 and 38.
 */
import { shuffle, type Rng } from '../engine/tiles';
import type { Layout, Slot } from './layouts';

export const FLOWER_START = 34;
export const SEASON_START = 38;
export const FACE_COUNT = 42;
export const FULL_SET = 144;

/** Two tiles match when their keys are equal. Each key is one picture. */
export function matchKey(face: number): number {
  if (face >= SEASON_START) return SEASON_START;
  if (face >= FLOWER_START) return FLOWER_START;
  return face;
}

const SUIT_NAMES = ['Dots', 'Bamboo', 'Characters'];
const HONOUR_NAMES = ['East', 'South', 'West', 'North', 'Red Dragon', 'Green Dragon', 'White Dragon'];

export function faceName(face: number): string {
  if (face < 27) return `${(face % 9) + 1} ${SUIT_NAMES[Math.floor(face / 9)]}`;
  if (face < FLOWER_START) return HONOUR_NAMES[face - 27];
  return face >= SEASON_START ? 'Season' : 'Flower';
}

/** For every place: the places that lie on it, and its neighbours to the left and right on the same layer. */
export interface Topology {
  above: number[][];
  left: number[][];
  right: number[][];
}

export function buildTopology(slots: Slot[]): Topology {
  const above: number[][] = slots.map(() => []);
  const left: number[][] = slots.map(() => []);
  const right: number[][] = slots.map(() => []);
  for (let i = 0; i < slots.length; i++) {
    const a = slots[i];
    for (let j = 0; j < slots.length; j++) {
      if (i === j) continue;
      const b = slots[j];
      if (Math.abs(a.y - b.y) >= 2) continue;
      if (b.z === a.z + 1 && Math.abs(a.x - b.x) < 2) above[i].push(j);
      if (b.z === a.z && b.x === a.x - 2) left[i].push(j);
      if (b.z === a.z && b.x === a.x + 2) right[i].push(j);
    }
  }
  return { above, left, right };
}

export function isFree(topo: Topology, alive: boolean[], i: number): boolean {
  if (!alive[i]) return false;
  if (topo.above[i].some((j) => alive[j])) return false;
  return !topo.left[i].some((j) => alive[j]) || !topo.right[i].some((j) => alive[j]);
}

export function freePlaces(topo: Topology, alive: boolean[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < alive.length; i++) if (isFree(topo, alive, i)) out.push(i);
  return out;
}

/**
 * Finds an order in which the standing places can be cleared two at a time.
 * Each try picks two free places at random and takes them away, until none are left or the try is stuck.
 * Returns the pairs in removal order, or null when no try worked.
 */
export function findRemovalOrder(topo: Topology, standing: boolean[], rng: Rng, tries = 400): [number, number][] | null {
  const total = standing.filter(Boolean).length;
  if (total % 2 !== 0) return null;
  for (let attempt = 0; attempt < tries; attempt++) {
    const alive = standing.slice();
    const order: [number, number][] = [];
    while (order.length * 2 < total) {
      const free = freePlaces(topo, alive);
      if (free.length < 2) break;
      const a = free.splice(Math.floor(rng() * free.length), 1)[0];
      const b = free[Math.floor(rng() * free.length)];
      alive[a] = false;
      alive[b] = false;
      order.push([a, b]);
    }
    if (order.length * 2 === total) return order;
  }
  return null;
}

/**
 * Chooses the faces for a board of `count` tiles, as matching pairs.
 * A full board uses the whole set. A smaller board uses fewer kinds, four tiles of each.
 */
export function choosePairs(count: number, rng: Rng): [number, number][] {
  if (count % 2 !== 0 || count > FULL_SET) throw new Error(`A board needs an even number of tiles, at most ${FULL_SET}`);
  const kinds: [number, number, number, number][] = [];
  for (let f = 0; f < FLOWER_START; f++) kinds.push([f, f, f, f]);
  kinds.push([FLOWER_START, FLOWER_START, FLOWER_START, FLOWER_START], [SEASON_START, SEASON_START, SEASON_START, SEASON_START]);
  shuffle(kinds, rng);
  const pairs: [number, number][] = [];
  for (const k of kinds) {
    if (pairs.length * 2 >= count) break;
    shuffle(k, rng);
    pairs.push([k[0], k[1]]);
    if (pairs.length * 2 < count) pairs.push([k[2], k[3]]);
  }
  return shuffle(pairs, rng);
}

export type Step = { type: 'pair'; a: number; b: number } | { type: 'shuffle'; faces: number[] };

/** What is saved on the device. The places come from the layout, so they are not stored. */
export interface SavedGame {
  layoutId: string;
  initialFaces: number[];
  faces: number[];
  alive: boolean[];
  history: Step[];
  moves: number;
  shuffles: number;
  hints: number;
  elapsedMs: number;
}

export class SolitaireGame {
  readonly layout: Layout;
  readonly slots: Slot[];
  readonly topo: Topology;
  initialFaces: number[];
  faces: number[];
  alive: boolean[];
  history: Step[] = [];
  /** Pairs removed so far, counting pairs that were later undone. */
  moves = 0;
  shuffles = 0;
  hints = 0;
  elapsedMs = 0;
  /** One order that clears the board as it was dealt. */
  solution: [number, number][] = [];

  private constructor(layout: Layout, faces: number[]) {
    this.layout = layout;
    this.slots = layout.slots;
    this.topo = buildTopology(layout.slots);
    this.initialFaces = faces.slice();
    this.faces = faces.slice();
    this.alive = faces.map(() => true);
  }

  /** Deals a new board that can be solved. */
  static deal(layout: Layout, rng: Rng): SolitaireGame {
    const topo = buildTopology(layout.slots);
    const order = findRemovalOrder(topo, layout.slots.map(() => true), rng, 5000);
    if (!order) throw new Error(`Layout ${layout.id} cannot be cleared`);
    const pairs = choosePairs(layout.slots.length, rng);
    const faces = new Array<number>(layout.slots.length).fill(-1);
    order.forEach(([a, b], i) => {
      faces[a] = pairs[i][0];
      faces[b] = pairs[i][1];
    });
    const game = new SolitaireGame(layout, faces);
    game.solution = order;
    return game;
  }

  static restore(layout: Layout, saved: SavedGame): SolitaireGame | null {
    const n = layout.slots.length;
    if (saved.layoutId !== layout.id || saved.faces?.length !== n || saved.initialFaces?.length !== n || saved.alive?.length !== n) return null;
    const game = new SolitaireGame(layout, saved.initialFaces.map(matchKey));
    game.faces = saved.faces.map(matchKey);
    game.alive = saved.alive.slice();
    game.history = (saved.history ?? []).map((step) => (step.type === 'shuffle' ? { type: 'shuffle', faces: step.faces.map(matchKey) } : step));
    game.moves = saved.moves ?? 0;
    game.shuffles = saved.shuffles ?? 0;
    game.hints = saved.hints ?? 0;
    game.elapsedMs = saved.elapsedMs ?? 0;
    return game;
  }

  toJSON(): SavedGame {
    return {
      layoutId: this.layout.id,
      initialFaces: this.initialFaces,
      faces: this.faces,
      alive: this.alive,
      history: this.history,
      moves: this.moves,
      shuffles: this.shuffles,
      hints: this.hints,
      elapsedMs: Math.round(this.elapsedMs),
    };
  }

  get remaining(): number {
    let n = 0;
    for (const a of this.alive) if (a) n++;
    return n;
  }

  get solved(): boolean {
    return this.remaining === 0;
  }

  /** Tiles remain and no free pair matches. */
  get stuck(): boolean {
    return !this.solved && this.pairs().length === 0;
  }

  isFree(i: number): boolean {
    return isFree(this.topo, this.alive, i);
  }

  matches(a: number, b: number): boolean {
    return a !== b && matchKey(this.faces[a]) === matchKey(this.faces[b]);
  }

  /** Every pair of free tiles that match. */
  pairs(): [number, number][] {
    const free = freePlaces(this.topo, this.alive);
    const out: [number, number][] = [];
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) if (this.matches(free[i], free[j])) out.push([free[i], free[j]]);
    return out;
  }

  /** Removes a matching free pair. Returns false, and changes nothing, when the move is not allowed. */
  remove(a: number, b: number): boolean {
    if (!this.isFree(a) || !this.isFree(b) || !this.matches(a, b)) return false;
    this.alive[a] = false;
    this.alive[b] = false;
    this.history.push({ type: 'pair', a, b });
    this.moves++;
    return true;
  }

  /** Takes back the last pair or the last shuffle. Returns the step that was undone. */
  undo(): Step | null {
    const step = this.history.pop();
    if (!step) return null;
    if (step.type === 'pair') {
      this.alive[step.a] = true;
      this.alive[step.b] = true;
    } else {
      const now = this.faces;
      this.faces = step.faces;
      step.faces = now;
    }
    return step;
  }

  /**
   * Deals the faces still on the board again, so that the board can be cleared from here.
   * Returns false when the standing tiles cannot be cleared in any order that was tried.
   */
  shuffle(rng: Rng): boolean {
    const order = findRemovalOrder(this.topo, this.alive, rng, 2000);
    if (!order) return false;
    // Pair up the standing faces by what they match.
    const byKey = new Map<number, number[]>();
    this.alive.forEach((standing, i) => {
      if (!standing) return;
      const key = matchKey(this.faces[i]);
      byKey.set(key, [...(byKey.get(key) ?? []), this.faces[i]]);
    });
    const pairs: [number, number][] = [];
    for (const list of byKey.values()) {
      shuffle(list, rng);
      for (let i = 0; i + 1 < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
    }
    if (pairs.length !== order.length) return false;
    shuffle(pairs, rng);
    const before = this.faces.slice();
    order.forEach(([a, b], i) => {
      this.faces[a] = pairs[i][0];
      this.faces[b] = pairs[i][1];
    });
    this.history.push({ type: 'shuffle', faces: before });
    this.shuffles++;
    return true;
  }

  /** Puts the board back as it was dealt. The clock and the counters start again. */
  restart(): void {
    this.faces = this.initialFaces.slice();
    this.alive = this.faces.map(() => true);
    this.history = [];
    this.moves = 0;
    this.shuffles = 0;
    this.hints = 0;
    this.elapsedMs = 0;
  }
}
