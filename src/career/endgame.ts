/**
 * The rules of the endgame: the player's club, matches with the legends, title defences and the Hall of Fame.
 * The numbers are in endgameData.ts. depth.ts and tournament.ts report days, seasons and tournament results here.
 */
import { skillRank } from '../engine/personalities';
import { COLLECTOR_ITEMS } from './catalogue';
import { RANKS, TOURNAMENTS, VENUES, type TournamentDef, type Venue } from './config';
import { formatMoney, pay, rankOf, spend, type Access, type Career } from './career';
import { ROSTER, rosterPlayer, type RosterPlayer } from './roster';
import { boughtCount, using } from './shop';
import { SEASON, DESTINATIONS } from './world';
import { CLUB, HALL, HALL_NUMBERS, LEGENDS, type ClubStaff, type ClubTier, type HallDef, type LegendDef } from './endgameData';

// ------------------------------------------------------------------ the club

export interface Club {
  name: string;
  /** 0 for the first premises. */
  tier: number;
  tables: number;
  /** How many renovations are done. */
  renovation: number;
  /** Ids of the staff hired. */
  staff: string[];
  /** Roster ids of the house members. */
  members: string[];
  /** Takings waiting to be collected. */
  till: number;
  /** Tournaments hosted. */
  hosted: number;
}

export const CLUB_ID = 'club';

export const tierOfClub = (club: Club): ClubTier => CLUB.tiers[club.tier];

export function clubAccess(career: Career): Access {
  if (career.club) return { open: false, reason: 'You own a club.' };
  if (rankOf(career.reputation).level < CLUB.rank) return { open: false, reason: `Premises are sold to players of the rank ${RANKS[CLUB.rank - 1].name} and above.` };
  if (career.wallet < CLUB.tiers[0].price) return { open: false, reason: `The first premises cost ${formatMoney(CLUB.tiers[0].price)}.` };
  return { open: true };
}

const afford = (career: Career, price: number): Access => (career.wallet >= price ? { open: true } : { open: false, reason: `You need ${formatMoney(price - career.wallet)} more.` });

export function buyClub(career: Career, name: string, now: number): boolean {
  if (!clubAccess(career).open) return false;
  const tier = CLUB.tiers[0];
  spend(career, tier.price, `Club: ${tier.name}`, now);
  career.club = { name: name.trim().slice(0, 24) || `${career.name}'s Club`, tier: 0, tables: CLUB.startTables, renovation: 0, staff: [], members: [], till: 0, hosted: 0 };
  return true;
}

export function renameClub(career: Career, name: string): void {
  if (career.club && name.trim()) career.club.name = name.trim().slice(0, 24);
}

/** What can be bought for the club next, and whether the career can pay for it. */
export interface ClubOffer {
  name: string;
  price: number;
  access: Access;
}

export function moveOffer(career: Career): ClubOffer | null {
  const next = career.club && CLUB.tiers[career.club.tier + 1];
  return next ? { name: next.name, price: next.price, access: afford(career, next.price) } : null;
}

export function tableOffer(career: Career): ClubOffer | null {
  const club = career.club;
  if (!club) return null;
  const tier = tierOfClub(club);
  if (club.tables >= tier.maxTables) return null;
  return { name: 'One more table', price: tier.tablePrice, access: afford(career, tier.tablePrice) };
}

export function renovationOffer(career: Career): ClubOffer | null {
  const next = career.club && CLUB.renovations[career.club.renovation];
  return next ? { name: next.name, price: next.price, access: afford(career, next.price) } : null;
}

/** Moves the club to the next premises. Tables, staff and members come along. */
export function moveClub(career: Career, now: number): boolean {
  const offer = moveOffer(career);
  if (!career.club || !offer?.access.open) return false;
  spend(career, offer.price, `Club: move to a ${offer.name.toLowerCase()}`, now);
  career.club.tier++;
  return true;
}

export function buyTable(career: Career, now: number): boolean {
  const offer = tableOffer(career);
  if (!career.club || !offer?.access.open) return false;
  spend(career, offer.price, 'Club: a table', now);
  career.club.tables++;
  return true;
}

export function renovate(career: Career, now: number): boolean {
  const offer = renovationOffer(career);
  if (!career.club || !offer?.access.open) return false;
  spend(career, offer.price, `Club: ${offer.name.toLowerCase()}`, now);
  career.club.renovation++;
  return true;
}

export function staffAccess(career: Career, staff: ClubStaff): Access {
  if (!career.club) return { open: false, reason: 'You have no club.' };
  if (career.club.staff.includes(staff.id)) return { open: false, reason: 'Hired.' };
  return afford(career, staff.hire);
}

export function hire(career: Career, staff: ClubStaff, now: number): boolean {
  if (!career.club || !staffAccess(career, staff).open) return false;
  spend(career, staff.hire, `Club: hired a ${staff.name.toLowerCase()}`, now);
  career.club.staff.push(staff.id);
  return true;
}

export const memberFee = (p: RosterPlayer): number => CLUB.memberFee[p.skill] ?? 0;

/** Notable players who would join: Experts and Masters the player has finished ahead of at least once. The strongest first. */
export function memberCandidates(career: Career): RosterPlayer[] {
  const club = career.club;
  if (!club) return [];
  return ROSTER.filter((p) => memberFee(p) > 0 && !club.members.includes(p.id) && (career.people[p.id]?.ahead ?? 0) > 0).sort((a, b) => skillRank(b.skill) - skillRank(a.skill) || a.name.localeCompare(b.name));
}

export function memberAccess(career: Career, p: RosterPlayer): Access {
  const club = career.club;
  if (!club) return { open: false, reason: 'You have no club.' };
  if (club.members.includes(p.id)) return { open: false, reason: 'A member.' };
  if (memberFee(p) === 0) return { open: false, reason: 'Only Experts and Masters are asked.' };
  if ((career.people[p.id]?.ahead ?? 0) === 0) return { open: false, reason: 'They join only a player who has finished ahead of them.' };
  if (club.members.length >= club.tables) return { open: false, reason: 'One member for each table. Buy another table first.' };
  return afford(career, memberFee(p));
}

export function inviteMember(career: Career, p: RosterPlayer, now: number): boolean {
  if (!career.club || !memberAccess(career, p).open) return false;
  spend(career, memberFee(p), `Club: ${p.name} joined as a house member`, now);
  career.club.members.push(p.id);
  return true;
}

export function prestige(club: Club): number {
  const members = club.members.reduce((sum, id) => sum + (CLUB.memberPrestige[rosterPlayer(id)?.skill ?? 'novice'] ?? 0), 0);
  return (
    tierOfClub(club).prestige +
    CLUB.renovations.slice(0, club.renovation).reduce((sum, r) => sum + r.prestige, 0) +
    Math.floor(club.tables / CLUB.tablesPerPrestige) +
    CLUB.staff.filter((s) => club.staff.includes(s.id)).reduce((sum, s) => sum + s.prestige, 0) +
    Math.min(CLUB.memberPrestigeCap, members) +
    Math.min(CLUB.hostedPrestigeCap, club.hosted * CLUB.hostedPrestige)
  );
}

/** One to five. */
export const stars = (club: Club): number => CLUB.stars.filter((needed) => prestige(club) >= needed).length;

/** What the club takes in a day, what the staff cost, and what is left. */
export function dailyIncome(club: Club): { tables: number; wages: number; net: number } {
  const staff = CLUB.staff.filter((s) => club.staff.includes(s.id));
  const tables = Math.round(club.tables * CLUB.tableIncome * tierOfClub(club).income * (1 + staff.reduce((sum, s) => sum + s.income, 0)));
  const wages = staff.reduce((sum, s) => sum + s.wage, 0);
  return { tables, wages, net: tables - wages };
}

/** The takings of the days that have passed go into the till. */
export function clubDays(career: Career, days: number): void {
  if (career.club && days > 0) career.club.till += dailyIncome(career.club).net * days;
}

/** Moves the till into the wallet. */
export function collect(career: Career, now: number): number {
  const club = career.club;
  if (!club || club.till <= 0) return 0;
  const amount = club.till;
  club.till = 0;
  pay(career, amount, `${club.name}: takings`, now);
  career.stats.clubIncome += amount;
  return amount;
}

/** Two house members to play with, drawn by lot. A club with fewer than two members asks the regulars of the Grandmaster Lounge. */
export function drawMembers(career: Career, rng: () => number): [string, string] {
  const members = (career.club?.members ?? []).map((id) => rosterPlayer(id)).filter((p): p is RosterPlayer => !!p);
  const fallback = VENUES[VENUES.length - 1].opponents;
  if (members.length < 2) {
    // The one member there is, and a regular who is not that member.
    const one = members[0]?.name;
    return one ? [one, fallback.find((name) => name !== one)!] : [fallback[0], fallback[1]];
  }
  const first = Math.floor(rng() * members.length);
  const second = (first + 1 + Math.floor(rng() * (members.length - 1))) % members.length;
  return [members[first].name, members[second].name];
}

/** A private game at the club, on the player's own table. */
export function clubVenue(career: Career, guests: [string, string]): Venue | undefined {
  const club = career.club;
  if (!club) return undefined;
  const tier = tierOfClub(club);
  return {
    id: CLUB_ID,
    name: club.name,
    blurb: 'A private game at your own club.',
    difficulty: 'Legendary',
    stake: tier.stake,
    rank: 1,
    reputation: tier.reputation,
    opponents: guests,
    felt: using(career, 'table').felt ?? VENUES[VENUES.length - 1].felt,
  };
}

const CLUB_OPEN = 'club:';

/** The sizes a club tournament can have. */
export const CLUB_OPEN_SIZES = [9, 27];

export const clubOpenId = (career: Career, players: number): string => `${CLUB_OPEN}${players}:${career.club?.tier ?? 0}:${encodeURIComponent(career.club?.name ?? 'Club')}`;

/** A tournament at the player's club. Everything about it is in its id: size, premises and the club's name. */
function clubOpenDef(id: string): TournamentDef | undefined {
  const [, size, tierText, name] = id.split(':');
  const players = Number(size);
  const tier = CLUB.tiers[Number(tierText)];
  if (!tier || !CLUB_OPEN_SIZES.includes(players)) return undefined;
  const big = players > 9;
  const firstPrize = tier.firstPrize * (big ? 3 : 1);
  return {
    id,
    name: `${decodeURIComponent(name ?? 'Club')} ${big ? 'Championship' : 'Open'}`,
    blurb: 'Your own tournament. The club pays to host it, and you take a seat like everyone else.',
    players,
    entryFee: Math.round(firstPrize * CLUB.hostingShare),
    firstPrize,
    stageRounds: big ? [1, 2, 2] : [1, 2],
    field: ['expert', 'master'],
    sharpen: 0,
    reputation: tier.tournamentReputation * (big ? 2 : 1),
    rankingPoints: tier.tournamentReputation * (big ? 2 : 1),
    major: false,
    special: { kind: 'club', days: [1, SEASON.days], tier: 9 },
  };
}

/** Whether the club is big enough for a tournament of this size. */
export function hostAccess(career: Career, players: number): Access {
  const club = career.club;
  if (!club) return { open: false, reason: 'You have no club.' };
  if (club.tables < players / 3) return { open: false, reason: `A tournament of ${players} needs ${players / 3} tables. The club has ${club.tables}.` };
  return { open: true };
}

// ------------------------------------------------------------------ legends

const LEGEND_MATCH = 'legend:';

export const legendMatchId = (legend: LegendDef): string => `${LEGEND_MATCH}${legend.id}`;

/** The Master who sits at the table with a legend: their student. */
export function studentOf(legend: LegendDef): RosterPlayer {
  const masters = ROSTER.filter((p) => p.skill === 'master');
  return masters.find((p) => p.home === legend.home) ?? masters[LEGENDS.indexOf(legend) % masters.length];
}

function legendMatchDef(id: string): TournamentDef | undefined {
  const legend = LEGENDS.find((l) => legendMatchId(l) === id);
  if (!legend) return undefined;
  return {
    id,
    name: `A match with ${legend.name}`,
    blurb: legend.story,
    players: 3,
    entryFee: legend.fee,
    firstPrize: legend.fee * 2,
    stageRounds: [3],
    field: ['master', 'master'],
    sharpen: 0,
    reputation: legend.reputation,
    rankingPoints: 0,
    major: false,
    special: { kind: 'legend', days: [1, SEASON.days], fieldIds: [legend.id, studentOf(legend).id], tier: 9 },
  };
}

export const legendBeaten = (career: Career, legend: LegendDef): boolean => (career.legendWins[legend.id] ?? 0) > 0;

const LEGEND_ASKS: Record<string, (c: Career) => boolean> = {
  lg1: (c) => !!c.trophies['national-open'],
  lg2: (c) => c.rankBest <= 10,
  lg3: (c) => !!c.trophies['world-championship'],
  lg4: (c) => c.rankBest <= 1,
  lg5: (c) => LEGENDS.filter((l) => l.id !== 'lg5').every((l) => legendBeaten(c, l)),
};

/** Whether a legend accepts a match with this career. */
export function legendAccess(career: Career, legend: LegendDef): Access {
  return LEGEND_ASKS[legend.id]?.(career) ? { open: true } : { open: false, reason: `First: ${legend.asks}` };
}

/** A club tournament or a legend's match by its id. */
export function endgameEventById(id: string): TournamentDef | undefined {
  if (id.startsWith(CLUB_OPEN)) return clubOpenDef(id);
  if (id.startsWith(LEGEND_MATCH)) return legendMatchDef(id);
  return undefined;
}

/** Whether the career may enter an endgame event at all, apart from money and the calendar. */
export function endgameInvited(career: Career, def: TournamentDef): Access {
  if (def.special?.kind === 'club') return hostAccess(career, def.players);
  const legend = LEGENDS.find((l) => legendMatchId(l) === def.id);
  return legend ? legendAccess(career, legend) : { open: true };
}

/** A match that is between the player and one opponent: it is not counted as a tournament and gives no trophy. */
export const isPrivateMatch = (def: TournamentDef): boolean => def.special?.kind === 'rival' || def.special?.kind === 'legend';

// ------------------------------------------------------------------ title defences

export interface Held {
  /** The season the title was first won in this run. */
  since: number;
  /** The season it was last won in. */
  last: number;
  defences: number;
}

/** Titles can be held for ladder tournaments, city events and invitationals. */
const hasTitle = (def: TournamentDef): boolean => !def.special || def.special.kind === 'city' || def.special.kind === 'invitational';

/** True when the player won this event last season and has not yet won it this season. */
export const defending = (career: Career, def: TournamentDef): boolean => {
  const held = career.held[def.id];
  return !!held && held.last < career.season.number;
};

/** The entry fee the player pays. The defending champion is asked in for free. */
export const feeFor = (career: Career, def: TournamentDef): number => (defending(career, def) ? 0 : def.entryFee);

/** Call when the player has won an event, before the season moves on. Returns true when it was a defence. */
export function titleWon(career: Career, def: TournamentDef): boolean {
  if (!hasTitle(def)) return false;
  const season = career.season.number;
  const held = career.held[def.id];
  if (!held) {
    career.held[def.id] = { since: season, last: season, defences: 0 };
    return false;
  }
  if (held.last >= season) return false;
  held.last = season;
  held.defences++;
  career.stats.titleDefences++;
  return true;
}

/** Call when a season has ended, with the number of that season. Titles not won in it are lost. Returns the names of the lost titles. */
export function loseTitles(career: Career, endedSeason: number, nameOf: (id: string) => string): string[] {
  const lost: string[] = [];
  for (const [id, held] of Object.entries(career.held)) {
    if (held.last >= endedSeason) continue;
    delete career.held[id];
    lost.push(nameOf(id));
  }
  return lost;
}

// ------------------------------------------------------------------ Hall of Fame

const HALL_CHECK: Record<string, (c: Career) => boolean> = {
  'legend-rank': (c) => rankOf(c.reputation).level >= RANKS.length,
  majors: (c) => TOURNAMENTS.filter((t) => t.major).every((t) => !!c.trophies[t.id]),
  'number-one': (c) => c.stats.seasonsAtOne >= 1,
  defender: (c) => c.stats.titleDefences >= HALL_NUMBERS.defences,
  legends: (c) => LEGENDS.every((l) => legendBeaten(c, l)),
  'prize-money': (c) => c.stats.prizeMoney >= HALL_NUMBERS.prizeMoney,
  club: (c) => !!c.club && stars(c.club) >= 5,
  host: (c) => (c.club?.hosted ?? 0) >= 1,
  globetrotter: (c) => DESTINATIONS.every((d) => (c.cityWins[d.code] ?? 0) > 0),
  collector: (c) => boughtCount(c) >= COLLECTOR_ITEMS,
};

export const hallProgress = (career: Career): { def: HallDef; done: boolean }[] => HALL.map((def) => ({ def, done: HALL_CHECK[def.id]?.(career) === true }));

export const inHall = (career: Career): boolean => hallProgress(career).every((h) => h.done);
