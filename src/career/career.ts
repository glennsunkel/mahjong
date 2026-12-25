/**
 * Career mode rules: wallet, reputation, ranks, venues and statistics.
 * The mahjong itself is played by the existing engine. This file only reads its results.
 */
import type { HandResult, MatchState } from '../engine/game';
import { LIMIT_TAI } from '../engine/scoring';
import { CAREER, RANKS, STARTER_TABLES, STARTER_TILES, VENUES, type Opponent, type Rank, type Venue } from './config';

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
}

export interface Settlement extends GameSummary {
  rankBefore: Rank;
  rankAfter: Rank;
  /** Venues that opened because of this game. */
  opened: Venue[];
  /** Money the venue let the player off, because nobody can lose more than they have. */
  forgiven: number;
}

export const RECOVERY_VENUE: Venue = {
  id: CAREER.recovery.id,
  name: CAREER.recovery.name,
  blurb: 'No money on the table. You are paid a little for playing, and more for winning.',
  difficulty: 'Beginner',
  stake: 0,
  rank: 1,
  reputation: CAREER.recovery.reputation,
  opponents: VENUES[0].opponents as [Opponent, Opponent],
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
    stats: { games: 0, gamesWon: 0, hands: 0, handsWon: 0, selfDrawWins: 0, discardWins: 0, dealtIn: 0, streak: 0, longestStreak: 0, biggestHandTai: 0, mostValuableHand: 0, earned: 0, lost: 0, highestBalance: 0, venues: {} },
    ledger: [],
    recent: [],
    active: null,
  };
  pay(career, CAREER.startingMoney, 'Starting money', now);
  // Starting money is not winnings.
  career.stats.earned = 0;
  return career;
}

export const venueById = (id: string): Venue | undefined => (id === RECOVERY_VENUE.id ? RECOVERY_VENUE : VENUES.find((v) => v.id === id));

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

function pay(career: Career, amount: number, label: string, now: number): void {
  career.wallet += amount;
  if (amount > 0) career.stats.earned += amount;
  else career.stats.lost -= amount;
  career.stats.highestBalance = Math.max(career.stats.highestBalance, career.wallet);
  career.ledger.unshift({ at: now, label, amount, balance: career.wallet });
  career.ledger.length = Math.min(career.ledger.length, CAREER.ledgerLimit);
}

/** Sits the player down. Every seat starts at zero, so the table shows what each player is up or down. */
export function startGame(career: Career, venue: Venue, match: MatchState): void {
  match.scores = match.scores.map(() => 0);
  career.active = { venueId: venue.id, match, handReputation: 0 };
}

/** Records one finished hand. `match` must already hold the scores after the hand. */
export function recordHand(career: Career, result: HandResult, match: MatchState): void {
  const game = career.active;
  if (!game) return;
  const venue = venueById(game.venueId);
  if (!venue) return;
  const stats = career.stats;
  const rep = CAREER.reputation;
  game.match = match;
  stats.hands++;
  if (result.winner === 0 && result.score) {
    stats.handsWon++;
    if (result.discarder === null) stats.selfDrawWins++;
    else stats.discardWins++;
    stats.biggestHandTai = Math.max(stats.biggestHandTai, result.score.tai);
    stats.mostValuableHand = Math.max(stats.mostValuableHand, result.payments[0] * pointMoney(venue));
    let earned = rep.handWin;
    if (result.discarder === null) earned += rep.selfDraw;
    if (result.score.tai >= LIMIT_TAI) earned += rep.limitHand;
    else if (result.score.tai >= rep.bigHandTai) earned += rep.bigHand;
    game.handReputation += earned * venue.reputation;
  } else if (result.winner !== null && result.discarder === 0) {
    stats.dealtIn++;
  }
}

/** 1 for the highest score. Players level with the player do not push the player down. */
export const placeOf = (scores: number[], seat = 0): number => 1 + scores.filter((s) => s > scores[seat]).length;

/**
 * Ends the game the player is in, finished or not, and pays or collects the money.
 * Leaving early settles at the scores as they stand, so a losing game cannot be walked away from.
 */
export function settleGame(career: Career, now: number): Settlement | null {
  const game = career.active;
  const venue = game && venueById(game.venueId);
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

  stats.games++;
  stats.streak = won ? stats.streak + 1 : 0;
  stats.longestStreak = Math.max(stats.longestStreak, stats.streak);
  if (won) stats.gamesWon++;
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
  };
}

export const careerKey = (slot: number): string => `career.${slot}`;

/** True when a saved value looks like a career this version can open. */
export function isCareer(value: unknown): value is Career {
  const c = value as Career | undefined;
  return !!c && typeof c === 'object' && c.version === 1 && typeof c.name === 'string' && typeof c.wallet === 'number' && !!c.stats;
}
