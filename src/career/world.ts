/**
 * The wider career: the season, the destinations of the world map, the events of the calendar,
 * sponsors, challenges and milestones. Every number for these is in this file.
 * The rules that read it are in depth.ts.
 */
import type { Skill } from '../engine/personalities';
import type { TournamentDef } from './config';

export const SEASON = {
  /** Days in one season. A casual game takes one day. A tournament takes one day for each stage. */
  days: 40,
  /**
   * Rewards grow with the career rank. This is the multiplier for each rank, from Rookie to Mahjong Legend.
   * Challenge rewards, season awards and the stake of a rival's match all use it.
   */
  rankMultiplier: [1, 2, 4, 8, 15, 30, 60, 100, 200, 400],
} as const;

// ------------------------------------------------------------------ destinations

export interface Destination {
  /** The same code the roster uses for the players who live there. */
  code: string;
  city: string;
  blurb: string;
  /** The career rank level that opens the destination. */
  rank: number;
  /** Stake and reputation multiplier of a casual game at the city tables. */
  stake: number;
  reputation: number;
  felt: [string, string];
  /** Place on the world map, in a picture 430 wide and 245 high. */
  x: number;
  y: number;
}

/** In the order they open. The first one is the player's home. */
export const DESTINATIONS: Destination[] = [
  { code: 'sg', city: 'Singapore', blurb: 'Home. Void-deck tables and coffee shop regulars.', rank: 1, stake: 1, reputation: 1, felt: ['#17593c', '#0c3323'], x: 88, y: 222 },
  { code: 'kl', city: 'Kuala Lumpur', blurb: 'Late games under the fans of the old shophouses.', rank: 2, stake: 3, reputation: 1.8, felt: ['#1f5f4a', '#0e3529'], x: 75, y: 208 },
  { code: 'bk', city: 'Bangkok', blurb: 'Riverside clubs where the game never stops for the heat.', rank: 3, stake: 8, reputation: 2.5, felt: ['#5c4a1c', '#33280d'], x: 67, y: 157 },
  { code: 'tp', city: 'Taipei', blurb: 'Night-market noise outside, quiet concentration inside.', rank: 3, stake: 8, reputation: 2.5, felt: ['#1b4f63', '#0c2b38'], x: 202, y: 100 },
  { code: 'hk', city: 'Hong Kong', blurb: 'Fast hands, fast talk, and parlours on every floor.', rank: 4, stake: 20, reputation: 4, felt: ['#5a2330', '#33121a'], x: 155, y: 110 },
  { code: 'se', city: 'Seoul', blurb: 'Modern clubs high above the river.', rank: 4, stake: 20, reputation: 4, felt: ['#23406b', '#11213a'], x: 237, y: 36 },
  { code: 'mo', city: 'Macau', blurb: 'Private rooms behind the casino floor.', rank: 5, stake: 50, reputation: 6, felt: ['#4a2f5e', '#271733'], x: 141, y: 124 },
  { code: 'sh', city: 'Shanghai', blurb: 'Old money and older tile sets on the Bund.', rank: 5, stake: 50, reputation: 6, felt: ['#3d3c2f', '#1f1e16'], x: 202, y: 66 },
  { code: 'tk', city: 'Tokyo', blurb: 'Silent rooms where every discard is studied.', rank: 6, stake: 100, reputation: 8, felt: ['#2b2b33', '#131318'], x: 318, y: 44 },
  { code: 'lv', city: 'Las Vegas', blurb: 'Across the ocean, the biggest stakes of all.', rank: 7, stake: 200, reputation: 11, felt: ['#6b1d1d', '#3a0e0e'], x: 392, y: 92 },
];

export const destinationByCode = (code: string): Destination | undefined => DESTINATIONS.find((d) => d.code === code);

// ------------------------------------------------------------------ calendar events

type CityLine = [code: string, name: string, blurb: string, entryFee: number, firstPrize: number, reputation: number, from: number];

const CITY_LINES: CityLine[] = [
  ['sg', 'Lion City Cup', 'The best of the neighbourhood tables.', 150, 900, 50, 3],
  ['kl', 'Kuala Lumpur Open', 'Nine players in a shophouse club.', 400, 2400, 100, 6],
  ['bk', 'Bangkok Lotus Cup', 'Played on the river, through the night.', 1000, 6000, 180, 10],
  ['tp', 'Taipei Night Market Classic', 'The crowd watches every hand.', 1000, 6000, 180, 13],
  ['hk', 'Hong Kong Harbour Masters', 'The fastest tables in Asia.', 3000, 20000, 320, 17],
  ['se', 'Seoul Lantern Open', 'A new event with a strong young field.', 3000, 20000, 320, 20],
  ['mo', 'Macau High Rollers', 'Private rooms, and nobody blinks.', 8000, 60000, 520, 24],
  ['sh', 'Shanghai Bund Classic', 'The oldest club event in the country.', 8000, 60000, 520, 27],
  ['tk', 'Tokyo Imperial Cup', 'Silence, ceremony, and no mistakes.', 20000, 150000, 900, 30],
  ['lv', 'Las Vegas Desert Showdown', 'The richest city event of the season.', 50000, 400000, 1500, 35],
];

/** One event in each destination, for the players who live there. Each is open for six days of the season. */
const CITY_EVENTS: TournamentDef[] = CITY_LINES.map(([code, name, blurb, entryFee, firstPrize, reputation, from], i) => ({
  id: `city-${code}`,
  name,
  blurb,
  players: 9,
  entryFee,
  firstPrize,
  stageRounds: i < 6 ? [1, 1] : [1, 2],
  field: ['novice', 'master'],
  sharpen: 0,
  reputation,
  rankingPoints: Math.round(reputation * 1.5),
  major: false,
  special: { kind: 'city', days: [from, Math.min(SEASON.days, from + 5)], home: code, tier: Math.min(9, i) },
}));

type InviteLine = [id: string, name: string, blurb: string, needed: number, field: [Skill, Skill], sharpen: number, firstPrize: number, reputation: number, from: number, tier: number];

const INVITE_LINES: InviteLine[] = [
  ['lantern-invitational', 'Lantern Festival Invitational', 'Nine promising players are asked. There is no entry fee.', 300, ['casual', 'skilled'], 0, 5000, 150, 8, 2],
  ['dragon-boat-invitational', 'Dragon Boat Invitational', 'For players whose name is known in the clubs.', 1500, ['skilled', 'expert'], 0, 30000, 400, 18, 4],
  ['mid-autumn-masters', 'Mid-Autumn Masters', 'Nine professionals under the full moon.', 6000, ['expert', 'master'], 0, 250000, 1200, 26, 6],
  ['emperors-table', "The Emperor's Table", 'The greatest names of the game, by invitation only.', 20000, ['expert', 'master'], 1, 1500000, 4000, 35, 9],
];

/** Events a player cannot buy a seat at. The invitation comes with reputation, and entry is free. */
const INVITATIONALS: TournamentDef[] = INVITE_LINES.map(([id, name, blurb, needed, field, sharpen, firstPrize, reputation, from, tier]) => ({
  id,
  name,
  blurb,
  players: 9,
  entryFee: 0,
  firstPrize,
  stageRounds: tier >= 6 ? [1, 2] : [1, 1],
  field,
  sharpen,
  reputation,
  rankingPoints: Math.round(reputation * 1.5),
  major: false,
  special: { kind: 'invitational', days: [from, Math.min(SEASON.days, from + 5)], reputation: needed, tier },
}));

/** Every event with a fixed place in the season, in calendar order. A rival's match is added by season.ts. */
export const SPECIAL_EVENTS: TournamentDef[] = [...CITY_EVENTS, ...INVITATIONALS].sort((a, b) => a.special!.days[0] - b.special!.days[0]);

export const RIVAL_MATCH = {
  /** The days of the season a rival's match can be played. */
  days: [14, 26] as [number, number],
  /** The entry fee at the rank Rookie. It is multiplied by the rank multiplier. The winner takes twice the fee. */
  fee: 200,
  reputation: 30,
};

// ------------------------------------------------------------------ rivals

export const RIVALS = {
  /** Games against a computer player before they can become a rival. */
  minGames: 3,
  /** A game counts as close when the two scores are this near. */
  closeMargin: 150,
  /** How much each thing adds to a rivalry. The players with the most are the rivals. */
  heat: { game: 1, close: 2, tournament: 2 },
  /** The lowest heat of a rival, and how many rivals a career has at most. */
  minHeat: 6,
  most: 3,
};

// ------------------------------------------------------------------ sponsors

/** What a sponsor asks for. `count` things of this kind, between signing and the end of the season. */
export type SponsorGoal = 'useItem' | 'tournaments' | 'final' | 'gamesWon' | 'title' | 'topRank';

export interface SponsorDef {
  id: string;
  name: string;
  trade: string;
  blurb: string;
  /** The career rank level at which the sponsor makes an offer. */
  rank: number;
  /** Paid at signing. */
  fee: number;
  goal: SponsorGoal;
  count: number;
  /** Paid when the goal is met. */
  bonus: number;
  /** A shop item given at signing, and the item a `useItem` goal is about. */
  signingGift?: string;
  /** A shop item given when the goal is met. */
  gift?: string;
}

export const SPONSORS: SponsorDef[] = [
  { id: 'golden-bamboo', name: 'Golden Bamboo Tile Company', trade: 'Tile maker', blurb: 'They want their tiles seen on the table.', rank: 4, fee: 2000, goal: 'useItem', count: 8, bonus: 6000, signingGift: 'sponsor-bamboo' },
  { id: 'jade-mountain', name: 'Jade Mountain Tables', trade: 'Table maker', blurb: 'They back players who turn up at tournaments.', rank: 5, fee: 8000, goal: 'tournaments', count: 4, bonus: 20000, gift: 'sponsor-table' },
  { id: 'lotus-club', name: 'Lotus Mahjong Club', trade: 'Mahjong club', blurb: 'The club wants a winner wearing its colours.', rank: 6, fee: 20000, goal: 'gamesWon', count: 10, bonus: 50000, gift: 'plate-lotus' },
  { id: 'grand-pearl', name: 'Grand Pearl Hotels', trade: 'Hotel group', blurb: 'They pay for a place at a final table.', rank: 7, fee: 60000, goal: 'final', count: 1, bonus: 150000, gift: 'backdrop-pearl' },
  { id: 'silk-road', name: 'Silk Road Apparel', trade: 'Clothing brand', blurb: 'They sign champions only.', rank: 8, fee: 150000, goal: 'title', count: 1, bonus: 400000, gift: 'frame-silk' },
  { id: 'dragon-gate', name: 'Dragon Gate Holdings', trade: 'Investment house', blurb: 'They want a player in the world top twenty at the end of the season.', rank: 9, fee: 300000, goal: 'topRank', count: 20, bonus: 1000000 },
];

// ------------------------------------------------------------------ challenges

/** What a challenge counts. Each is counted afresh for every day and every week. */
export type Metric = 'games' | 'gamesWon' | 'handsWon' | 'selfDraws' | 'bigHands' | 'cleanGames' | 'homeGames' | 'awayGames' | 'tables' | 'tablesWon' | 'tournaments' | 'streak' | 'venuesWon' | 'rivalsBeaten' | 'comebacks';

export interface ChallengeDef {
  id: string;
  /** `#` is replaced by the number asked for. */
  text: string;
  metric: Metric;
  target: number;
}

export const CHALLENGES = {
  /** How many are offered each day and each week. */
  daily: 3,
  weekly: 3,
  /** Rewards at the rank Rookie. Money is multiplied by the rank multiplier. */
  dailyMoney: 100,
  weeklyMoney: 500,
  dailyReputation: 5,
  weeklyReputation: 20,
  /** A hand worth at least this many tai counts as a big hand. */
  bigHandTai: 5,
} as const;

export const DAILY_CHALLENGES: ChallengeDef[] = [
  { id: 'd-play', text: 'Play # games', metric: 'games', target: 2 },
  { id: 'd-win', text: 'Win a game', metric: 'gamesWon', target: 1 },
  { id: 'd-hands', text: 'Win # hands', metric: 'handsWon', target: 4 },
  { id: 'd-self', text: 'Win a hand by drawing the tile yourself', metric: 'selfDraws', target: 1 },
  { id: 'd-big', text: 'Win a hand worth 5 tai or more', metric: 'bigHands', target: 1 },
  { id: 'd-clean', text: 'Finish a game without discarding a winning tile', metric: 'cleanGames', target: 1 },
  { id: 'd-home', text: 'Host a game at home', metric: 'homeGames', target: 1 },
  { id: 'd-table', text: 'Play a tournament table', metric: 'tables', target: 1 },
];

export const WEEKLY_CHALLENGES: ChallengeDef[] = [
  { id: 'w-streak', text: 'Win # games in a row', metric: 'streak', target: 3 },
  { id: 'w-wins', text: 'Win # games', metric: 'gamesWon', target: 6 },
  { id: 'w-hands', text: 'Win # hands', metric: 'handsWon', target: 20 },
  { id: 'w-enter', text: 'Enter # tournaments', metric: 'tournaments', target: 2 },
  { id: 'w-tables', text: 'Win # tournament tables', metric: 'tablesWon', target: 2 },
  { id: 'w-venues', text: 'Win at # different places', metric: 'venuesWon', target: 3 },
  { id: 'w-away', text: 'Play # games away from home, at a destination of the world map', metric: 'awayGames', target: 2 },
  { id: 'w-rival', text: 'Finish ahead of one of your rivals', metric: 'rivalsBeaten', target: 1 },
  { id: 'w-comeback', text: 'Win a game after being in last place', metric: 'comebacks', target: 1 },
  { id: 'w-self', text: 'Win # hands by drawing the tile yourself', metric: 'selfDraws', target: 5 },
];

// ------------------------------------------------------------------ milestones

export interface MilestoneDef {
  id: string;
  name: string;
  text: string;
  /** A fixed reward, paid once. */
  money: number;
  reputation: number;
}

/** Goals for the whole career. What each one asks for is checked in challenges.ts. */
export const MILESTONES: MilestoneDef[] = [
  { id: 'table-earner', name: 'Table Earner', text: 'Win $10,000 in casual games.', money: 2000, reputation: 30 },
  { id: 'five-venues', name: 'Regular Everywhere', text: 'Win at five different places.', money: 5000, reputation: 60 },
  { id: 'rare-hand', name: 'Rare Hand', text: 'Win a hand at the limit.', money: 5000, reputation: 80 },
  { id: 'basic-champion', name: 'Plain and Simple', text: 'Win a tournament using one of the three basic tile sets.', money: 2500, reputation: 50 },
  { id: 'rival-beater', name: 'Settled Score', text: 'Finish ahead of your rivals five times.', money: 4000, reputation: 60 },
  { id: 'traveller', name: 'Traveller', text: 'Win a game in five destinations.', money: 15000, reputation: 150 },
  { id: 'invited', name: 'By Invitation', text: 'Win an invitational.', money: 20000, reputation: 200 },
  { id: 'veteran', name: 'Veteran', text: 'Finish three seasons.', money: 10000, reputation: 100 },
];

// ------------------------------------------------------------------ season awards

export interface AwardDef {
  id: string;
  name: string;
  text: string;
  /** Money at the rank Rookie. It is multiplied by the rank multiplier. */
  money: number;
  reputation: number;
}

/** Given at the end of a season. What each one asks for is checked in season.ts. */
export const AWARDS: AwardDef[] = [
  { id: 'number-one', name: 'World Number One', text: 'Finished the season first in the world ranking.', money: 5000, reputation: 500 },
  { id: 'top-ten', name: 'Top Ten Finish', text: 'Finished the season in the top ten of the world ranking.', money: 2000, reputation: 200 },
  { id: 'top-fifty', name: 'Top Fifty Finish', text: 'Finished the season in the top fifty of the world ranking.', money: 500, reputation: 50 },
  { id: 'title-winner', name: 'Title Winner', text: 'Won a tournament this season.', money: 1000, reputation: 80 },
  { id: 'multi-champion', name: 'Player of the Season', text: 'Won three or more tournaments this season.', money: 4000, reputation: 300 },
  { id: 'iron-player', name: 'Iron Player', text: 'Played 25 or more games this season.', money: 500, reputation: 40 },
  { id: 'in-profit', name: 'In Profit', text: 'Won more at the tables than was lost this season.', money: 300, reputation: 20 },
];
