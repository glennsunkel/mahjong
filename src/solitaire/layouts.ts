/**
 * Board layouts for Mahjong Solitaire.
 *
 * A place is given in half-tile steps: a tile at (x, y) covers x to x+2 and y to y+2.
 * z is the layer, 0 at the bottom. The helpers below take whole-tile units and convert.
 */
export interface Slot {
  x: number;
  y: number;
  z: number;
}

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };

export interface Layout {
  id: string;
  name: string;
  difficulty: Difficulty;
  /** One short line for the layout picker. */
  blurb: string;
  slots: Slot[];
}

/** A rectangle of tiles. x0 and y0 are in whole tiles and may end in .5. */
function block(z: number, x0: number, y0: number, cols: number, rows: number): Slot[] {
  const out: Slot[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: Math.round((x0 + c) * 2), y: Math.round((y0 + r) * 2), z });
  return out;
}

/** Rows of the given lengths, each centred on the column `centre`, starting at row y0. */
function centred(z: number, centre: number, y0: number, lengths: number[]): Slot[] {
  return lengths.flatMap((n, r) => block(z, centre - n / 2, y0 + r, n, 1));
}

/** Moves a layout so its smallest x and y are 0, and sorts it bottom layer first. */
function tidy(slots: Slot[]): Slot[] {
  const minX = Math.min(...slots.map((s) => s.x));
  const minY = Math.min(...slots.map((s) => s.y));
  return slots.map((s) => ({ x: s.x - minX, y: s.y - minY, z: s.z })).sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
}

const turtle = tidy([
  ...block(0, 1, 0, 12, 1),
  ...block(0, 3, 1, 8, 1),
  ...block(0, 2, 2, 10, 1),
  ...block(0, 1, 3, 12, 2),
  ...block(0, 2, 5, 10, 1),
  ...block(0, 3, 6, 8, 1),
  ...block(0, 1, 7, 12, 1),
  ...block(0, 0, 3.5, 1, 1),
  ...block(0, 13, 3.5, 2, 1),
  ...block(1, 4, 1, 6, 6),
  ...block(2, 5, 2, 4, 4),
  ...block(3, 6, 3, 2, 2),
  ...block(4, 6.5, 3.5, 1, 1),
]);

const gardens = tidy([
  ...block(0, 0, 0, 4, 3),
  ...block(0, 5, 0, 4, 3),
  ...block(0, 0, 3.5, 4, 3),
  ...block(0, 5, 3.5, 4, 3),
  ...block(1, 1, 1, 2, 1),
  ...block(1, 6, 1, 2, 1),
  ...block(1, 1, 4.5, 2, 1),
  ...block(1, 6, 4.5, 2, 1),
]);

const diamond = tidy([...centred(0, 4, 0, [2, 4, 6, 8, 8, 6, 4, 2]), ...centred(1, 4, 1, [2, 4, 6, 6, 4, 2])]);

const pyramid = tidy([...block(0, 0, 0, 10, 6), ...block(1, 1, 1, 8, 4), ...block(2, 2, 2, 6, 2)]);

const butterfly = tidy([
  ...block(0, 0, 0, 4, 6),
  ...block(0, 6, 0, 4, 6),
  ...block(0, 4, 1, 2, 4),
  ...block(1, 0.5, 0.5, 3, 5),
  ...block(1, 6.5, 0.5, 3, 5),
  ...block(1, 4.5, 1.5, 1, 3),
  ...block(2, 1, 1, 2, 4),
  ...block(2, 7, 1, 2, 4),
  ...block(2, 4.5, 2.5, 1, 1),
  ...block(3, 1.5, 1.5, 1, 3),
  ...block(3, 7.5, 1.5, 1, 3),
]);

const fortress = tidy([
  ...block(0, 0, 0, 12, 7),
  // The wall around the edge.
  ...block(1, 0, 0, 12, 1),
  ...block(1, 0, 6, 12, 1),
  ...block(1, 0, 1, 1, 5),
  ...block(1, 11, 1, 1, 5),
  // The keep in the middle.
  ...block(1, 5, 2, 2, 3),
  // Four corner towers.
  ...block(2, 0, 0, 2, 1),
  ...block(2, 10, 0, 2, 1),
  ...block(2, 0, 6, 2, 1),
  ...block(2, 10, 6, 2, 1),
  ...block(2, 0, 1, 1, 2),
  ...block(2, 11, 1, 1, 2),
  ...block(2, 0, 4, 1, 2),
  ...block(2, 11, 4, 1, 2),
  ...block(3, 0, 0, 1, 1),
  ...block(3, 11, 0, 1, 1),
  ...block(3, 0, 6, 1, 1),
  ...block(3, 11, 6, 1, 1),
]);

const pagoda = tidy([
  ...block(0, 0, 0, 6, 6),
  ...block(0, -1, 2.5, 1, 1),
  ...block(0, 6, 2.5, 1, 1),
  ...block(1, 0, 0, 6, 6),
  ...block(2, 0.5, 0.5, 5, 5),
  ...block(3, 1, 1, 4, 4),
  ...block(4, 1, 1, 4, 4),
  ...block(5, 1.5, 1.5, 3, 3),
  ...block(6, 2, 2, 2, 2),
]);

const greatWall = tidy([
  ...block(0, 0, 0, 14, 4),
  ...block(1, 1, 0, 12, 4),
  ...block(2, 2, 1, 10, 2),
  ...block(3, 3, 1, 8, 2),
  ...block(4, 5, 1.5, 4, 1),
]);

export const LAYOUTS: Layout[] = [
  { id: 'gardens', name: 'Four Gardens', difficulty: 'easy', blurb: 'Four small plots with plenty of open tiles.', slots: gardens },
  { id: 'diamond', name: 'Diamond', difficulty: 'easy', blurb: 'Short rows, two layers.', slots: diamond },
  { id: 'pyramid', name: 'Pyramid', difficulty: 'medium', blurb: 'Three wide steps.', slots: pyramid },
  { id: 'butterfly', name: 'Butterfly', difficulty: 'medium', blurb: 'Two stacked wings and a narrow body.', slots: butterfly },
  { id: 'turtle', name: 'Turtle', difficulty: 'hard', blurb: 'The classic layout. All 144 tiles.', slots: turtle },
  { id: 'fortress', name: 'Fortress', difficulty: 'hard', blurb: 'A walled yard with four towers.', slots: fortress },
  { id: 'pagoda', name: 'Pagoda', difficulty: 'expert', blurb: 'Seven layers. Most tiles are buried.', slots: pagoda },
  { id: 'greatwall', name: 'Great Wall', difficulty: 'expert', blurb: 'Long rows with very few open ends.', slots: greatWall },
];

export const layoutById = (id: string): Layout | undefined => LAYOUTS.find((l) => l.id === id);
export const layoutsFor = (d: Difficulty): Layout[] => LAYOUTS.filter((l) => l.difficulty === d);
