/**
 * Tile kinds.
 *  0-8   dots 1-9
 *  9-12  winds East, South, West, North
 *  13-15 dragons Red, Green, White
 *  16    joker (fei)
 *  17-20 flowers, 21-24 seasons, 25-28 animals, 29-32 arts (bonus tiles)
 */
export const NORMAL_KINDS = 16;
export const EAST = 9;
export const SOUTH = 10;
export const WEST = 11;
export const NORTH = 12;
export const RED = 13;
export const GREEN = 14;
export const WHITE = 15;
export const JOKER = 16;
export const BONUS_START = 17;
export const BONUS_END = 32;
export const TOTAL_TILES = 84;

export interface Tile {
  id: number;
  kind: number;
}

export const isDot = (k: number) => k >= 0 && k <= 8;
export const isWind = (k: number) => k >= EAST && k <= NORTH;
export const isDragon = (k: number) => k >= RED && k <= WHITE;
export const isHonour = (k: number) => k >= EAST && k <= WHITE;
export const isBonus = (k: number) => k >= BONUS_START && k <= BONUS_END;
export const bonusGroup = (k: number) => Math.floor((k - BONUS_START) / 4);
export const bonusNumber = (k: number) => ((k - BONUS_START) % 4) + 1;

const WIND_NAMES = ['East', 'South', 'West', 'North'];
const DRAGON_NAMES = ['Red Dragon', 'Green Dragon', 'White Dragon'];
const BONUS_GROUP_NAMES = ['Flower', 'Season', 'Animal', 'Art'];
const BONUS_NAMES = [
  'Plum', 'Orchid', 'Chrysanthemum', 'Bamboo',
  'Spring', 'Summer', 'Autumn', 'Winter',
  'Cat', 'Mouse', 'Rooster', 'Centipede',
  'Zither', 'Chess', 'Calligraphy', 'Painting',
];

export function kindName(k: number): string {
  if (isDot(k)) return `${k + 1} Dots`;
  if (isWind(k)) return WIND_NAMES[k - EAST];
  if (isDragon(k)) return DRAGON_NAMES[k - RED];
  if (k === JOKER) return 'Joker';
  if (isBonus(k)) return `${BONUS_NAMES[k - BONUS_START]} (${BONUS_GROUP_NAMES[bonusGroup(k)]})`;
  return 'Any tile';
}

export const windName = (k: number) => WIND_NAMES[k - EAST];
export const bonusGroupName = (g: number) => BONUS_GROUP_NAMES[g];

export type Rng = () => number;

/** Small seeded generator (mulberry32) so tests and simulations repeat exactly. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTiles(): Tile[] {
  const tiles: Tile[] = [];
  let id = 0;
  for (let k = 0; k < NORMAL_KINDS; k++) for (let n = 0; n < 4; n++) tiles.push({ id: id++, kind: k });
  for (let n = 0; n < 4; n++) tiles.push({ id: id++, kind: JOKER });
  for (let k = BONUS_START; k <= BONUS_END; k++) tiles.push({ id: id++, kind: k });
  return tiles;
}

export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Counts of the 16 normal kinds plus the number of jokers. */
export function countKinds(tiles: Tile[]): { counts: number[]; jokers: number } {
  const counts = new Array<number>(NORMAL_KINDS).fill(0);
  let jokers = 0;
  for (const t of tiles) {
    if (t.kind === JOKER) jokers++;
    else if (t.kind < NORMAL_KINDS) counts[t.kind]++;
  }
  return { counts, jokers };
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return tiles.sort((a, b) => a.kind - b.kind || a.id - b.id);
}
