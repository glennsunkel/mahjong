/**
 * Every number career mode uses is in this file, so the balance can be changed without touching the rules.
 */
import type { Skill } from '../engine/bot';

export interface Rank {
  level: number;
  name: string;
  reputation: number;
}

export interface Opponent {
  name: string;
  skill: Skill;
}

export interface Venue {
  id: string;
  name: string;
  blurb: string;
  difficulty: string;
  /** Multiplies the money every scoring point is worth. */
  stake: number;
  /** The career rank level that opens this venue. */
  rank: number;
  /** Multiplies the reputation earned here. */
  reputation: number;
  /** The two regulars the player sits down with: first the seat on the right, then the seat on the left. */
  opponents: [Opponent, Opponent];
  /** Table felt colours for this venue: light and deep. */
  felt: [string, string];
}

export interface Choice {
  id: string;
  name: string;
}

export interface FeltChoice extends Choice {
  felt: [string, string];
}

export interface BackChoice extends Choice {
  back: [string, string];
}

export const CAREER = {
  slots: 3,
  currency: '$',
  startingMoney: 5000,
  /** Money one scoring point is worth at a 1x venue. */
  pointValue: 0.5,
  /** A venue asks for this many points, at its own stake, before the player may sit down. */
  buyInPoints: 600,
  /** Rounds in one career game. One round is an East round. */
  rounds: 1,
  ledgerLimit: 200,
  recentLimit: 12,
  reputation: {
    handWin: 2,
    selfDraw: 1,
    /** A hand worth at least this many tai counts as a big hand. */
    bigHandTai: 6,
    bigHand: 3,
    limitHand: 10,
    gameWin: 10,
    gameSecond: 3,
    /** Added for every game won in a row after the first, up to the cap. */
    streakStep: 2,
    streakCap: 10,
  },
  /** The free game that is offered when the player cannot afford any venue. */
  recovery: {
    id: 'free',
    name: 'Free community game',
    playReward: 150,
    winReward: 350,
    reputation: 0.5,
  },
} as const;

export const RANKS: Rank[] = [
  { level: 1, name: 'Rookie', reputation: 0 },
  { level: 2, name: 'Amateur', reputation: 100 },
  { level: 3, name: 'Club Player', reputation: 300 },
  { level: 4, name: 'Rising Star', reputation: 750 },
  { level: 5, name: 'Semi-Professional', reputation: 1500 },
  { level: 6, name: 'Professional', reputation: 3000 },
  { level: 7, name: 'Elite Professional', reputation: 6000 },
  { level: 8, name: 'National Champion', reputation: 10000 },
  { level: 9, name: 'Grandmaster', reputation: 20000 },
  { level: 10, name: 'Mahjong Legend', reputation: 50000 },
];

export const VENUES: Venue[] = [
  {
    id: 'community',
    name: 'Community Centre',
    blurb: 'Folding tables, plastic chairs and a kettle that is always on.',
    difficulty: 'Beginner',
    stake: 1,
    rank: 1,
    reputation: 1,
    opponents: [
      { name: 'Auntie Mei', skill: 'novice' },
      { name: 'Uncle Wong', skill: 'novice' },
    ],
    felt: ['#17593c', '#0c3323'],
  },
  {
    id: 'coffee',
    name: 'Neighbourhood Coffee Shop',
    blurb: 'Kopi, toast and a quick game at the back table.',
    difficulty: 'Easy',
    stake: 2,
    rank: 1,
    reputation: 1.5,
    opponents: [
      { name: 'Ah Seng', skill: 'novice' },
      { name: 'Madam Lim', skill: 'skilled' },
    ],
    felt: ['#1f5f4a', '#0e3529'],
  },
  {
    id: 'local-club',
    name: 'Local Mahjong Club',
    blurb: 'Members only, and every member has an opinion on your discards.',
    difficulty: 'Moderate',
    stake: 5,
    rank: 2,
    reputation: 2,
    opponents: [
      { name: 'Mr Tan', skill: 'skilled' },
      { name: 'Siew Ling', skill: 'skilled' },
    ],
    felt: ['#1b4f63', '#0c2b38'],
  },
  {
    id: 'lounge',
    name: 'Private Mahjong Lounge',
    blurb: 'Soft lights, quiet voices and serious money on the table.',
    difficulty: 'Moderate',
    stake: 10,
    rank: 3,
    reputation: 3,
    opponents: [
      { name: 'Vincent Koh', skill: 'skilled' },
      { name: 'Datin Rose', skill: 'skilled' },
    ],
    felt: ['#5a2330', '#33121a'],
  },
  {
    id: 'city-club',
    name: 'City Mahjong Club',
    blurb: 'The best players in town meet here on Friday nights.',
    difficulty: 'Hard',
    stake: 20,
    rank: 4,
    reputation: 4,
    opponents: [
      { name: 'Kenji Mori', skill: 'skilled' },
      { name: 'Grace Chua', skill: 'master' },
    ],
    felt: ['#23406b', '#11213a'],
  },
  {
    id: 'hotel',
    name: 'Luxury Hotel',
    blurb: 'A suite on the top floor, by invitation.',
    difficulty: 'Expert',
    stake: 50,
    rank: 5,
    reputation: 6,
    opponents: [
      { name: 'Lady Cheung', skill: 'master' },
      { name: 'Raymond Ho', skill: 'master' },
    ],
    felt: ['#4a2f5e', '#271733'],
  },
  {
    id: 'members',
    name: 'Exclusive Members Club',
    blurb: 'No sign on the door. Everyone inside already knows your name.',
    difficulty: 'Elite',
    stake: 100,
    rank: 6,
    reputation: 8,
    opponents: [
      { name: 'Madame Wu', skill: 'master' },
      { name: 'The Professor', skill: 'master' },
    ],
    felt: ['#2b2b33', '#131318'],
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster Lounge',
    blurb: 'Where the legends of the game play each other.',
    difficulty: 'Legendary',
    stake: 250,
    rank: 8,
    reputation: 12,
    opponents: [
      { name: 'Master Fong', skill: 'master' },
      { name: 'Old Dragon Lee', skill: 'master' },
    ],
    felt: ['#6b1d1d', '#3a0e0e'],
  },
];

/** Avatars are tile faces: the four winds, the three dragons and the Fei. */
export const AVATARS: number[] = [9, 10, 11, 12, 13, 14, 15, 16];

export const STARTER_TABLES: FeltChoice[] = [
  { id: 'wood-green', name: 'Wooden table, green cloth', felt: ['#17593c', '#0c3323'] },
  { id: 'wood-blue', name: 'Wooden table, blue cloth', felt: ['#1d4a6b', '#0d2a40'] },
  { id: 'wood-red', name: 'Wooden table, red cloth', felt: ['#6a2424', '#3a1010'] },
];

export const STARTER_TILES: BackChoice[] = [
  { id: 'jade', name: 'Basic tiles, green backs', back: ['#1e7a4f', '#0f4a30'] },
  { id: 'indigo', name: 'Basic tiles, blue backs', back: ['#2a5aa0', '#163766'] },
  { id: 'amber', name: 'Basic tiles, amber backs', back: ['#b8791f', '#7a4c0c'] },
];

/** Parts of the career document that are planned for later versions. They are shown as not built yet. */
export const LATER: string[] = ['Tournaments', 'World map', 'Rankings', 'Rivals', 'Shop', 'My Mahjong room', 'Trophy cabinet', 'My club'];
