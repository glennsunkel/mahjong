/**
 * The endgame: the player's own Mahjong club, the legends, title defences and the Hall of Fame.
 * Every number for these is in this file. The rules that read it are in endgame.ts.
 */
import type { Skill, Style } from '../engine/personalities';

// ------------------------------------------------------------------ the club

export interface ClubTier {
  name: string;
  text: string;
  price: number;
  /** Stake and reputation multiplier of a private game at the club. */
  stake: number;
  reputation: number;
  /** Multiplies what a table earns in a day. */
  income: number;
  maxTables: number;
  tablePrice: number;
  prestige: number;
  /** First prize of a nine-player club tournament. A 27-player one pays three times as much. */
  firstPrize: number;
  tournamentReputation: number;
}

export interface ClubStaff {
  id: string;
  name: string;
  text: string;
  /** Paid once. */
  hire: number;
  /** Paid every day out of the club's takings. */
  wage: number;
  /** Share added to what the tables earn. */
  income: number;
  prestige: number;
}

export const CLUB = {
  /** The career rank level that lets the player buy a club. */
  rank: 6,
  /** Premises, from the first the player can buy to the grandest. */
  tiers: [
    { name: 'Back-street club', text: 'Four rooms above a tea shop. It needs work.', price: 500_000, stake: 100, reputation: 8, income: 1, maxTables: 4, tablePrice: 40_000, prestige: 1, firstPrize: 200_000, tournamentReputation: 800 },
    { name: 'City club', text: 'A whole floor in the middle of town.', price: 2_000_000, stake: 250, reputation: 12, income: 2, maxTables: 8, tablePrice: 100_000, prestige: 3, firstPrize: 500_000, tournamentReputation: 1500 },
    { name: 'Grand club', text: 'Its own building, with a hall for championship finals.', price: 8_000_000, stake: 500, reputation: 16, income: 4, maxTables: 12, tablePrice: 250_000, prestige: 6, firstPrize: 1_500_000, tournamentReputation: 3000 },
  ] as ClubTier[],
  /** Tables a new club has. */
  startTables: 2,
  /** What one table earns in one day at the first premises, before staff. */
  tableIncome: 1500,
  /** One prestige point for every this many tables. */
  tablesPerPrestige: 4,
  /** Renovations are done in this order. */
  renovations: [
    { name: 'Fresh paint and new lamps', price: 50_000, prestige: 1 },
    { name: 'Rosewood interior', price: 250_000, prestige: 2 },
    { name: 'Gold leaf and jade', price: 1_000_000, prestige: 3 },
  ],
  staff: [
    { id: 'host', name: 'Floor host', text: 'Greets the members and fills the tables.', hire: 20_000, wage: 500, income: 0.25, prestige: 1 },
    { id: 'tea', name: 'Tea master', text: 'Good tea keeps players at the table.', hire: 10_000, wage: 300, income: 0.15, prestige: 1 },
    { id: 'accountant', name: 'Accountant', text: 'Stops the money from leaking away.', hire: 15_000, wage: 200, income: 0.1, prestige: 0 },
    { id: 'doorman', name: 'Doorman', text: 'A uniform at the door says this is a serious club.', hire: 8_000, wage: 300, income: 0, prestige: 2 },
  ] as ClubStaff[],
  /** What it costs to bring a notable player in as a house member, and the prestige each one brings. Only Experts and Masters are notable. */
  memberFee: { expert: 50_000, master: 150_000 } as Partial<Record<Skill, number>>,
  memberPrestige: { expert: 1, master: 2 } as Partial<Record<Skill, number>>,
  /** One member for each table. Members count for at most this much prestige. */
  memberPrestigeCap: 6,
  /** The club pays this share of the first prize to host a tournament. */
  hostingShare: 0.4,
  /** Tables a tournament needs: one for every three players. Each tournament hosted adds prestige, up to the cap. */
  hostedPrestige: 2,
  hostedPrestigeCap: 6,
  /** Prestige needed for one to five stars. */
  stars: [0, 5, 10, 17, 26],
} as const;

// ------------------------------------------------------------------ legends

export interface LegendDef {
  id: string;
  name: string;
  home: string;
  style: Style;
  /** The tile face used as the avatar. */
  avatar: number;
  story: string;
  /** What the player must have done before the legend accepts a match, in words. The check is in endgame.ts. */
  asks: string;
  /** The entry fee. The winner takes twice the fee. */
  fee: number;
  reputation: number;
}

/** Retired champions. Each plays one match a season against a player who has earned it: a full game of three rounds. */
export const LEGENDS: LegendDef[] = [
  { id: 'lg1', name: 'The Abbot', home: 'Bangkok', style: 'defender', avatar: 15, story: 'He has not discarded a winning tile in public for eleven years.', asks: 'Win the National Open.', fee: 100_000, reputation: 1500 },
  { id: 'lg2', name: 'Madam Phoenix', home: 'Hong Kong', style: 'aggressor', avatar: 13, story: 'She won her first title at sixteen and has never slowed down.', asks: 'Reach the top ten of the world ranking.', fee: 200_000, reputation: 2500 },
  { id: 'lg3', name: 'Iron Abacus Chan', home: 'Shanghai', style: 'strategist', avatar: 12, story: 'He counts every tile, and remembers every hand you have played.', asks: 'Win the World Mahjong Championship.', fee: 400_000, reputation: 4000 },
  { id: 'lg4', name: 'The Jade Empress', home: 'Macau', style: 'riskTaker', avatar: 14, story: 'She plays only for hands worth remembering.', asks: 'Reach first place in the world ranking.', fee: 700_000, reputation: 6000 },
  { id: 'lg5', name: 'Old Master of Nine Dragons', home: 'Taipei', style: 'grandmaster', avatar: 16, story: 'The teacher of champions. Nobody living has beaten him over a full game.', asks: 'Defeat the other four legends.', fee: 1_000_000, reputation: 10_000 },
];

// ------------------------------------------------------------------ title defences

export const DEFENCE = {
  /** The champion of last season does not pay the entry fee. */
  freeEntry: true,
  /** A title that is defended pays this much more reputation than a first win. */
  reputationBonus: 0.5,
} as const;

// ------------------------------------------------------------------ Hall of Fame

export interface HallDef {
  id: string;
  text: string;
}

/** The ultimate career milestones. A career that has met all of them enters the Hall of Fame. The checks are in endgame.ts. */
export const HALL: HallDef[] = [
  { id: 'legend-rank', text: 'Reach the rank Mahjong Legend.' },
  { id: 'majors', text: 'Win every major championship.' },
  { id: 'number-one', text: 'Finish a season first in the world ranking.' },
  { id: 'defender', text: 'Defend a title three times.' },
  { id: 'legends', text: 'Defeat all five legends.' },
  { id: 'prize-money', text: 'Win $10,000,000 in prize money.' },
  { id: 'club', text: 'Own a club with five stars.' },
  { id: 'host', text: 'Host a tournament at your club.' },
  { id: 'globetrotter', text: 'Win a game in every destination.' },
  { id: 'collector', text: 'Earn the Collector achievement.' },
];

export const HALL_NUMBERS = { defences: 3, prizeMoney: 10_000_000 } as const;
