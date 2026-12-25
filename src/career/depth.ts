/**
 * The rules of the wider career: seasons and the calendar, destinations, rivals, sponsors, challenges and milestones.
 * The numbers are in world.ts. career.ts and tournament.ts report what happened through the four `on…` functions at the end of this file.
 */
import type { HandResult } from '../engine/game';
import { LIMIT_TAI } from '../engine/scoring';
import { skillRank } from '../engine/personalities';
import { RANKS, TOURNAMENTS, type TournamentDef, type Venue } from './config';
import { formatMoney, pay, person, rankOf, worldRank, type Access, type Career, type PersonRecord } from './career';
import { ROSTER, rosterPlayer, type RosterPlayer } from './roster';
import { itemById, using } from './shop';
import { clubDays, collect, endgameEventById, endgameInvited, isPrivateMatch, loseTitles, titleWon } from './endgame';
import { LEGENDS } from './endgameData';
import { AWARDS, CHALLENGES, DAILY_CHALLENGES, DESTINATIONS, MILESTONES, RIVALS, RIVAL_MATCH, SEASON, SPECIAL_EVENTS, SPONSORS, WEEKLY_CHALLENGES, destinationByCode, type AwardDef, type ChallengeDef, type Destination, type Metric, type MilestoneDef, type SponsorDef, type SponsorGoal } from './world';

/** How much bigger rewards are at the career's rank. */
export const rankMultiplier = (career: Career): number => SEASON.rankMultiplier[rankOf(career.reputation).level - 1];

// ------------------------------------------------------------------ news

export interface News {
  at: number;
  text: string;
}

/** Keeps something to tell the player on the next career screen. */
export function tell(career: Career, text: string, now: number): void {
  career.news.unshift({ at: now, text });
  career.news.length = Math.min(career.news.length, 20);
}

/** Returns what there is to tell, oldest first, and forgets it. */
export function takeNews(career: Career): News[] {
  const news = [...career.news].reverse();
  career.news = [];
  return news;
}

// ------------------------------------------------------------------ destinations

const CITY_PREFIX = 'city:';

export const cityVenueId = (code: string): string => `${CITY_PREFIX}${code}`;
/** The destination a venue id belongs to, or undefined for a venue at home. */
export const cityOfVenue = (venueId: string): Destination | undefined => (venueId.startsWith(CITY_PREFIX) ? destinationByCode(venueId.slice(CITY_PREFIX.length)) : undefined);

export const localsOf = (dest: Destination): RosterPlayer[] => ROSTER.filter((p) => p.id.startsWith(dest.code));

export function destinationAccess(career: Career, dest: Destination): Access {
  if (rankOf(career.reputation).level >= dest.rank) return { open: true };
  const needed = RANKS[dest.rank - 1];
  return { open: false, reason: `Opens at the rank ${needed.name} (${needed.reputation.toLocaleString()} reputation).` };
}

/** A casual game at the tables of a destination, against two of the players who live there. */
export function cityVenue(dest: Destination, guests: [string, string]): Venue {
  return {
    id: cityVenueId(dest.code),
    name: `${dest.city} tables`,
    blurb: dest.blurb,
    difficulty: ['Beginner', 'Easy', 'Moderate', 'Moderate', 'Hard', 'Hard', 'Expert', 'Expert', 'Elite', 'Legendary'][DESTINATIONS.indexOf(dest)] ?? 'Hard',
    stake: dest.stake,
    rank: dest.rank,
    reputation: dest.reputation,
    opponents: guests,
    felt: dest.felt,
  };
}

/** Two local players to sit down with, drawn by lot. */
export function drawLocals(dest: Destination, rng: () => number): [string, string] {
  const locals = localsOf(dest);
  const first = Math.floor(rng() * locals.length);
  const second = (first + 1 + Math.floor(rng() * (locals.length - 1))) % locals.length;
  return [locals[first].name, locals[second].name];
}

// ------------------------------------------------------------------ rivals

/** How strong a rivalry is. It grows with every game, and faster with close games and tournament tables. */
export const heat = (r: PersonRecord): number => r.games * RIVALS.heat.game + (r.close ?? 0) * RIVALS.heat.close + (r.meetings ?? 0) * RIVALS.heat.tournament;

export interface Rival {
  player: RosterPlayer;
  record: PersonRecord;
}

/** The career's rivals, the fiercest first. */
export function rivalsOf(career: Career): Rival[] {
  return Object.entries(career.people)
    .filter(([, r]) => r.rival)
    .map(([id, record]) => ({ player: rosterPlayer(id)!, record }))
    .filter((r) => r.player)
    .sort((a, b) => heat(b.record) - heat(a.record) || a.player.id.localeCompare(b.player.id))
    .slice(0, RIVALS.most);
}

function noteMeeting(career: Career, id: string, margin: number, completed: boolean, tournament: boolean, money: number, now: number): boolean {
  const r = person(career, id);
  const wasRival = rivalsOf(career).some((x) => x.player.id === id);
  if (tournament) r.meetings = (r.meetings ?? 0) + 1;
  r.money = (r.money ?? 0) + money;
  if (completed) {
    if (Math.abs(margin) <= RIVALS.closeMargin) r.close = (r.close ?? 0) + 1;
    r.streak = margin > 0 ? (r.streak ?? 0) + 1 : 0;
    r.bestMargin = Math.max(r.bestMargin ?? 0, margin);
    r.worstMargin = Math.min(r.worstMargin ?? 0, margin);
  }
  // A legend is met once a season at most. They are above rivalries.
  if (!r.rival && !LEGENDS.some((l) => l.id === id) && r.games >= RIVALS.minGames && heat(r) >= RIVALS.minHeat) {
    r.rival = now;
    const p = rosterPlayer(id);
    if (p) tell(career, `${p.name} of ${p.home} is now your rival. You have met ${r.games} times.`, now);
  }
  return wasRival && completed && margin > 0;
}

// ------------------------------------------------------------------ seasons and the calendar

export interface SeasonStats {
  games: number;
  gamesWon: number;
  tournaments: number;
  titles: number;
  finals: number;
  prize: number;
  /** Winnings less losses at casual tables. */
  tableMoney: number;
}

export interface SeasonState {
  number: number;
  /** 1 to SEASON.days. */
  day: number;
  stats: SeasonStats;
  /** Calendar events entered this season: the event id to the place reached, 0 for out before the final, -1 while it is being played. */
  done: Record<string, number>;
  /** The id of the match a rival has asked for this season. */
  rival: string | null;
  /** True once a sponsor has been signed this season. */
  signed: boolean;
}

export interface Award {
  def: AwardDef;
  money: number;
}

/** What is shown when a season ends. */
export interface SeasonReview {
  season: number;
  stats: SeasonStats;
  worldRank: number;
  awards: Award[];
  /** How the sponsor's contract ended, in words. */
  sponsor: string | null;
  /** Titles the player held and did not win again this season, by name. */
  lost?: string[];
  /** What the club took this season and had not been collected. */
  takings?: number;
}

const RIVAL_PREFIX = 'rival:';

/** A rival's match is a table of three with the rival and one of the rival's friends. Everything about it is in its id. */
function rivalMatchDef(id: string): TournamentDef | undefined {
  const [, rivalId, friendId, levelText] = id.split(':');
  const rival = rosterPlayer(rivalId);
  const level = Number(levelText);
  if (!rival || !rosterPlayer(friendId) || !(level >= 1)) return undefined;
  const fee = RIVAL_MATCH.fee * SEASON.rankMultiplier[level - 1];
  return {
    id,
    name: `${rival.name}'s challenge`,
    blurb: `${rival.name} wants a match with you, and has brought a friend.`,
    players: 3,
    entryFee: fee,
    firstPrize: fee * 2,
    stageRounds: [1],
    field: [rival.skill, rival.skill],
    sharpen: 0,
    reputation: RIVAL_MATCH.reputation * level,
    rankingPoints: 0,
    major: false,
    special: { kind: 'rival', days: RIVAL_MATCH.days, fieldIds: [rivalId, friendId], tier: level - 1 },
  };
}

/** A calendar event by its id. */
export function eventById(id: string): TournamentDef | undefined {
  return id.startsWith(RIVAL_PREFIX) ? rivalMatchDef(id) : (SPECIAL_EVENTS.find((e) => e.id === id) ?? endgameEventById(id));
}

/** A tournament, a city event, an invitational or a rival's match by its id. */
export const eventName = (id: string): string => (TOURNAMENTS.find((t) => t.id === id) ?? eventById(id))?.name ?? 'tournament';

export function newSeason(career: Career, number: number): SeasonState {
  const top = rivalsOf(career)[0];
  let rival: string | null = null;
  if (top) {
    // The friend is the neighbour of the rival whose level is nearest.
    const friend = ROSTER.filter((p) => p.home === top.player.home && p.id !== top.player.id).sort((a, b) => Math.abs(skillRank(a.skill) - skillRank(top.player.skill)) - Math.abs(skillRank(b.skill) - skillRank(top.player.skill)))[0];
    if (friend) rival = `${RIVAL_PREFIX}${top.player.id}:${friend.id}:${rankOf(career.reputation).level}`;
  }
  return { number, day: 1, stats: { games: 0, gamesWon: 0, tournaments: 0, titles: 0, finals: 0, prize: 0, tableMoney: 0 }, done: {}, rival, signed: false };
}

/** The events of the season in calendar order, with the rival's match when there is one. */
export function seasonEvents(career: Career): TournamentDef[] {
  const rival = career.season.rival ? eventById(career.season.rival) : undefined;
  return [...SPECIAL_EVENTS, ...(rival ? [rival] : [])].sort((a, b) => a.special!.days[0] - b.special!.days[0]);
}

/** Whether the career is asked to an event at all: by rank for a city event, by reputation for an invitational. */
export function invited(career: Career, def: TournamentDef): Access {
  const sp = def.special;
  if (sp?.kind === 'city') return destinationAccess(career, destinationByCode(sp.home!)!);
  if (sp?.kind === 'invitational' && career.reputation < sp.reputation!) return { open: false, reason: `Invitations go to players with ${sp.reputation!.toLocaleString()} reputation.` };
  if (sp?.kind === 'legend' || sp?.kind === 'club') return endgameInvited(career, def);
  return { open: true };
}

export type EventStatus = 'played' | 'missed' | 'open' | 'coming' | 'closed';

export function eventStatus(career: Career, def: TournamentDef): EventStatus {
  const [from, to] = def.special!.days;
  if (career.season.done[def.id] !== undefined) return 'played';
  if (career.season.day > to) return 'missed';
  if (!invited(career, def).open) return 'closed';
  return career.season.day < from ? 'coming' : 'open';
}

/** Whether the player may sit down at a calendar event now. */
export function eventAccess(career: Career, def: TournamentDef): Access {
  const [from] = def.special!.days;
  const asked = invited(career, def);
  if (career.season.done[def.id] !== undefined) return { open: false, reason: 'You have played this event this season. It returns next season.' };
  if (!asked.open) return asked;
  if (career.season.day > def.special!.days[1]) return { open: false, reason: 'It is over for this season. It returns next season.' };
  if (career.season.day < from) return { open: false, reason: `It starts on day ${from}.` };
  if (career.tournament) return { open: false, reason: 'You are in another tournament.' };
  if (career.active) return { open: false, reason: 'Finish or settle the game you left first.' };
  if (career.wallet < def.entryFee) return { open: false, reason: `${def.special!.kind === 'club' ? 'Hosting costs' : 'The entry fee is'} ${formatMoney(def.entryFee)}.` };
  return { open: true };
}

/** The day the next event the career is asked to starts, or null when there is none left this season. */
export function nextEventDay(career: Career): number | null {
  const days = seasonEvents(career)
    .filter((e) => career.season.done[e.id] === undefined && invited(career, e).open && e.special!.days[0] > career.season.day)
    .map((e) => e.special!.days[0]);
  return days.length ? Math.min(...days) : null;
}

const SEASON_AWARD: Record<string, (c: Career, rank: number) => boolean> = {
  'number-one': (_, rank) => rank === 1,
  'top-ten': (_, rank) => rank > 1 && rank <= 10,
  'top-fifty': (_, rank) => rank > 10 && rank <= 50,
  'title-winner': (c) => c.season.stats.titles >= 1 && c.season.stats.titles < 3,
  'multi-champion': (c) => c.season.stats.titles >= 3,
  'iron-player': (c) => c.season.stats.games >= 25,
  'in-profit': (c) => c.season.stats.tableMoney > 0,
};

/** Closes the season: awards, the end of the sponsor's contract, and a fresh calendar. */
export function endSeason(career: Career, now: number): SeasonReview {
  const rank = worldRank(career);
  const multiplier = rankMultiplier(career);
  const awards: Award[] = AWARDS.filter((a) => SEASON_AWARD[a.id]?.(career, rank)).map((def) => ({ def, money: def.money * multiplier }));
  for (const a of awards) {
    pay(career, a.money, `Season ${career.season.number} award: ${a.def.name}`, now);
    career.reputation += a.def.reputation;
  }

  let sponsor: string | null = null;
  const contract = career.sponsor;
  const def = contract && SPONSORS.find((s) => s.id === contract.id);
  if (contract && def) {
    if (def.goal === 'topRank' && !contract.done && rank <= def.count) completeContract(career, def, now);
    sponsor = contract.done ? `Your contract with ${def.name} is complete. They paid the bonus of ${formatMoney(def.bonus)}.` : `Your contract with ${def.name} has ended. The goal was not met, so no bonus was paid.`;
  }
  career.sponsor = null;

  // The endgame: seasons at number one, records, titles that were not defended, and the club's takings.
  const ended = career.season.number;
  if (rank === 1) career.stats.seasonsAtOne++;
  career.stats.bestSeasonTitles = Math.max(career.stats.bestSeasonTitles, career.season.stats.titles);
  career.stats.bestSeasonPrize = Math.max(career.stats.bestSeasonPrize, career.season.stats.prize);
  const lost = loseTitles(career, ended, eventName);
  const takings = collect(career, now);

  const review: SeasonReview = { season: ended, stats: career.season.stats, worldRank: rank, awards, sponsor, lost, takings };
  career.seasonsDone++;
  career.season = newSeason(career, career.season.number + 1);
  career.review = review;
  checkMilestones(career, now);
  return review;
}

/** Moves the calendar on. The season ends when its last day has passed. */
export function advanceDays(career: Career, days: number, now: number): void {
  clubDays(career, Math.max(0, Math.min(days, SEASON.days + 1 - career.season.day)));
  career.season.day += days;
  if (career.season.day > SEASON.days) endSeason(career, now);
}

/** Rests until the next event the career is asked to, or to the end of the season when there is none. */
export function rest(career: Career, now: number): void {
  if (career.active || career.tournament) return;
  const next = nextEventDay(career);
  advanceDays(career, (next ?? SEASON.days + 1) - career.season.day, now);
}

// ------------------------------------------------------------------ sponsors

export interface Contract {
  id: string;
  /** How far the goal has come. */
  count: number;
  done: boolean;
}

export const sponsorById = (id: string): SponsorDef | undefined => SPONSORS.find((s) => s.id === id);

/** What the sponsor asks for, in words. */
export function goalText(def: SponsorDef): string {
  const gift = def.signingGift ? itemById(def.signingGift)?.name : '';
  const texts: Record<SponsorGoal, string> = {
    useItem: `Play ${def.count} games using the ${gift} before the season ends.`,
    tournaments: `Enter ${def.count} tournaments before the season ends.`,
    final: 'Reach a final table before the season ends.',
    gamesWon: `Win ${def.count} games before the season ends.`,
    title: 'Win a tournament before the season ends.',
    topRank: `Finish the season in the top ${def.count} of the world ranking.`,
  };
  return texts[def.goal];
}

export function sponsorAccess(career: Career, def: SponsorDef): Access {
  if (career.sponsor) return { open: false, reason: career.sponsor.id === def.id ? 'This is your sponsor.' : 'You have a sponsor this season.' };
  if (career.season.signed) return { open: false, reason: 'You have already had a contract this season. Sponsors sign again next season.' };
  if (rankOf(career.reputation).level < def.rank) return { open: false, reason: `They sign players of the rank ${RANKS[def.rank - 1].name} and above.` };
  return { open: true };
}

/** Signs for the rest of the season. The fee is paid at once. */
export function signSponsor(career: Career, def: SponsorDef, now: number): boolean {
  if (!sponsorAccess(career, def).open) return false;
  career.sponsor = { id: def.id, count: 0, done: false };
  career.season.signed = true;
  pay(career, def.fee, `${def.name}: signing fee`, now);
  if (def.signingGift) {
    career.owned[def.signingGift] ??= now;
    const item = itemById(def.signingGift);
    if (item?.slot === 'tiles') career.tiles = item.id;
  }
  return true;
}

function completeContract(career: Career, def: SponsorDef, now: number): void {
  const contract = career.sponsor;
  if (!contract || contract.done) return;
  contract.done = true;
  contract.count = Math.max(contract.count, def.goal === 'topRank' ? 0 : def.count);
  pay(career, def.bonus, `${def.name}: bonus`, now);
  if (def.gift) career.owned[def.gift] ??= now;
  const gift = def.gift ? itemById(def.gift) : undefined;
  tell(career, `You met the goal of ${def.name}. They paid a bonus of ${formatMoney(def.bonus)}${gift ? ` and gave you the ${gift.name}` : ''}.`, now);
}

function sponsorCount(career: Career, goal: SponsorGoal, now: number): void {
  const contract = career.sponsor;
  const def = contract && sponsorById(contract.id);
  if (!contract || !def || contract.done || def.goal !== goal) return;
  contract.count++;
  if (contract.count >= def.count) completeContract(career, def, now);
}

// ------------------------------------------------------------------ challenges

export interface ChallengeState {
  /** The day and the week the counts below belong to. */
  day: string;
  week: string;
  daily: Partial<Record<Metric, number>>;
  weekly: Partial<Record<Metric, number>>;
  /** Games won in a row, counted within the day and within the week. */
  runs: [number, number];
  /** Places won at, within the day and within the week. */
  venues: [string[], string[]];
  /** Challenges already paid: the day or week, a colon, and the challenge id. */
  paid: string[];
}

const pad = (n: number): string => String(n).padStart(2, '0');

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The week starts on Monday. The key is the date of that Monday. */
export function weekKey(now: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `w${dayKey(d.getTime())}`;
}

export const newChallenges = (now: number): ChallengeState => ({ day: dayKey(now), week: weekKey(now), daily: {}, weekly: {}, runs: [0, 0], venues: [[], []], paid: [] });

/** Starts the counts again when a new day or a new week has begun. */
export function refreshChallenges(career: Career, now: number): void {
  const c = career.challenges;
  const day = dayKey(now);
  const week = weekKey(now);
  if (c.day !== day) {
    c.day = day;
    c.daily = {};
    c.runs[0] = 0;
    c.venues[0] = [];
  }
  if (c.week !== week) {
    c.week = week;
    c.weekly = {};
    c.runs[1] = 0;
    c.venues[1] = [];
  }
  c.paid = c.paid.filter((p) => p.startsWith(`${day}:`) || p.startsWith(`${week}:`));
}

/** Picks `count` challenges from a pool. The same day or week always gives the same ones. */
function pick(pool: ChallengeDef[], key: string, count: number): ChallengeDef[] {
  let seed = 2166136261;
  for (const ch of key) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const next = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9;
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296;
  };
  const left = [...pool];
  const out: ChallengeDef[] = [];
  while (out.length < count && left.length) out.push(left.splice(Math.floor(next() * left.length), 1)[0]);
  return out;
}

export interface ChallengeView {
  def: ChallengeDef;
  weekly: boolean;
  text: string;
  progress: number;
  done: boolean;
  money: number;
  reputation: number;
}

/** Today's and this week's challenges with how far each has come. Call refreshChallenges first. */
export function challengesNow(career: Career): ChallengeView[] {
  const c = career.challenges;
  const multiplier = rankMultiplier(career);
  const view = (def: ChallengeDef, weekly: boolean): ChallengeView => ({
    def,
    weekly,
    text: def.text.replace('#', String(def.target)),
    progress: Math.min(def.target, (weekly ? c.weekly : c.daily)[def.metric] ?? 0),
    done: c.paid.includes(`${weekly ? c.week : c.day}:${def.id}`),
    money: (weekly ? CHALLENGES.weeklyMoney : CHALLENGES.dailyMoney) * multiplier,
    reputation: Math.round((weekly ? CHALLENGES.weeklyReputation : CHALLENGES.dailyReputation) * Math.sqrt(multiplier)),
  });
  return [...pick(DAILY_CHALLENGES, c.day, CHALLENGES.daily).map((d) => view(d, false)), ...pick(WEEKLY_CHALLENGES, c.week, CHALLENGES.weekly).map((d) => view(d, true))];
}

/** Pays every challenge that has just been met. */
function payChallenges(career: Career, now: number): void {
  const c = career.challenges;
  for (const v of challengesNow(career)) {
    if (v.done || v.progress < v.def.target) continue;
    c.paid.push(`${v.weekly ? c.week : c.day}:${v.def.id}`);
    pay(career, v.money, `${v.weekly ? 'Weekly' : 'Daily'} challenge: ${v.text}`, now);
    career.reputation += v.reputation;
    tell(career, `${v.weekly ? 'Weekly' : 'Daily'} challenge done: ${v.text}. You earned ${formatMoney(v.money)} and ${v.reputation} reputation.`, now);
  }
}

function count(career: Career, metric: Metric, now: number, to?: number): void {
  refreshChallenges(career, now);
  const c = career.challenges;
  for (const counts of [c.daily, c.weekly]) counts[metric] = to === undefined ? (counts[metric] ?? 0) + 1 : Math.max(counts[metric] ?? 0, to);
}

// ------------------------------------------------------------------ milestones

const MILESTONE: Record<string, (c: Career) => boolean> = {
  'table-earner': (c) => c.stats.tableWinnings >= 10_000,
  'five-venues': (c) => Object.values(c.stats.venues).filter((v) => v.wins > 0).length >= 5,
  'rare-hand': (c) => c.stats.biggestHandTai >= LIMIT_TAI,
  'basic-champion': (c) => c.stats.basicTitles >= 1,
  'rival-beater': (c) => c.stats.rivalsBeaten >= 5,
  traveller: (c) => Object.keys(c.cityWins).length >= 5,
  invited: (c) => c.stats.invitationalsWon >= 1,
  veteran: (c) => c.seasonsDone >= 3,
};

/** Pays the milestones the career has just reached and returns them. */
export function checkMilestones(career: Career, now: number): MilestoneDef[] {
  const fresh = MILESTONES.filter((m) => !career.milestones[m.id] && MILESTONE[m.id]?.(career));
  for (const m of fresh) {
    career.milestones[m.id] = now;
    pay(career, m.money, `Milestone: ${m.name}`, now);
    career.reputation += m.reputation;
    tell(career, `Milestone reached: ${m.name}. ${m.text} You earned ${formatMoney(m.money)} and ${m.reputation} reputation.`, now);
  }
  return fresh;
}

// ------------------------------------------------------------------ what career.ts and tournament.ts report

const BASIC_TILES = ['jade', 'indigo', 'amber'];

/** One finished hand, at a casual table or a tournament table. */
export function onHand(career: Career, result: HandResult, now: number): void {
  if (result.winner === 0 && result.score) {
    count(career, 'handsWon', now);
    if (result.discarder === null) count(career, 'selfDraws', now);
    if (result.score.tai >= CHALLENGES.bigHandTai) count(career, 'bigHands', now);
    payChallenges(career, now);
  } else if (result.winner !== null && result.discarder === 0) {
    const game = career.tournament?.match ? career.tournament : career.active;
    if (game) game.dealtIn = true;
  }
}

export interface GameReport {
  venueId: string;
  tournament: boolean;
  completed: boolean;
  won: boolean;
  /** Money the game brought the player. 0 at a tournament table. */
  money: number;
  scores: number[];
  opponentIds: string[];
  wasLast: boolean;
  dealtIn: boolean;
}

/** One finished casual game or tournament table. */
export function onGame(career: Career, g: GameReport, now: number): void {
  const season = career.season.stats;
  const city = cityOfVenue(g.venueId);
  count(career, 'games', now);
  season.games++;
  if (g.tournament) count(career, 'tables', now);
  else {
    season.tableMoney += g.money;
    if (g.money > 0) career.stats.tableWinnings += g.money;
    if (g.venueId === 'home') count(career, 'homeGames', now);
    if (city && city.code !== DESTINATIONS[0].code) count(career, 'awayGames', now);
  }
  if (g.completed && !g.dealtIn) count(career, 'cleanGames', now);

  const c = career.challenges;
  c.runs = [g.won ? c.runs[0] + 1 : 0, g.won ? c.runs[1] + 1 : 0];
  if (g.won) {
    season.gamesWon++;
    count(career, 'gamesWon', now);
    if (g.tournament) count(career, 'tablesWon', now);
    if (g.wasLast) count(career, 'comebacks', now);
    for (const i of [0, 1]) {
      if (!c.venues[i].includes(g.venueId)) c.venues[i].push(g.venueId);
      const counts = i === 0 ? c.daily : c.weekly;
      counts.streak = Math.max(counts.streak ?? 0, c.runs[i]);
      counts.venuesWon = c.venues[i].length;
    }
    if (city) career.cityWins[city.code] = (career.cityWins[city.code] ?? 0) + 1;
    sponsorCount(career, 'gamesWon', now);
  }

  g.opponentIds.forEach((id, i) => {
    if (noteMeeting(career, id, g.scores[0] - g.scores[i + 1], g.completed, g.tournament, g.money, now)) {
      career.stats.rivalsBeaten++;
      count(career, 'rivalsBeaten', now);
    }
  });

  const contract = career.sponsor && sponsorById(career.sponsor.id);
  if (contract?.goal === 'useItem' && using(career, 'tiles').id === contract.signingGift) sponsorCount(career, 'useItem', now);

  payChallenges(career, now);
  checkMilestones(career, now);
  // A casual game takes a day. A tournament takes its days when it is over.
  if (!g.tournament) advanceDays(career, 1, now);
}

export function onTournamentEntered(career: Career, def: TournamentDef, now: number): void {
  if (def.special) career.season.done[def.id] = -1;
  if (isPrivateMatch(def)) return;
  career.season.stats.tournaments++;
  count(career, 'tournaments', now);
  sponsorCount(career, 'tournaments', now);
  payChallenges(career, now);
}

/** A tournament or calendar event is over for the player. `place` is 1 to 3 at the final table, null before it. */
export function onTournamentDone(career: Career, def: TournamentDef, place: number | null, prize: number, now: number): void {
  const season = career.season;
  if (def.special) season.done[def.id] = place ?? 0;
  const legend = def.special?.kind === 'legend' ? LEGENDS.find((l) => def.special!.fieldIds![0] === l.id) : undefined;
  if (legend && place === 1) {
    career.legendWins[legend.id] = (career.legendWins[legend.id] ?? 0) + 1;
    if (career.legendWins[legend.id] === 1) tell(career, `You have defeated ${legend.name}. Few players ever have.`, now);
  }
  if (def.special?.kind === 'club' && career.club) career.club.hosted++;
  if (place === 1 && titleWon(career, def)) tell(career, `You defended your ${def.name} title. You have now defended it ${career.held[def.id].defences === 1 ? 'once' : `${career.held[def.id].defences} times`}.`, now);
  if (!isPrivateMatch(def)) {
    season.stats.prize += prize;
    if (place) {
      season.stats.finals++;
      sponsorCount(career, 'final', now);
    }
    if (place === 1) {
      season.stats.titles++;
      sponsorCount(career, 'title', now);
      if (BASIC_TILES.includes(using(career, 'tiles').id)) career.stats.basicTitles++;
      if (def.special?.kind === 'invitational') career.stats.invitationalsWon++;
    }
  }
  checkMilestones(career, now);
  advanceDays(career, def.stageRounds.length, now);
}
