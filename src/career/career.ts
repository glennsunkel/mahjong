/**
 * Career mode rules: wallet, reputation, ranks, venues and statistics.
 * The mahjong itself is played by the existing engine. This file only reads its results.
 */
import type { HandResult, MatchState } from '../engine/game';
import { LIMIT_TAI } from '../engine/scoring';
import { skillRank } from '../engine/personalities';
import { ACHIEVEMENTS, CAREER, RANKS, STARTER_TABLES, STARTER_TILES, TOURNAMENT, TOURNAMENTS, VENUES, type AchievementDef, type Rank, type Venue } from './config';
import { ROSTER, rosterByName, type RosterPlayer } from './roster';
import type { TournamentState } from './tournament';
import { COLLECTOR_ITEMS, type Slot } from './catalogue';
import { HOME_ID, boughtCount, homeVenue } from './shop';
import { DESTINATIONS } from './world';
import { CLUB_ID, clubVenue, inHall, type Club, type Held } from './endgame';
import { cityOfVenue, cityVenue, newChallenges, newSeason, onGame, onHand, type ChallengeState, type Contract, type News, type SeasonReview, type SeasonState } from './depth';

/** The player's own entry in rankings and tournament tables. */
export const YOU = 'you';

export interface VenueRecord {
  games: number;
  wins: number;
  net: number;
}

export interface CareerStats {
  games: number;
  gamesWon: number;
  hands: number;
  handsWon: number;
  selfDrawWins: number;
  discardWins: number;
  /** Times the player discarded the tile another player won on. */
  dealtIn: number;
  streak: number;
  longestStreak: number;
  /** The most tai in one of the player's winning hands. */
  biggestHandTai: number;
  /** The most money one of the player's winning hands brought in. */
  mostValuableHand: number;
  earned: number;
  lost: number;
  highestBalance: number;
  venues: Record<string, VenueRecord>;
  tournamentsEntered: number;
  tournamentsWon: number;
  /** Final tables reached. */
  finals: number;
  prizeMoney: number;
  /** Money spent in the shop. It is not counted as money lost at the table. */
  spent: number;
  /** Winnings at casual tables, not counting losses. */
  tableWinnings: number;
  /** Times the player finished ahead of a rival. */
  rivalsBeaten: number;
  /** Tournaments won with one of the three basic tile sets. */
  basicTitles: number;
  invitationalsWon: number;
  /** Titles won again by the player who held them. */
  titleDefences: number;
  /** Seasons finished first in the world ranking. */
  seasonsAtOne: number;
  /** Takings collected from the club. */
  clubIncome: number;
  /** The most tournaments won and the most prize money in one season. */
  bestSeasonTitles: number;
  bestSeasonPrize: number;
  /** Games won after being in last place. */
  comebacks: number;
  /** The highest skill level, counted from 1, at a table the player won. */
  bestBeaten: number;
}

/** What a career knows about one computer player. */
export interface PersonRecord {
  /** Games and tournament tables played against the player. */
  games: number;
  /** Of those, how many the player finished ahead. */
  ahead: number;
  earnings: number;
  titles: number;
  tournaments: number;
  /** The rest is what makes a rival. Careers saved before rivals existed do not have these. */
  /** Tournament tables shared with the player. */
  meetings?: number;
  /** Games that ended close. */
  close?: number;
  /** Games in a row the player finished ahead, up to now. */
  streak?: number;
  /** The biggest lead and the biggest deficit of the player over this opponent, in points. */
  bestMargin?: number;
  worstMargin?: number;
  /** The player's money result of the casual games they shared. */
  money?: number;
  /** The time this player became a rival. */
  rival?: number;
}

export interface Trophy {
  wins: number;
  firstAt: number;
}

export interface LedgerEntry {
  at: number;
  label: string;
  amount: number;
  balance: number;
}

export interface GameSummary {
  at: number;
  venueId: string;
  venueName: string;
  /** 1 = first, 3 = last. */
  place: number;
  money: number;
  reputation: number;
}

/** A game the player has sat down to and not finished. */
export interface ActiveGame {
  venueId: string;
  match: MatchState;
  /** Reputation earned by hands in this game so far. It is added when the game is settled. */
  handReputation: number;
  /** True once the player has been alone in last place in this game. */
  wasLast?: boolean;
  /** True once the player has discarded a winning tile in this game. */
  dealtIn?: boolean;
  /** The two computer players, by name. They are kept because a destination draws them by lot. */
  guests?: [string, string];
}

export interface Career {
  version: 1;
  name: string;
  avatar: number;
  tiles: string;
  table: string;
  createdAt: number;
  wallet: number;
  reputation: number;
  stats: CareerStats;
  ledger: LedgerEntry[];
  recent: GameSummary[];
  active: ActiveGame | null;
  /** The tournament the player is in. */
  tournament: TournamentState | null;
  people: Record<string, PersonRecord>;
  /** World ranking points of the player and of every computer player. */
  ranking: Record<string, number>;
  /** The player's place in the world ranking before the last tournament, and the best place ever. */
  rankPrevious: number;
  rankBest: number;
  trophies: Record<string, Trophy>;
  /** Achievement id to the time it was earned. */
  achievements: Record<string, number>;
  /** Shop item id to the time it was bought. */
  owned: Record<string, number>;
  /** The item in use for each slot. The tile set, the table and the avatar are kept in the fields above. */
  using: Partial<Record<Slot, string>>;
  season: SeasonState;
  /** Seasons finished. */
  seasonsDone: number;
  /** The season that has just ended, until the player has seen it. */
  review: SeasonReview | null;
  challenges: ChallengeState;
  /** Milestone id to the time it was reached. */
  milestones: Record<string, number>;
  sponsor: Contract | null;
  /** Things to tell the player on the next career screen. */
  news: News[];
  /** Games won in each destination, by its code. */
  cityWins: Record<string, number>;
  /** The player's own Mahjong club. */
  club: Club | null;
  /** Matches won against each legend, by the legend's id. */
  legendWins: Record<string, number>;
  /** Titles the player holds, by event id. A title is lost when a season passes without winning it again. */
  held: Record<string, Held>;
}

export interface Settlement extends GameSummary {
  rankBefore: Rank;
  rankAfter: Rank;
  /** Venues that opened because of this game. */
  opened: Venue[];
  /** Money the venue let the player off, because nobody can lose more than they have. */
  forgiven: number;
  achievements: AchievementDef[];
}

export const RECOVERY_VENUE: Venue = {
  id: CAREER.recovery.id,
  name: CAREER.recovery.name,
  blurb: 'No money on the table. You are paid a little for playing, and more for winning.',
  difficulty: 'Beginner',
  stake: 0,
  rank: 1,
  reputation: CAREER.recovery.reputation,
  opponents: VENUES[0].opponents,
  felt: VENUES[0].felt,
};

export function newCareer(name: string, avatar: number, tiles: string, table: string, now: number): Career {
  const career: Career = {
    version: 1,
    name: name.trim().slice(0, 16) || 'Player',
    avatar,
    tiles: STARTER_TILES.some((t) => t.id === tiles) ? tiles : STARTER_TILES[0].id,
    table: STARTER_TABLES.some((t) => t.id === table) ? table : STARTER_TABLES[0].id,
    createdAt: now,
    wallet: 0,
    reputation: 0,
    stats: { games: 0, gamesWon: 0, hands: 0, handsWon: 0, selfDrawWins: 0, discardWins: 0, dealtIn: 0, streak: 0, longestStreak: 0, biggestHandTai: 0, mostValuableHand: 0, earned: 0, lost: 0, highestBalance: 0, venues: {}, tournamentsEntered: 0, tournamentsWon: 0, finals: 0, prizeMoney: 0, spent: 0, tableWinnings: 0, rivalsBeaten: 0, basicTitles: 0, invitationalsWon: 0, titleDefences: 0, seasonsAtOne: 0, clubIncome: 0, bestSeasonTitles: 0, bestSeasonPrize: 0, comebacks: 0, bestBeaten: 0 },
    ledger: [],
    recent: [],
    active: null,
    tournament: null,
    people: {},
    ranking: seedRanking(),
    rankPrevious: ROSTER.length + 1,
    rankBest: ROSTER.length + 1,
    trophies: {},
    achievements: {},
    owned: {},
    using: {},
    season: undefined as unknown as SeasonState,
    seasonsDone: 0,
    review: null,
    challenges: newChallenges(now),
    milestones: {},
    sponsor: null,
    news: [],
    cityWins: {},
    club: null,
    legendWins: {},
    held: {},
  };
  career.season = newSeason(career, 1);
  pay(career, CAREER.startingMoney, 'Starting money', now);
  // Starting money is not winnings.
  career.stats.earned = 0;
  return career;
}

/** The home game depends on the career's room, so it needs the career. */
export function venueById(id: string, career?: Career): Venue | undefined {
  if (id === HOME_ID) return career ? homeVenue(career) : undefined;
  // A club game keeps the two house members it was started with.
  if (id === CLUB_ID) return career ? clubVenue(career, career.active?.venueId === id && career.active.guests ? career.active.guests : VENUES[VENUES.length - 1].opponents) : undefined;
  const city = cityOfVenue(id);
  // The two local players are the ones the game was started with.
  if (city) return cityVenue(city, career?.active?.venueId === id && career.active.guests ? career.active.guests : [VENUES[0].opponents[0], VENUES[0].opponents[1]]);
  return id === RECOVERY_VENUE.id ? RECOVERY_VENUE : VENUES.find((v) => v.id === id);
}

export function rankOf(reputation: number): Rank {
  let rank = RANKS[0];
  for (const r of RANKS) if (reputation >= r.reputation) rank = r;
  return rank;
}

export const nextRank = (reputation: number): Rank | undefined => RANKS.find((r) => r.reputation > reputation);

/** Money one scoring point is worth at a venue. */
export const pointMoney = (venue: Venue): number => CAREER.pointValue * venue.stake;

/** Money the player must hold before sitting down at a venue. */
export const buyIn = (venue: Venue): number => CAREER.buyInPoints * pointMoney(venue);

export type Access = { open: true } | { open: false; reason: string };

export function venueAccess(career: Career, venue: Venue): Access {
  const rank = rankOf(career.reputation);
  if (rank.level < venue.rank) {
    const needed = RANKS[venue.rank - 1];
    return { open: false, reason: `Opens at the rank ${needed.name} (${needed.reputation.toLocaleString()} reputation).` };
  }
  if (career.wallet < buyIn(venue)) return { open: false, reason: `You need ${formatMoney(buyIn(venue))} to sit down here.` };
  return { open: true };
}

/** The free game is offered only when the player cannot afford any venue their rank has opened. */
export function needsRecovery(career: Career): boolean {
  const rank = rankOf(career.reputation);
  return !VENUES.some((v) => v.rank <= rank.level && career.wallet >= buyIn(v));
}

export function formatMoney(amount: number, signed = false): string {
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : '';
  const value = Math.abs(amount);
  // Whole amounts are shown without cents.
  const digits = Number.isInteger(value) ? 0 : 2;
  return `${sign}${CAREER.currency}${value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function pay(career: Career, amount: number, label: string, now: number): void {
  career.wallet += amount;
  if (amount > 0) career.stats.earned += amount;
  else career.stats.lost -= amount;
  career.stats.highestBalance = Math.max(career.stats.highestBalance, career.wallet);
  career.ledger.unshift({ at: now, label, amount, balance: career.wallet });
  career.ledger.length = Math.min(career.ledger.length, CAREER.ledgerLimit);
}

/** Takes money for something bought. It goes in the ledger, and it is counted as spending, not as a loss. */
export function spend(career: Career, amount: number, label: string, now: number): void {
  career.wallet -= amount;
  career.stats.spent += amount;
  career.ledger.unshift({ at: now, label, amount: -amount, balance: career.wallet });
  career.ledger.length = Math.min(career.ledger.length, CAREER.ledgerLimit);
}

/** Sits the player down. Every seat starts at zero, so the table shows what each player is up or down. */
export function startGame(career: Career, venue: Venue, match: MatchState): void {
  match.scores = match.scores.map(() => 0);
  career.active = { venueId: venue.id, match, handReputation: 0, guests: venue.opponents };
}

/**
 * Counts one finished hand in the statistics and returns the reputation it earned, before the venue's multiplier.
 * `moneyPerPoint` is 0 where no money is on the table.
 */
export function tallyHand(career: Career, result: HandResult, moneyPerPoint: number, now = Date.now()): number {
  const stats = career.stats;
  onHand(career, result, now);
  const rep = CAREER.reputation;
  stats.hands++;
  if (result.winner === 0 && result.score) {
    stats.handsWon++;
    if (result.discarder === null) stats.selfDrawWins++;
    else stats.discardWins++;
    stats.biggestHandTai = Math.max(stats.biggestHandTai, result.score.tai);
    stats.mostValuableHand = Math.max(stats.mostValuableHand, result.payments[0] * moneyPerPoint);
    let earned = rep.handWin;
    if (result.discarder === null) earned += rep.selfDraw;
    if (result.score.tai >= LIMIT_TAI) earned += rep.limitHand;
    else if (result.score.tai >= rep.bigHandTai) earned += rep.bigHand;
    return earned;
  }
  if (result.winner !== null && result.discarder === 0) stats.dealtIn++;
  return 0;
}

/** True when the player is alone at the bottom. */
export const isLast = (scores: number[]): boolean => scores.slice(1).every((s) => s > scores[0]);

/** Counts one finished game or tournament table: games, the run of wins, and the record against the two opponents. */
export function tallyGame(career: Career, scores: number[], opponents: (RosterPlayer | undefined)[], completed: boolean, wasLast: boolean): boolean {
  const stats = career.stats;
  const won = completed && placeOf(scores) === 1;
  stats.games++;
  stats.streak = won ? stats.streak + 1 : 0;
  stats.longestStreak = Math.max(stats.longestStreak, stats.streak);
  if (won) {
    stats.gamesWon++;
    if (wasLast) stats.comebacks++;
  }
  opponents.forEach((o, i) => {
    if (!o) return;
    const record = person(career, o.id);
    record.games++;
    if (completed && scores[0] > scores[i + 1]) record.ahead++;
    if (won) stats.bestBeaten = Math.max(stats.bestBeaten, skillRank(o.skill));
  });
  return won;
}

/** Records one finished hand of a casual game. `match` must already hold the scores after the hand. */
export function recordHand(career: Career, result: HandResult, match: MatchState, now = Date.now()): void {
  const game = career.active;
  if (!game) return;
  const venue = venueById(game.venueId, career);
  if (!venue) return;
  game.match = match;
  game.handReputation += tallyHand(career, result, pointMoney(venue), now) * venue.reputation;
  if (isLast(match.scores)) game.wasLast = true;
}

/** 1 for the highest score. Players level with the player do not push the player down. */
export const placeOf = (scores: number[], seat = 0): number => 1 + scores.filter((s) => s > scores[seat]).length;

/**
 * Ends the game the player is in, finished or not, and pays or collects the money.
 * Leaving early settles at the scores as they stand, so a losing game cannot be walked away from.
 */
export function settleGame(career: Career, now: number): Settlement | null {
  const game = career.active;
  const venue = game && venueById(game.venueId, career);
  if (!game || !venue) {
    career.active = null;
    return null;
  }
  const rep = CAREER.reputation;
  const stats = career.stats;
  const rankBefore = rankOf(career.reputation);
  const place = placeOf(game.match.scores);
  const completed = game.match.finished;
  const won = completed && place === 1;

  let money: number;
  let forgiven = 0;
  if (venue.id === RECOVERY_VENUE.id) {
    money = completed ? CAREER.recovery.playReward + (won ? CAREER.recovery.winReward : 0) : 0;
  } else {
    // The wallet holds whole amounts only.
    const owed = Math.round(game.match.scores[0] * pointMoney(venue));
    money = Math.max(owed, -career.wallet);
    forgiven = money - owed;
  }
  if (money !== 0) pay(career, money, venue.name, now);

  tallyGame(career, game.match.scores, opponentsOf(venue), completed, game.wasLast === true);
  onGame(career, { venueId: venue.id, tournament: false, completed, won, money, scores: game.match.scores, opponentIds: opponentsOf(venue).map((o) => o.id), wasLast: game.wasLast === true, dealtIn: game.dealtIn === true }, now);
  const record = (stats.venues[venue.id] ??= { games: 0, wins: 0, net: 0 });
  record.games++;
  record.net += money;
  if (won) record.wins++;

  let reputation = game.handReputation;
  if (won) reputation += (rep.gameWin + Math.min(rep.streakCap, (stats.streak - 1) * rep.streakStep)) * venue.reputation;
  else if (completed && place === 2) reputation += rep.gameSecond * venue.reputation;
  reputation = Math.round(reputation);
  career.reputation += reputation;
  const rankAfter = rankOf(career.reputation);

  const summary: GameSummary = { at: now, venueId: venue.id, venueName: venue.name, place, money, reputation };
  career.recent.unshift(summary);
  career.recent.length = Math.min(career.recent.length, CAREER.recentLimit);
  career.active = null;
  return {
    ...summary,
    rankBefore,
    rankAfter,
    opened: VENUES.filter((v) => v.rank > rankBefore.level && v.rank <= rankAfter.level),
    forgiven,
    achievements: awardAchievements(career, now),
  };
}

// ------------------------------------------------------------------ the computer players

/** The two regulars of a venue. */
export const opponentsOf = (venue: Venue): [RosterPlayer, RosterPlayer] => [rosterByName(venue.opponents[0]), rosterByName(venue.opponents[1])];

export function person(career: Career, id: string): PersonRecord {
  return (career.people[id] ??= { games: 0, ahead: 0, earnings: 0, titles: 0, tournaments: 0 });
}

// ------------------------------------------------------------------ world ranking

/** Every computer player starts with points for their level, a little apart so no two are level. */
function seedRanking(): Record<string, number> {
  const ranking: Record<string, number> = { [YOU]: 0 };
  ROSTER.forEach((p, i) => (ranking[p.id] = TOURNAMENT.rankingSeed[skillRank(p.skill) - 1] + ((i * 37) % 60)));
  return ranking;
}

export interface RankingRow {
  id: string;
  place: number;
  points: number;
}

/** The world ranking, first place first. */
export function worldRanking(career: Career): RankingRow[] {
  return Object.entries(career.ranking)
    .sort((a, b) => b[1] - a[1] || (a[0] === YOU ? 1 : b[0] === YOU ? -1 : a[0].localeCompare(b[0])))
    .map(([id, points], i) => ({ id, points, place: i + 1 }));
}

export const worldRank = (career: Career): number => worldRanking(career).find((r) => r.id === YOU)?.place ?? ROSTER.length + 1;

// ------------------------------------------------------------------ achievements

const EARNED: Record<string, (c: Career) => boolean> = {
  'first-steps': (c) => c.stats.gamesWon >= 1,
  'first-blood': (c) => c.stats.bestBeaten >= 4,
  'giant-slayer': (c) => c.stats.bestBeaten >= 5,
  'comeback-king': (c) => c.stats.comebacks >= 1,
  untouchable: (c) => c.stats.longestStreak >= 10,
  'on-the-board': (c) => c.stats.tournamentsWon >= 1,
  finalist: (c) => c.stats.finals >= 1,
  'local-hero': (c) => !!c.trophies['neighbourhood-open'],
  millionaire: (c) => c.stats.highestBalance >= 1_000_000,
  'top-ten': (c) => c.rankBest <= 10,
  'number-one': (c) => c.rankBest <= 1,
  'world-champion': (c) => !!c.trophies['world-championship'],
  'hall-of-fame': (c) => inHall(c),
  globetrotter: (c) => DESTINATIONS.every((d) => (c.cityWins[d.code] ?? 0) > 0),
  collector: (c) => boughtCount(c) >= COLLECTOR_ITEMS,
  'living-legend': (c) => TOURNAMENTS.filter((t) => t.major).every((t) => !!c.trophies[t.id]),
};

/** Marks the achievements the career has just earned and returns them. */
export function awardAchievements(career: Career, now: number): AchievementDef[] {
  const fresh = ACHIEVEMENTS.filter((a) => !career.achievements[a.id] && EARNED[a.id]?.(career));
  for (const a of fresh) career.achievements[a.id] = now;
  return fresh;
}

export const careerKey = (slot: number): string => `career.${slot}`;

/** True when a saved value looks like a career this version can open. */
export function isCareer(value: unknown): value is Career {
  const c = value as Career | undefined;
  return !!c && typeof c === 'object' && c.version === 1 && typeof c.name === 'string' && typeof c.wallet === 'number' && !!c.stats;
}

/** Gives a career saved by an earlier version of the game the parts that were added since. */
export function upgradeCareer(c: Career): Career {
  const blank = newCareer(c.name, c.avatar, c.tiles, c.table, c.createdAt);
  c.stats = { ...blank.stats, ...c.stats };
  c.tournament ??= null;
  c.people ??= {};
  c.ranking = { ...blank.ranking, ...(c.ranking ?? {}) };
  c.rankPrevious ??= blank.rankPrevious;
  c.rankBest ??= blank.rankBest;
  c.trophies ??= {};
  c.achievements ??= {};
  c.owned ??= {};
  c.using ??= {};
  c.season ??= blank.season;
  c.seasonsDone ??= 0;
  c.review ??= null;
  c.challenges ??= blank.challenges;
  c.milestones ??= {};
  c.sponsor ??= null;
  c.news ??= [];
  c.cityWins ??= {};
  c.club ??= null;
  c.legendWins ??= {};
  c.held ??= {};
  return c;
}
