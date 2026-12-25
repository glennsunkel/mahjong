/**
 * Every number career mode uses is in this file, so the balance can be changed without touching the rules.
 * Shop prices are the exception: they are with the items, in catalogue.ts.
 */
import type { Skill } from '../engine/personalities';

export interface Rank {
  level: number;
  name: string;
  reputation: number;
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
  /** The two regulars the player sits down with, by their roster names: first the seat on the right, then the seat on the left. */
  opponents: [string, string];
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
    opponents: ['Auntie Mei', 'Uncle Wong'],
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
    opponents: ['Ah Seng', 'Madam Lim'],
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
    opponents: ['Mr Tan', 'Siew Ling'],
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
    opponents: ['Vincent Koh', 'Datin Rose'],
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
    opponents: ['Kenji Mori', 'Grace Chua'],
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
    opponents: ['Lady Cheung', 'Raymond Ho'],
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
    opponents: ['Carmen Yiu', 'Madame Wu'],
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
    opponents: ['Master Fong', 'Old Dragon Lee'],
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
export const LATER: string[] = [];

// ------------------------------------------------------------------ tournaments

export interface TournamentDef {
  id: string;
  name: string;
  blurb: string;
  /** 9, 27 or 81. Every table has three players and one of them goes through. */
  players: number;
  entryFee: number;
  firstPrize: number;
  /** How long a table plays at each stage, in rounds. One round is an East round; three is a full game. */
  stageRounds: number[];
  /** The weakest and the strongest skill level invited. */
  field: [Skill, Skill];
  /** Skill levels every computer player steps up for this event, because the best bring their best game. */
  sharpen: number;
  /** Reputation for winning. Smaller shares are paid for the final and for each table won. */
  reputation: number;
  /** World ranking points for winning. */
  rankingPoints: number;
  /** A major championship. Winning all of them is the Living Legend achievement. */
  major: boolean;
  /** Set for an event of the season calendar. The ten tournaments of the ladder do not have it. */
  special?: SpecialEvent;
}

/** What makes a calendar event different from a ladder tournament. The events are in world.ts. */
export interface SpecialEvent {
  kind: 'city' | 'invitational' | 'rival' | 'legend' | 'club';
  /** The first and the last day of the season the event can be entered. */
  days: [number, number];
  /** City event: the destination, by its code. Its field is the local players. */
  home?: string;
  /** Invitational: the reputation that brings an invitation. */
  reputation?: number;
  /** Rival match: the two computer players at the table. */
  fieldIds?: string[];
  /** How grand the event is, 0 to 9. It sets the venue it is held at and what a hand is worth in reputation. */
  tier: number;
}

export const TOURNAMENT = {
  /** Prize for each place at the final table, as a share of the first prize. */
  prizeShare: [1, 0.5, 0.25],
  /** Reputation and ranking points for each place at the final table, as a share of the winner's. */
  placeShare: [1, 0.5, 0.3],
  /** Share for each table won before the final. */
  tableWinShare: 0.1,
  /** Share for a player who goes out at the stage just before the final. */
  semiShare: 0.15,
  /** Everyone's ranking points are multiplied by this after each tournament, so old results fade. */
  rankingFade: 0.97,
  /** Ranking points a computer player starts with, for each skill level from Novice to Master. */
  rankingSeed: [40, 120, 300, 700, 1500],
} as const;

/** In order. Winning one opens the next. */
export const TOURNAMENTS: TournamentDef[] = [
  { id: 'rookie-cup', name: 'Rookie Cup', blurb: 'Nine newcomers in a community hall.', players: 9, entryFee: 100, firstPrize: 500, stageRounds: [1, 1], field: ['novice', 'casual'], sharpen: 0, reputation: 40, rankingPoints: 60, major: false },
  { id: 'neighbourhood-open', name: 'Neighbourhood Open', blurb: 'The best of the coffee shops and the corner clubs.', players: 9, entryFee: 250, firstPrize: 1250, stageRounds: [1, 1], field: ['novice', 'skilled'], sharpen: 0, reputation: 80, rankingPoints: 120, major: false },
  { id: 'community-championship', name: 'Community Championship', blurb: 'Twenty-seven players, three stages, one cup.', players: 27, entryFee: 500, firstPrize: 7500, stageRounds: [1, 1, 1], field: ['novice', 'skilled'], sharpen: 0, reputation: 160, rankingPoints: 250, major: false },
  { id: 'city-open', name: 'City Open', blurb: 'The city clubs send their strongest. The final is two rounds.', players: 27, entryFee: 1000, firstPrize: 15000, stageRounds: [1, 1, 2], field: ['casual', 'expert'], sharpen: 0, reputation: 300, rankingPoints: 450, major: false },
  { id: 'regional-championship', name: 'Regional Championship', blurb: 'Champions from every city in the region.', players: 27, entryFee: 2500, firstPrize: 40000, stageRounds: [1, 2, 2], field: ['skilled', 'master'], sharpen: 0, reputation: 500, rankingPoints: 800, major: false },
  { id: 'national-open', name: 'National Open', blurb: 'Eighty-one players and four stages. The first of the majors.', players: 81, entryFee: 5000, firstPrize: 200000, stageRounds: [1, 1, 2, 2], field: ['novice', 'master'], sharpen: 0, reputation: 1000, rankingPoints: 1500, major: true },
  { id: 'asian-invitational', name: 'Asian Invitational', blurb: 'The great names of ten cities at one event.', players: 81, entryFee: 10000, firstPrize: 400000, stageRounds: [1, 2, 2, 2], field: ['novice', 'master'], sharpen: 1, reputation: 1800, rankingPoints: 2500, major: true },
  { id: 'grandmasters-championship', name: 'Grandmasters Championship', blurb: 'Long tables and no easy seats. The final is a full game.', players: 81, entryFee: 25000, firstPrize: 1000000, stageRounds: [1, 2, 2, 3], field: ['novice', 'master'], sharpen: 1, reputation: 3000, rankingPoints: 4000, major: true },
  { id: 'world-championship', name: 'World Mahjong Championship', blurb: 'The title every player wants.', players: 81, entryFee: 50000, firstPrize: 2000000, stageRounds: [2, 2, 2, 3], field: ['novice', 'master'], sharpen: 2, reputation: 5000, rankingPoints: 6000, major: true },
  { id: 'tournament-of-legends', name: 'Tournament of Legends', blurb: 'Only champions are asked. Every table plays long.', players: 81, entryFee: 100000, firstPrize: 4000000, stageRounds: [2, 2, 3, 3], field: ['novice', 'master'], sharpen: 2, reputation: 8000, rankingPoints: 9000, major: true },
];

// ------------------------------------------------------------------ achievements

export interface AchievementDef {
  id: string;
  name: string;
  text: string;
}

/** What each one asks for is checked in career.ts. */
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-steps', name: 'First Steps', text: 'Win your first game.' },
  { id: 'first-blood', name: 'First Blood', text: 'Win a game against an Expert or a Master.' },
  { id: 'giant-slayer', name: 'Giant Slayer', text: 'Win a game against a Master.' },
  { id: 'comeback-king', name: 'Comeback King', text: 'Win a game after being in last place.' },
  { id: 'untouchable', name: 'Untouchable', text: 'Win ten games in a row.' },
  { id: 'on-the-board', name: 'On the Board', text: 'Win your first tournament.' },
  { id: 'finalist', name: 'Finalist', text: 'Reach the final table of a tournament with 27 or more players.' },
  { id: 'local-hero', name: 'Local Hero', text: 'Win the Neighbourhood Open.' },
  { id: 'millionaire', name: 'Millionaire', text: 'Hold $1,000,000.' },
  { id: 'top-ten', name: 'Top Ten', text: 'Reach the top ten of the world ranking.' },
  { id: 'number-one', name: 'Number One', text: 'Reach first place in the world ranking.' },
  { id: 'world-champion', name: 'World Champion', text: 'Win the World Mahjong Championship.' },
  { id: 'collector', name: 'Collector', text: 'Buy 20 items in the shop.' },
  { id: 'globetrotter', name: 'Globetrotter', text: 'Win a game in every destination of the world map.' },
  { id: 'hall-of-fame', name: 'Hall of Fame', text: 'Complete the ultimate career milestones.' },
  { id: 'living-legend', name: 'Living Legend', text: 'Win every major championship.' },
];
