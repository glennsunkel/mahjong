/**
 * Tournament rules. Tables of three; the highest score at each table goes through to the next stage,
 * until three players meet at the final table. The player plays their own table with the usual engine.
 * The other tables are played out by the computer players through the `TableSim` that is passed in.
 *
 * Money on tournament tables is only a score. The wallet changes by the entry fee and the prize.
 */
import type { HandResult, MatchState } from '../engine/game';
import { SKILLS, skillRank, type Personality } from '../engine/personalities';
import type { Rng } from '../engine/tiles';
import { TOURNAMENT, TOURNAMENTS, type AchievementDef, type Rank, type TournamentDef } from './config';
import { YOU, awardAchievements, isLast, pay, person, rankOf, tallyGame, tallyHand, worldRank, formatMoney, type Access, type Career } from './career';
import { ROSTER, rosterPlayer, type RosterPlayer } from './roster';
import { eventAccess, eventById, onGame, onTournamentDone, onTournamentEntered } from './depth';
import { defending, feeFor, isPrivateMatch } from './endgame';
import { DEFENCE } from './endgameData';

export interface TableResult {
  /** The three players. The player's own table lists the player first. */
  ids: string[];
  scores: number[];
  winner: string;
}

export interface TournamentState {
  id: string;
  /** 0 for the first stage. */
  stage: number;
  /** The tables of the current stage. The player's table is first and lists the player first. */
  tables: string[][];
  /** The finished stages. */
  history: TableResult[][];
  /** The player's table, while it is being played. */
  match: MatchState | null;
  /** Tables the player has won in this tournament. */
  tablesWon: number;
  handReputation: number;
  wasLast: boolean;
  /** True once the player has discarded a winning tile at the table being played. */
  dealtIn?: boolean;
}

/** Plays a table of computer players and returns what each one is up or down. */
export type TableSim = (players: Personality[], rounds: number) => Promise<number[]>;

export interface TournamentOutcome {
  def: TournamentDef;
  /** 1 to 3 at the final table. Null when the player went out before the final. */
  place: number | null;
  /** The stage the player went out in, or the final. */
  stage: number;
  prize: number;
  reputation: number;
  rankingPoints: number;
  champion: string;
  finalTable: TableResult;
  worldBefore: number;
  worldAfter: number;
  rankBefore: Rank;
  rankAfter: Rank;
  /** The tournament that winning this one opened, if it was not open before. */
  opened: TournamentDef | null;
  achievements: AchievementDef[];
}

export interface StageOutcome {
  def: TournamentDef;
  stage: number;
  /** Every table of the stage, the player's first. */
  tables: TableResult[];
  advanced: boolean;
  /** Set when the tournament is over for the player. */
  outcome: TournamentOutcome | null;
}

/** A ladder tournament or a calendar event. */
export const tournamentById = (id: string): TournamentDef | undefined => TOURNAMENTS.find((t) => t.id === id) ?? eventById(id);

/** How grand an event is, 0 to 9: its place in the ladder, or the tier of a calendar event. */
export const tierOf = (def: TournamentDef): number => def.special?.tier ?? Math.max(0, TOURNAMENTS.indexOf(def));

export function stageName(def: TournamentDef, stage: number): string {
  const last = def.stageRounds.length - 1;
  if (stage === last) return 'Final';
  if (stage === last - 1) return 'Semi-final';
  return `Round ${stage + 1}`;
}

export const roundsText = (rounds: number): string => (rounds === 1 ? 'East round' : rounds === 3 ? 'full game, three rounds' : `${rounds} rounds`);

export const prizeFor = (def: TournamentDef, place: number): number => Math.round(def.firstPrize * (TOURNAMENT.prizeShare[place - 1] ?? 0));

export function tournamentAccess(career: Career, def: TournamentDef): Access {
  if (def.special) return eventAccess(career, def);
  const index = TOURNAMENTS.indexOf(def);
  const before = TOURNAMENTS[index - 1];
  if (before && !career.trophies[before.id]) return { open: false, reason: `Win the ${before.name} to be invited.` };
  if (career.tournament) return { open: false, reason: 'You are in another tournament.' };
  if (career.active) return { open: false, reason: 'Finish or settle the game you left first.' };
  if (career.wallet < feeFor(career, def)) return { open: false, reason: `The entry fee is ${formatMoney(def.entryFee)}.` };
  return { open: true };
}

/** How a roster player plays in this tournament. At the biggest events everyone steps up. */
export function playsAs(def: TournamentDef, p: RosterPlayer): Personality {
  return { skill: SKILLS[Math.min(SKILLS.length - 1, SKILLS.indexOf(p.skill) + def.sharpen)], style: p.style };
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Picks the computer players for a tournament: from the invited levels first, then the nearest levels. */
/** `first` are players who are seated before anyone else: the house members at a club tournament. */
export function pickField(def: TournamentDef, rng: Rng, first: string[] = []): string[] {
  if (def.special?.fieldIds) return [...def.special.fieldIds];
  if (first.length) {
    const rest = pickField(def, rng).filter((id) => !first.includes(id));
    return [...first, ...rest].slice(0, def.players - 1);
  }
  if (def.special?.home) {
    // A city event is for the players who live there. Visitors fill the seats that are left.
    const local = (p: RosterPlayer) => (p.id.startsWith(def.special!.home!) ? 0 : 1);
    return shuffle(ROSTER, rng)
      .sort((a, b) => local(a) - local(b))
      .slice(0, def.players - 1)
      .map((p) => p.id);
  }
  const lo = skillRank(def.field[0]);
  const hi = skillRank(def.field[1]);
  const distance = (p: RosterPlayer) => Math.max(0, lo - skillRank(p.skill), skillRank(p.skill) - hi);
  return shuffle(ROSTER, rng)
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, def.players - 1)
    .map((p) => p.id);
}

/** Seats players at tables of three. The player's table comes first and lists the player first. */
function seat(ids: string[], rng: Rng): string[][] {
  const order = shuffle(ids, rng);
  const tables: string[][] = [];
  for (let i = 0; i < order.length; i += 3) tables.push(order.slice(i, i + 3));
  const mine = tables.findIndex((t) => t.includes(YOU));
  if (mine >= 0) {
    const [table] = tables.splice(mine, 1);
    tables.unshift([YOU, ...table.filter((id) => id !== YOU)]);
  }
  return tables;
}

/** Pays the entry fee and draws the first tables. */
export function enterTournament(career: Career, def: TournamentDef, rng: Rng, now: number): void {
  const fee = feeFor(career, def);
  if (fee > 0) pay(career, -fee, `${def.name} ${def.special?.kind === 'club' ? 'hosting cost' : 'entry fee'}`, now);
  if (!isPrivateMatch(def)) career.stats.tournamentsEntered++;
  onTournamentEntered(career, def, now);
  career.tournament = { id: def.id, stage: 0, tables: seat([YOU, ...pickField(def, rng, def.special?.kind === 'club' ? (career.club?.members ?? []) : [])], rng), history: [], match: null, tablesWon: 0, handReputation: 0, wasLast: false };
}

/** The two computer players at the player's table. */
export function tableOpponents(career: Career): RosterPlayer[] {
  const table = career.tournament?.tables[0] ?? [];
  return table.slice(1).map((id) => rosterPlayer(id)!).filter(Boolean);
}

/** Sits the player down at their table. Every seat starts at zero. */
export function startTable(career: Career, match: MatchState): void {
  const t = career.tournament;
  if (!t) return;
  match.scores = match.scores.map(() => 0);
  t.match = match;
  t.wasLast = false;
  t.dealtIn = false;
}

/** Records one finished hand at the player's table. `match` must already hold the scores after the hand. */
export function recordTournamentHand(career: Career, result: HandResult, match: MatchState, now = Date.now()): void {
  const t = career.tournament;
  if (!t) return;
  t.match = match;
  // Hands at later tournaments are worth more reputation.
  const def = tournamentById(t.id);
  t.handReputation += tallyHand(career, result, 0, now) * (1 + (def ? tierOf(def) : 0));
  if (isLast(match.scores)) t.wasLast = true;
}

/** The winner of a table: the highest score. A tie is decided by lot. */
function winnerOf(ids: string[], scores: number[], rng: Rng): string {
  const top = Math.max(...scores);
  const tied = ids.filter((_, i) => scores[i] === top);
  return tied[Math.floor(rng() * tied.length)];
}

async function playTables(def: TournamentDef, stage: number, tables: string[][], sim: TableSim, rng: Rng): Promise<TableResult[]> {
  const results: TableResult[] = [];
  for (const ids of tables) {
    const scores = await sim(ids.map((id) => playsAs(def, rosterPlayer(id)!)), def.stageRounds[stage]);
    results.push({ ids, scores, winner: winnerOf(ids, scores, rng) });
  }
  return results;
}

/**
 * Ends the player's table, plays the other tables of the stage, and moves the tournament on.
 * `withdrew` counts the player's table as lost whatever the scores are.
 */
export async function finishTable(career: Career, sim: TableSim, rng: Rng, now: number, withdrew = false): Promise<StageOutcome | null> {
  const t = career.tournament;
  const def = t && tournamentById(t.id);
  if (!t || !def) {
    career.tournament = null;
    return null;
  }
  const stage = t.stage;
  const finalStage = def.stageRounds.length - 1;
  const [mine, ...others] = t.tables;
  const scores = t.match?.scores ?? [0, 0, 0];
  const completed = !withdrew && t.match?.finished === true;
  const rivals = mine.slice(1);
  const myResult: TableResult = {
    ids: mine,
    scores,
    winner: completed ? winnerOf(mine, scores, rng) : rivals[scores[1] >= scores[2] ? 0 : 1],
  };
  const won = tallyGame(career, scores, rivals.map(rosterPlayer), completed, t.wasLast) && myResult.winner === YOU;
  if (won) t.tablesWon++;
  onGame(career, { venueId: def.id, tournament: true, completed, won, money: 0, scores, opponentIds: rivals, wasLast: t.wasLast, dealtIn: t.dealtIn === true }, now);
  const tables = [myResult, ...(await playTables(def, stage, others, sim, rng))];
  t.history.push(tables);
  t.match = null;

  if (myResult.winner === YOU && stage < finalStage) {
    t.stage++;
    t.tables = seat(tables.map((r) => r.winner), rng);
    return { def, stage, tables, advanced: true, outcome: null };
  }

  // The tournament is over for the player. The rest is played out so there is a champion.
  let last = tables;
  for (let s = stage + 1; s <= finalStage; s++) {
    last = await playTables(def, s, seat(last.map((r) => r.winner), rng), sim, rng);
    t.history.push(last);
  }
  return { def, stage, tables, advanced: false, outcome: settleTournament(career, def, t, stage, rng, now) };
}

/** Pays prizes, reputation and ranking points once the final table has been played. */
function settleTournament(career: Career, def: TournamentDef, t: TournamentState, outStage: number, rng: Rng, now: number): TournamentOutcome {
  const finalStage = def.stageRounds.length - 1;
  const finalTable = t.history[finalStage][0];
  const lots = new Map(finalTable.ids.map((id) => [id, rng()]));
  // The table winner is first. The other two are placed by score, and a tie by lot.
  const placed = [...finalTable.ids].sort((a, b) => {
    if (a === finalTable.winner) return -1;
    if (b === finalTable.winner) return 1;
    return finalTable.scores[finalTable.ids.indexOf(b)] - finalTable.scores[finalTable.ids.indexOf(a)] || lots.get(a)! - lots.get(b)!;
  });
  const worldBefore = worldRank(career);
  const rankBefore = rankOf(career.reputation);

  /** The share of the winner's reputation and ranking points a player earned. */
  const share = (id: string): number => {
    const place = placed.indexOf(id);
    if (place >= 0) return TOURNAMENT.placeShare[place];
    const tablesWon = t.history.slice(0, finalStage).filter((stage) => stage.some((r) => r.winner === id)).length;
    const semi = finalStage >= 2 && t.history[finalStage - 1].some((r) => r.ids.includes(id)) ? TOURNAMENT.semiShare : 0;
    return Math.max(semi, tablesWon * TOURNAMENT.tableWinShare);
  };

  for (const id of new Set(t.history[0].flatMap((r) => r.ids))) {
    // A private match gives no ranking points, and a legend has no place in the ranking.
    if (def.rankingPoints > 0) career.ranking[id] = (career.ranking[id] ?? 0) + def.rankingPoints * share(id);
    if (id === YOU) continue;
    const record = person(career, id);
    record.tournaments++;
    const place = placed.indexOf(id) + 1;
    if (place > 0) record.earnings += prizeFor(def, place);
    if (place === 1) record.titles++;
  }
  // A private match gives no ranking points, so it does not age the ranking either.
  if (def.rankingPoints > 0) for (const id of Object.keys(career.ranking)) career.ranking[id] *= TOURNAMENT.rankingFade;

  const place = placed.includes(YOU) ? placed.indexOf(YOU) + 1 : null;
  const prize = place ? prizeFor(def, place) : 0;
  if (prize > 0) {
    pay(career, prize, `${def.name} prize`, now);
    career.stats.prizeMoney += prize;
  }
  if (place && def.players >= 27) career.stats.finals++;
  const ladder = TOURNAMENTS.indexOf(def);
  const opened = ladder >= 0 && place === 1 && !career.trophies[def.id] ? (TOURNAMENTS[ladder + 1] ?? null) : null;
  // A rival's match is a private game. It is not counted as a tournament and leaves no trophy.
  if (place === 1 && !isPrivateMatch(def)) {
    career.stats.tournamentsWon++;
    const trophy = (career.trophies[def.id] ??= { wins: 0, firstAt: now });
    trophy.wins++;
  }
  // A champion who wins the title again earns more for it.
  const defended = place === 1 && defending(career, def) ? 1 + DEFENCE.reputationBonus : 1;
  const reputation = Math.round(def.reputation * share(YOU) * defended + t.handReputation);
  career.reputation += reputation;

  const worldAfter = worldRank(career);
  career.rankPrevious = worldBefore;
  career.rankBest = Math.min(career.rankBest, worldAfter);
  career.recent.unshift({ at: now, venueId: def.id, venueName: def.name, place: place ?? 0, money: prize - def.entryFee, reputation });
  career.recent.length = Math.min(career.recent.length, 12);
  career.tournament = null;
  onTournamentDone(career, def, place, prize, now);

  return {
    def,
    place,
    stage: outStage,
    prize,
    reputation,
    rankingPoints: Math.round(def.rankingPoints * share(YOU)),
    champion: finalTable.winner,
    finalTable: { ids: placed, scores: placed.map((id) => finalTable.scores[finalTable.ids.indexOf(id)]), winner: finalTable.winner },
    worldBefore,
    worldAfter,
    rankBefore,
    rankAfter: rankOf(career.reputation),
    opened,
    achievements: awardAchievements(career, now),
  };
}
