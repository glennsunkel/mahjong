import { JOKER, NORMAL_KINDS } from './tiles';

export type SetType = 'chow' | 'pong' | 'kong' | 'pair';

/** One set in a finished hand. `kind` is the lowest tile; -1 means made of jokers only. */
export interface HandSet {
  type: SetType;
  kind: number;
  jokers: number;
  concealed: boolean;
  /** The tiles in the set, in order. A joker is listed as a joker, in the place it stands in. */
  tiles: number[];
}

const fill = (kind: number, real: number, jokers: number): number[] => [...new Array<number>(real).fill(kind), ...new Array<number>(jokers).fill(JOKER)];

/**
 * Walks every way to split the concealed tiles into `setsNeeded` sets and one pair,
 * with jokers standing for any tile. `visit` returns true to stop early.
 */
function walk(
  counts: number[],
  jokers: number,
  setsNeeded: number,
  pairNeeded: boolean,
  acc: HandSet[],
  visit: (sets: HandSet[]) => boolean,
): boolean {
  let i = 0;
  while (i < NORMAL_KINDS && counts[i] === 0) i++;

  if (i === NORMAL_KINDS) {
    if (jokers !== setsNeeded * 3 + (pairNeeded ? 2 : 0)) return false;
    const tail: HandSet[] = [];
    for (let s = 0; s < setsNeeded; s++) tail.push({ type: 'pong', kind: -1, jokers: 3, concealed: true, tiles: fill(0, 0, 3) });
    if (pairNeeded) tail.push({ type: 'pair', kind: -1, jokers: 2, concealed: true, tiles: fill(0, 0, 2) });
    return visit([...acc, ...tail]);
  }

  const tilesLeft = setsNeeded * 3 + (pairNeeded ? 2 : 0);
  if (tilesLeft === 0) return false;
  const c = counts[i];

  if (pairNeeded) {
    for (const real of [2, 1]) {
      const j = 2 - real;
      if (c < real || jokers < j) continue;
      counts[i] -= real;
      acc.push({ type: 'pair', kind: i, jokers: j, concealed: true, tiles: fill(i, real, j) });
      const stop = walk(counts, jokers - j, setsNeeded, false, acc, visit);
      acc.pop();
      counts[i] += real;
      if (stop) return true;
    }
  }

  if (setsNeeded > 0) {
    for (const real of [3, 2, 1]) {
      const j = 3 - real;
      if (c < real || jokers < j) continue;
      counts[i] -= real;
      acc.push({ type: 'pong', kind: i, jokers: j, concealed: true, tiles: fill(i, real, j) });
      const stop = walk(counts, jokers - j, setsNeeded - 1, pairNeeded, acc, visit);
      acc.pop();
      counts[i] += real;
      if (stop) return true;
    }

    if (i <= 8) {
      for (let start = Math.max(0, i - 2); start <= Math.min(i, 6); start++) {
        // Positions below i hold no real tile, so they must be jokers.
        const below = i - start;
        const above: number[] = [];
        for (let p = start; p <= start + 2; p++) if (p > i) above.push(p);
        // Each position above i is either a real tile or a joker.
        const combos = 1 << above.length;
        for (let mask = 0; mask < combos; mask++) {
          let j = below;
          let ok = true;
          for (let a = 0; a < above.length; a++) {
            if (mask & (1 << a)) {
              if (counts[above[a]] === 0) ok = false;
            } else j++;
          }
          if (!ok || j > jokers || j === 3) continue;
          counts[i]--;
          for (let a = 0; a < above.length; a++) if (mask & (1 << a)) counts[above[a]]--;
          const tiles = [start, start + 1, start + 2].map((p) => (p === i || (p > i && mask & (1 << above.indexOf(p))) ? p : JOKER));
          acc.push({ type: 'chow', kind: start, jokers: j, concealed: true, tiles });
          const stop = walk(counts, jokers - j, setsNeeded - 1, pairNeeded, acc, visit);
          acc.pop();
          counts[i]++;
          for (let a = 0; a < above.length; a++) if (mask & (1 << a)) counts[above[a]]++;
          if (stop) return true;
        }
      }
    }
  }
  return false;
}

/** True when the concealed tiles form `setsNeeded` sets and a pair. */
export function isComplete(counts: number[], jokers: number, setsNeeded: number): boolean {
  let total = jokers;
  for (const c of counts) total += c;
  if (total !== setsNeeded * 3 + 2) return false;
  return walk(counts.slice(), jokers, setsNeeded, true, [], () => true);
}

/** Every split of the concealed tiles, up to `limit` results. */
export function decompose(counts: number[], jokers: number, setsNeeded: number, limit = 400): HandSet[][] {
  const results: HandSet[][] = [];
  let total = jokers;
  for (const c of counts) total += c;
  if (total !== setsNeeded * 3 + 2) return results;
  walk(counts.slice(), jokers, setsNeeded, true, [], (sets) => {
    results.push(sets.map((s) => ({ ...s })));
    return results.length >= limit;
  });
  return results;
}

/**
 * How many tile changes the hand is away from complete: -1 complete, 0 ready, and so on.
 * Each joker counts as one needed tile already found.
 */
export function shanten(counts: number[], jokers: number, setsNeeded: number): number {
  let best = 0;
  const c = counts;

  const score = (sets: number, pairs: number, partials: number) => {
    const room = setsNeeded - sets;
    let value: number;
    if (pairs > 0) value = 2 * sets + Math.min(pairs - 1 + partials, room) + 1;
    else value = 2 * sets + Math.min(partials, room);
    if (value > best) best = value;
  };

  const rec = (i: number, sets: number, pairs: number, partials: number) => {
    while (i < NORMAL_KINDS && c[i] === 0) i++;
    if (i === NORMAL_KINDS) {
      score(sets, pairs, partials);
      return;
    }
    if (c[i] >= 3) {
      c[i] -= 3;
      rec(i, sets + 1, pairs, partials);
      c[i] += 3;
    }
    if (i <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      rec(i, sets + 1, pairs, partials);
      c[i]++; c[i + 1]++; c[i + 2]++;
    }
    if (c[i] >= 2) {
      c[i] -= 2;
      rec(i, sets, pairs + 1, partials);
      c[i] += 2;
    }
    if (i <= 7 && c[i + 1] > 0) {
      c[i]--; c[i + 1]--;
      rec(i, sets, pairs, partials + 1);
      c[i]++; c[i + 1]++;
    }
    if (i <= 6 && c[i + 2] > 0) {
      c[i]--; c[i + 2]--;
      rec(i, sets, pairs, partials + 1);
      c[i]++; c[i + 2]++;
    }
    // Leave this tile unused.
    const keep = c[i];
    c[i] = 0;
    rec(i + 1, sets, pairs, partials);
    c[i] = keep;
  };

  rec(0, 0, 0, 0);
  return Math.max(-1, 2 * setsNeeded - best - jokers);
}
