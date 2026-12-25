import { describe, expect, it } from 'vitest';
import { withoutChallenges } from './helpers';
import { newMatch, type HandResult } from '../src/engine/game';
import { seededRng } from '../src/engine/tiles';
import { skillRank } from '../src/engine/personalities';
import { CAREER, RANKS, VENUES, type Venue } from '../src/career/config';
import { itemById, owns, using } from '../src/career/shop';
import { awardAchievements, newCareer, recordHand, settleGame, startGame, upgradeCareer, venueAccess, venueById, type Career } from '../src/career/career';
import { ROSTER, rosterByName, rosterPlayer } from '../src/career/roster';
import { enterTournament, finishTable, pickField, startTable, tournamentAccess, tournamentById, type TableSim } from '../src/career/tournament';
import { CHALLENGES, DAILY_CHALLENGES, DESTINATIONS, MILESTONES, RIVALS, RIVAL_MATCH, SEASON, SPECIAL_EVENTS, SPONSORS, WEEKLY_CHALLENGES, destinationByCode } from '../src/career/world';
import { advanceDays, challengesNow, cityVenue, cityVenueId, dayKey, destinationAccess, drawLocals, eventAccess, eventStatus, goalText, localsOf, nextEventDay, refreshChallenges, rest, rivalsOf, seasonEvents, signSponsor, sponsorAccess, takeNews, weekKey } from '../src/career/depth';

/** Monday 4 January 2027, at noon. */
const MONDAY = new Date(2027, 0, 4, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;

const fresh = (now = MONDAY): Career => newCareer('Glenn', 13, 'jade', 'wood-green', now);
const quiet = (now = MONDAY): Career => withoutChallenges(fresh(now));
const event = (id: string) => tournamentById(id)!;
const dest = (code: string) => destinationByCode(code)!;
const bySkill: TableSim = async (players) => players.map((p, i) => skillRank(p.skill) * 100 - i);
const rankUp = (c: Career, level: number) => (c.reputation = RANKS[level - 1].reputation);

/** Plays one casual game to the given scores and settles it. */
function game(c: Career, venue: Venue, scores: number[], now = MONDAY, hands: HandResult[] = []) {
  const match = newMatch(CAREER.rounds);
  startGame(c, venue, match);
  for (const h of hands) recordHand(c, h, match, now);
  match.scores = scores;
  match.finished = true;
  return settleGame(c, now)!;
}

async function table(c: Career, scores: number[], now = MONDAY) {
  const match = newMatch(1);
  startTable(c, match);
  match.scores = scores;
  match.finished = true;
  return (await finishTable(c, bySkill, seededRng(3), now))!;
}

async function winEvent(c: Career, id: string, now = MONDAY) {
  enterTournament(c, event(id), seededRng(5), now);
  let stage = await table(c, [600, -250, -350], now);
  while (stage.advanced) stage = await table(c, [600, -250, -350], now);
  return stage.outcome!;
}

describe('the world data', () => {
  it('has the ten destinations of the career document, each with local players', () => {
    expect(DESTINATIONS.map((d) => d.city)).toEqual(expect.arrayContaining(['Singapore', 'Kuala Lumpur', 'Hong Kong', 'Taipei', 'Tokyo', 'Macau', 'Bangkok', 'Seoul', 'Shanghai', 'Las Vegas']));
    expect(DESTINATIONS).toHaveLength(10);
    for (const d of DESTINATIONS) {
      expect(localsOf(d).length, d.city).toBeGreaterThanOrEqual(3);
      expect(localsOf(d).every((p) => p.home === d.city), d.city).toBe(true);
    }
  });

  it('opens the destinations in order, with higher stakes further from home', () => {
    for (let i = 1; i < DESTINATIONS.length; i++) {
      expect(DESTINATIONS[i].rank).toBeGreaterThanOrEqual(DESTINATIONS[i - 1].rank);
      expect(DESTINATIONS[i].stake).toBeGreaterThanOrEqual(DESTINATIONS[i - 1].stake);
    }
    expect(DESTINATIONS[0].rank).toBe(1);
  });

  it('gives every destination one city event, and keeps every event inside the season', () => {
    for (const d of DESTINATIONS) expect(SPECIAL_EVENTS.filter((e) => e.special!.home === d.code), d.city).toHaveLength(1);
    for (const e of SPECIAL_EVENTS) {
      const [from, to] = e.special!.days;
      expect(from, e.id).toBeGreaterThanOrEqual(1);
      expect(to, e.id).toBeLessThanOrEqual(SEASON.days);
      expect(to, e.id).toBeGreaterThanOrEqual(from);
      expect(e.players % 3, e.id).toBe(0);
    }
    expect(new Set(SPECIAL_EVENTS.map((e) => e.id)).size).toBe(SPECIAL_EVENTS.length);
  });

  it('has a rank multiplier for every rank', () => {
    expect(SEASON.rankMultiplier).toHaveLength(RANKS.length);
  });

  it('names real shop items for every sponsor gift', () => {
    for (const s of SPONSORS) {
      if (s.signingGift) expect(itemById(s.signingGift), s.id).toBeTruthy();
      if (s.gift) expect(itemById(s.gift), s.id).toBeTruthy();
      if (s.goal === 'useItem') expect(s.signingGift, s.id).toBeTruthy();
      expect(goalText(s).length, s.id).toBeGreaterThan(10);
    }
  });

  it('has no two challenges or milestones with the same id', () => {
    const ids = [...DAILY_CHALLENGES, ...WEEKLY_CHALLENGES, ...MILESTONES].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(DAILY_CHALLENGES.length).toBeGreaterThanOrEqual(CHALLENGES.daily);
    expect(WEEKLY_CHALLENGES.length).toBeGreaterThanOrEqual(CHALLENGES.weekly);
  });
});

describe('destinations', () => {
  it('opens only the home city for a new career', () => {
    const c = fresh();
    expect(DESTINATIONS.filter((d) => destinationAccess(c, d).open).map((d) => d.code)).toEqual(['sg']);
    const locked = destinationAccess(c, dest('kl'));
    expect(!locked.open && locked.reason).toContain('Amateur');
  });

  it('opens more destinations as the rank goes up', () => {
    const c = fresh();
    rankUp(c, 4);
    expect(DESTINATIONS.filter((d) => destinationAccess(c, d).open).map((d) => d.code)).toEqual(['sg', 'kl', 'bk', 'tp', 'hk', 'se']);
  });

  it('draws two different local players for a game', () => {
    const rng = seededRng(9);
    for (let n = 0; n < 40; n++) {
      const [a, b] = drawLocals(dest('hk'), rng);
      expect(a).not.toBe(b);
      expect(rosterByName(a).home).toBe('Hong Kong');
      expect(rosterByName(b).home).toBe('Hong Kong');
    }
  });

  it('plays a city game at the city stake and keeps the same two players when the game is left', () => {
    const c = quiet();
    rankUp(c, 2);
    const venue = cityVenue(dest('kl'), ['Datin Rose', 'Mei Yee']);
    expect(venueAccess(c, venue).open).toBe(true);
    startGame(c, venue, newMatch(CAREER.rounds));
    expect(venueById(cityVenueId('kl'), c)!.opponents).toEqual(['Datin Rose', 'Mei Yee']);
    c.active!.match.scores = [100, -40, -60];
    c.active!.match.finished = true;
    const result = settleGame(c, MONDAY)!;
    expect(result.money).toBe(100 * CAREER.pointValue * 3);
    expect(c.cityWins).toEqual({ kl: 1 });
    expect(c.stats.venues[cityVenueId('kl')]).toMatchObject({ games: 1, wins: 1 });
  });

  it('earns the Globetrotter for a win in every destination', () => {
    const c = quiet();
    for (const d of DESTINATIONS.slice(1)) c.cityWins[d.code] = 1;
    expect(awardAchievements(c, MONDAY).map((a) => a.id)).not.toContain('globetrotter');
    c.cityWins.sg = 1;
    expect(awardAchievements(c, MONDAY).map((a) => a.id)).toContain('globetrotter');
  });
});

describe('the season calendar', () => {
  it('starts at day 1 of season 1', () => {
    const c = fresh();
    expect(c.season).toMatchObject({ number: 1, day: 1, done: {}, rival: null });
  });

  it('moves on one day for a casual game and one day for each stage of a tournament', async () => {
    const c = quiet();
    game(c, VENUES[0], [50, -20, -30]);
    expect(c.season.day).toBe(2);
    await winEvent(c, 'rookie-cup');
    expect(c.season.day).toBe(2 + event('rookie-cup').stageRounds.length);
    expect(c.season.stats).toMatchObject({ games: 3, gamesWon: 3, tournaments: 1, titles: 1, prize: 500 });
  });

  it('shows an event as coming, open and then missed', () => {
    const c = fresh();
    const cup = event('city-sg');
    const [from, to] = cup.special!.days;
    expect(eventStatus(c, cup)).toBe('coming');
    expect(eventAccess(c, cup)).toMatchObject({ open: false, reason: `It starts on day ${from}.` });
    c.season.day = from;
    expect(eventStatus(c, cup)).toBe('open');
    expect(tournamentAccess(c, cup).open).toBe(true);
    c.season.day = to + 1;
    expect(eventStatus(c, cup)).toBe('missed');
    expect(eventAccess(c, cup).open).toBe(false);
  });

  it('keeps a city event closed until the destination is open', () => {
    const c = fresh();
    const open = event('city-kl');
    c.season.day = open.special!.days[0];
    expect(eventStatus(c, open)).toBe('closed');
    rankUp(c, 2);
    expect(eventStatus(c, open)).toBe('open');
  });

  it('fills a city event with the players who live there first', () => {
    const field = pickField(event('city-hk'), seededRng(2));
    const locals = localsOf(dest('hk'));
    expect(field).toHaveLength(8);
    expect(field.filter((id) => id.startsWith('hk')).length).toBe(Math.min(8, locals.length));
  });

  it('lets the player win a city event once a season, for a trophy and a title', async () => {
    const c = quiet();
    c.season.day = event('city-sg').special!.days[0];
    const out = await winEvent(c, 'city-sg');
    expect(out).toMatchObject({ place: 1, prize: 900, opened: null });
    expect(c.trophies['city-sg']).toMatchObject({ wins: 1 });
    expect(owns(c, itemById('title-city-sg')!)).toBe(true);
    expect(c.season.done['city-sg']).toBe(1);
    expect(eventStatus(c, event('city-sg'))).toBe('played');
    expect(eventAccess(c, event('city-sg')).open).toBe(false);
  });

  it('asks only players with the reputation to an invitational, and charges no fee', async () => {
    const c = quiet();
    const inv = event('lantern-invitational');
    c.season.day = inv.special!.days[0];
    expect(eventStatus(c, inv)).toBe('closed');
    expect(!eventAccess(c, inv).open && (eventAccess(c, inv) as { reason: string }).reason).toContain('300 reputation');
    c.reputation = 300;
    expect(eventAccess(c, inv).open).toBe(true);
    const before = c.wallet;
    enterTournament(c, inv, seededRng(4), MONDAY);
    expect(c.wallet).toBe(before);
    expect(c.season.done[inv.id]).toBe(-1);
  });

  it('counts a won invitational and gives its exclusive item', async () => {
    const c = quiet();
    c.reputation = 300;
    c.season.day = event('lantern-invitational').special!.days[0];
    await winEvent(c, 'lantern-invitational');
    expect(c.stats.invitationalsWon).toBe(1);
    expect(owns(c, itemById('title-festival')!)).toBe(true);
    expect(c.milestones.invited).toBeTruthy();
  });

  it('rests until the next event the career is asked to', () => {
    const c = fresh();
    expect(nextEventDay(c)).toBe(event('city-sg').special!.days[0]);
    rest(c, MONDAY);
    expect(c.season.day).toBe(event('city-sg').special!.days[0]);
    expect(c.season.number).toBe(1);
  });

  it('does not rest while a game or a tournament is unfinished', () => {
    const c = fresh();
    startGame(c, VENUES[0], newMatch(1));
    rest(c, MONDAY);
    expect(c.season.day).toBe(1);
  });

  it('ends the season when there is nothing left to wait for, and starts the next one', () => {
    const c = fresh();
    c.season.day = SEASON.days - 2;
    expect(nextEventDay(c)).toBeNull();
    rest(c, MONDAY);
    expect(c.season).toMatchObject({ number: 2, day: 1, done: {} });
    expect(c.seasonsDone).toBe(1);
    expect(c.review).toMatchObject({ season: 1 });
  });

  it('brings a missed event back next season', () => {
    const c = fresh();
    c.season.day = SEASON.days;
    expect(eventStatus(c, event('city-sg'))).toBe('missed');
    advanceDays(c, 1, MONDAY);
    expect(eventStatus(c, event('city-sg'))).toBe('coming');
  });

  it('pays the season awards at the rank multiplier', () => {
    const c = quiet();
    rankUp(c, 3);
    const multiplier = SEASON.rankMultiplier[2];
    c.season.stats = { games: 30, gamesWon: 12, tournaments: 2, titles: 1, finals: 1, prize: 500, tableMoney: 800 };
    c.season.day = SEASON.days;
    const before = c.wallet;
    const reputation = c.reputation;
    advanceDays(c, 1, MONDAY);
    const awards = c.review!.awards.map((a) => a.def.id);
    expect(awards).toEqual(['title-winner', 'iron-player', 'in-profit']);
    expect(c.wallet - before).toBe((1000 + 500 + 300) * multiplier);
    expect(c.reputation - reputation).toBe(80 + 40 + 20);
    expect(c.ledger[0].label).toContain('Season 1 award');
  });

  it('gives no award for an empty season', () => {
    const c = fresh();
    c.season.day = SEASON.days;
    advanceDays(c, 1, MONDAY);
    expect(c.review!.awards).toEqual([]);
  });
});

describe('rivals', () => {
  const [a, b] = VENUES[0].opponents.map((n) => rosterByName(n));

  it('makes a rival of a player met often in close games, and tells the player', () => {
    const c = quiet();
    expect(rivalsOf(c)).toEqual([]);
    game(c, VENUES[0], [40, 10, -50]);
    game(c, VENUES[0], [-30, 60, -30]);
    expect(rivalsOf(c)).toEqual([]);
    takeNews(c);
    game(c, VENUES[0], [20, -10, -10]);
    const rivals = rivalsOf(c).map((r) => r.player.id);
    expect(rivals).toContain(a.id);
    expect(takeNews(c).some((n) => n.text.includes(`${a.name} of Singapore is now your rival`))).toBe(true);
    expect(c.news).toEqual([]);
  });

  it('keeps the record against each opponent', () => {
    const c = quiet();
    game(c, VENUES[0], [400, -100, -300]);
    game(c, VENUES[0], [-200, 300, -100]);
    game(c, VENUES[0], [50, 0, -50]);
    const r = c.people[a.id];
    expect(r).toMatchObject({ games: 3, ahead: 2, streak: 1, bestMargin: 500, worstMargin: -500, close: 1 });
    expect(r.money).toBe((400 - 200 + 50) * CAREER.pointValue);
    expect(c.people[b.id]).toMatchObject({ games: 3, ahead: 2, streak: 1 });
  });

  it('has at most three rivals, the fiercest first', () => {
    const c = quiet();
    ROSTER.slice(0, 5).forEach((p, i) => (c.people[p.id] = { games: 4 + i, ahead: 0, earnings: 0, titles: 0, tournaments: 0, close: i, rival: 1 }));
    const rivals = rivalsOf(c);
    expect(rivals).toHaveLength(RIVALS.most);
    expect(rivals.map((r) => r.player.id)).toEqual([ROSTER[4].id, ROSTER[3].id, ROSTER[2].id]);
  });

  it('counts finishing ahead of a rival', () => {
    const c = quiet();
    for (let n = 0; n < 3; n++) game(c, VENUES[0], [10, 0, -10]);
    const before = c.stats.rivalsBeaten;
    game(c, VENUES[0], [300, -100, -200]);
    expect(c.stats.rivalsBeaten).toBeGreaterThan(before);
  });

  it('brings a match with the top rival into the next season', async () => {
    const c = quiet();
    for (let n = 0; n < 4; n++) game(c, VENUES[0], [10, 0, -10]);
    const top = rivalsOf(c)[0].player;
    c.season.day = SEASON.days;
    advanceDays(c, 1, MONDAY);
    const match = seasonEvents(c).find((e) => e.special!.kind === 'rival')!;
    expect(match.name).toBe(`${top.name}'s challenge`);
    expect(match.players).toBe(3);
    expect(match.special!.fieldIds![0]).toBe(top.id);
    expect(rosterPlayer(match.special!.fieldIds![1])!.home).toBe(top.home);
    expect(match.entryFee).toBe(RIVAL_MATCH.fee);
    expect(tournamentById(match.id)).toEqual(match);

    c.season.day = RIVAL_MATCH.days[0];
    const wallet = c.wallet;
    const won = c.stats.tournamentsWon;
    const out = await winEvent(c, match.id);
    expect(out).toMatchObject({ place: 1, prize: RIVAL_MATCH.fee * 2 });
    expect(c.wallet).toBeGreaterThanOrEqual(wallet + RIVAL_MATCH.fee);
    expect(c.stats.tournamentsWon).toBe(won);
    expect(c.trophies[match.id]).toBeUndefined();
    expect(eventStatus(c, match)).toBe('played');
  });
});

describe('sponsors', () => {
  const bamboo = SPONSORS.find((s) => s.id === 'golden-bamboo')!;
  const tables = SPONSORS.find((s) => s.id === 'jade-mountain')!;

  it('make no offer below their rank', () => {
    const c = fresh();
    expect(SPONSORS.filter((s) => sponsorAccess(c, s).open)).toEqual([]);
    expect(signSponsor(c, bamboo, MONDAY)).toBe(false);
  });

  it('pay the fee at signing and hand over the signing gift', () => {
    const c = quiet();
    rankUp(c, bamboo.rank);
    const wallet = c.wallet;
    expect(signSponsor(c, bamboo, MONDAY)).toBe(true);
    expect(c.wallet).toBe(wallet + bamboo.fee);
    expect(owns(c, itemById('sponsor-bamboo')!)).toBe(true);
    expect(using(c, 'tiles').id).toBe('sponsor-bamboo');
    expect(c.sponsor).toMatchObject({ id: bamboo.id, count: 0, done: false });
  });

  it('sign one contract a season', () => {
    const c = quiet();
    rankUp(c, tables.rank);
    signSponsor(c, bamboo, MONDAY);
    expect(sponsorAccess(c, tables).open).toBe(false);
    expect(signSponsor(c, tables, MONDAY)).toBe(false);
  });

  it('pay the bonus when games are played with their tiles, and not with other tiles', () => {
    const c = quiet();
    rankUp(c, bamboo.rank);
    signSponsor(c, bamboo, MONDAY);
    c.tiles = 'jade';
    game(c, VENUES[0], [0, 0, 0]);
    expect(c.sponsor!.count).toBe(0);
    c.tiles = 'sponsor-bamboo';
    for (let n = 0; n < bamboo.count - 1; n++) game(c, VENUES[0], [0, 0, 0]);
    expect(c.sponsor).toMatchObject({ count: bamboo.count - 1, done: false });
    const wallet = c.wallet;
    game(c, VENUES[0], [0, 0, 0]);
    expect(c.sponsor).toMatchObject({ done: true });
    expect(c.wallet).toBe(wallet + bamboo.bonus);
    game(c, VENUES[0], [0, 0, 0]);
    expect(c.wallet).toBe(wallet + bamboo.bonus);
  });

  it('count tournaments entered, and give the gift with the bonus', async () => {
    const c = quiet();
    rankUp(c, tables.rank);
    c.wallet = 100_000;
    signSponsor(c, tables, MONDAY);
    for (let n = 0; n < tables.count; n++) await winEvent(c, 'rookie-cup');
    expect(c.sponsor).toMatchObject({ done: true });
    expect(owns(c, itemById('sponsor-table')!)).toBe(true);
    expect(c.ledger.some((e) => e.label === `${tables.name}: bonus`)).toBe(true);
  });

  it('end with the season, and sign again in the next one', () => {
    const c = quiet();
    rankUp(c, bamboo.rank);
    signSponsor(c, bamboo, MONDAY);
    c.season.day = SEASON.days;
    advanceDays(c, 1, MONDAY);
    expect(c.sponsor).toBeNull();
    expect(c.review!.sponsor).toContain('The goal was not met');
    expect(sponsorAccess(c, bamboo).open).toBe(true);
    expect(owns(c, itemById('sponsor-bamboo')!)).toBe(true);
  });

  it('judge a ranking goal at the end of the season', () => {
    const gate = SPONSORS.find((s) => s.goal === 'topRank')!;
    const c = quiet();
    rankUp(c, gate.rank);
    signSponsor(c, gate, MONDAY);
    c.ranking.you = 1_000_000;
    c.season.day = SEASON.days;
    const wallet = c.wallet;
    advanceDays(c, 1, MONDAY);
    expect(c.review!.sponsor).toContain('complete');
    expect(c.wallet).toBeGreaterThanOrEqual(wallet + gate.bonus);
  });
});

describe('challenges', () => {
  /** The first day from `from` on which the given challenge is offered. */
  function dayWith(id: string, weekly: boolean, from = MONDAY): number {
    for (let n = 0; n < 400; n++) {
      const now = from + n * (weekly ? 7 * DAY : DAY);
      const c = fresh(now);
      if (challengesNow(c).some((v) => v.def.id === id && v.weekly === weekly)) return now;
    }
    throw new Error(`${id} is never offered`);
  }

  it('offers three for the day and three for the week, all different', () => {
    const c = fresh();
    const now = challengesNow(c);
    expect(now.filter((v) => !v.weekly)).toHaveLength(CHALLENGES.daily);
    expect(now.filter((v) => v.weekly)).toHaveLength(CHALLENGES.weekly);
    expect(new Set(now.map((v) => v.def.id)).size).toBe(now.length);
    expect(now.every((v) => v.progress === 0 && !v.done)).toBe(true);
  });

  it('offers the same ones all day and all week, and others later', () => {
    const ids = (now: number, weekly: boolean) => challengesNow(fresh(now)).filter((v) => v.weekly === weekly).map((v) => v.def.id).join();
    expect(ids(MONDAY + 3 * 60 * 60 * 1000, false)).toBe(ids(MONDAY, false));
    expect(ids(MONDAY + 3 * DAY, true)).toBe(ids(MONDAY, true));
    const days = new Set(Array.from({ length: 14 }, (_, n) => ids(MONDAY + n * DAY, false)));
    expect(days.size).toBeGreaterThan(3);
  });

  it('starts the week on Monday', () => {
    expect(weekKey(MONDAY)).toBe(`w${dayKey(MONDAY)}`);
    expect(weekKey(MONDAY + 6 * DAY)).toBe(weekKey(MONDAY));
    expect(weekKey(MONDAY + 7 * DAY)).not.toBe(weekKey(MONDAY));
    expect(weekKey(MONDAY - DAY)).not.toBe(weekKey(MONDAY));
  });

  it('pays a challenge once when it is met, and tells the player', () => {
    const now = dayWith('d-win', false);
    const c = fresh(now);
    const view = challengesNow(c).find((v) => v.def.id === 'd-win')!;
    expect(view.money).toBe(CHALLENGES.dailyMoney);
    game(c, VENUES[0], [-10, 10, 0], now);
    expect(c.ledger.some((e) => e.label.startsWith('Daily challenge: Win a game'))).toBe(false);
    game(c, VENUES[0], [10, 0, -10], now);
    expect(c.ledger.filter((e) => e.label === 'Daily challenge: Win a game')).toHaveLength(1);
    expect(challengesNow(c).find((v) => v.def.id === 'd-win')).toMatchObject({ done: true, progress: 1 });
    expect(c.news.some((n) => n.text.startsWith('Daily challenge done: Win a game'))).toBe(true);
    game(c, VENUES[0], [10, 0, -10], now);
    expect(c.ledger.filter((e) => e.label === 'Daily challenge: Win a game')).toHaveLength(1);
  });

  it('starts the daily counts again the next day and keeps the weekly ones', () => {
    const c = fresh();
    game(c, VENUES[0], [10, 0, -10], MONDAY);
    expect(c.challenges.daily.games).toBe(1);
    refreshChallenges(c, MONDAY + DAY);
    expect(c.challenges.daily).toEqual({});
    expect(c.challenges.weekly.games).toBe(1);
    refreshChallenges(c, MONDAY + 7 * DAY);
    expect(c.challenges.weekly).toEqual({});
  });

  it('counts hands won, self-drawn hands and big hands', () => {
    const c = fresh();
    const hand = (tai: number, discarder: number | null): HandResult => ({ winner: 0, discarder, payments: [30, -15, -15], winningTileId: null, score: { tai, rawTai: tai, items: [], sets: [] } });
    game(c, VENUES[0], [0, 0, 0], MONDAY, [hand(3, 1), hand(6, null)]);
    expect(c.challenges.weekly).toMatchObject({ handsWon: 2, selfDraws: 1, bigHands: 1, games: 1, cleanGames: 1 });
  });

  it('does not count a clean game when the player discarded a winning tile', () => {
    const c = fresh();
    const dealtIn: HandResult = { winner: 1, discarder: 0, payments: [-30, 30, 0], winningTileId: null, score: { tai: 3, rawTai: 3, items: [], sets: [] } };
    game(c, VENUES[0], [-30, 30, 0], MONDAY, [dealtIn]);
    expect(c.challenges.weekly.cleanGames).toBeUndefined();
  });

  it('counts a run of wins and the places won at', () => {
    const c = fresh();
    game(c, VENUES[0], [10, 0, -10]);
    game(c, VENUES[1], [10, 0, -10]);
    game(c, VENUES[0], [-10, 0, 10]);
    game(c, VENUES[0], [10, 0, -10]);
    expect(c.challenges.weekly).toMatchObject({ streak: 2, venuesWon: 2, gamesWon: 3, games: 4 });
  });

  it('pays more at a higher rank', () => {
    const c = fresh();
    rankUp(c, 5);
    const view = challengesNow(c)[0];
    expect(view.money).toBe(CHALLENGES.dailyMoney * SEASON.rankMultiplier[4]);
    expect(view.reputation).toBeGreaterThan(CHALLENGES.dailyReputation);
  });

  it('offers every challenge of both lists at some time', () => {
    for (const d of DAILY_CHALLENGES) expect(dayWith(d.id, false)).toBeGreaterThan(0);
    for (const w of WEEKLY_CHALLENGES) expect(dayWith(w.id, true)).toBeGreaterThan(0);
  });
});

describe('milestones', () => {
  it('pays a milestone once', () => {
    const c = quiet();
    c.stats.tableWinnings = 9_990;
    const wallet = c.wallet;
    game(c, VENUES[0], [100, -50, -50]);
    expect(c.milestones['table-earner']).toBe(MONDAY);
    expect(c.wallet).toBe(wallet + 50 + 2000);
    game(c, VENUES[0], [100, -50, -50]);
    expect(c.wallet).toBe(wallet + 100 + 2000);
  });

  it('counts finished seasons', () => {
    const c = quiet();
    for (let n = 0; n < 3; n++) {
      c.season.day = SEASON.days;
      advanceDays(c, 1, MONDAY);
    }
    expect(c.seasonsDone).toBe(3);
    expect(c.milestones.veteran).toBeTruthy();
  });
});

describe('older saves', () => {
  it('opens a career saved before seasons existed', () => {
    const old = JSON.parse(JSON.stringify(fresh()));
    for (const key of ['season', 'seasonsDone', 'review', 'challenges', 'milestones', 'sponsor', 'news', 'cityWins']) delete old[key];
    for (const key of ['tableWinnings', 'rivalsBeaten', 'basicTitles', 'invitationalsWon']) delete old.stats[key];
    old.people = { sg1: { games: 5, ahead: 2, earnings: 0, titles: 0, tournaments: 0 } };
    const c = upgradeCareer(old);
    expect(c.season).toMatchObject({ number: 1, day: 1 });
    expect(c.stats.tableWinnings).toBe(0);
    expect(rivalsOf(c)).toEqual([]);
    game(c, VENUES[0], [10, 0, -10]);
    expect(c.season.day).toBe(2);
    expect(challengesNow(c)).toHaveLength(CHALLENGES.daily + CHALLENGES.weekly);
  });
});
