import { describe, expect, it } from 'vitest';
import { withoutChallenges } from './helpers';
import { newMatch } from '../src/engine/game';
import { seededRng } from '../src/engine/tiles';
import { skillRank } from '../src/engine/personalities';
import { CAREER, RANKS, TOURNAMENTS } from '../src/career/config';
import { awardAchievements, newCareer, settleGame, startGame, upgradeCareer, venueAccess, venueById, worldRanking, type Career } from '../src/career/career';
import { ROSTER, rosterByName, rosterPlayer } from '../src/career/roster';
import { itemById, owns } from '../src/career/shop';
import { enterTournament, finishTable, startTable, tournamentAccess, tournamentById, type TableSim } from '../src/career/tournament';
import { advanceDays, rivalsOf, seasonEvents } from '../src/career/depth';
import { SEASON } from '../src/career/world';
import { CLUB, HALL, LEGENDS } from '../src/career/endgameData';
import { CLUB_ID, CLUB_OPEN_SIZES, buyClub, buyTable, clubAccess, clubOpenId, clubVenue, collect, dailyIncome, defending, drawMembers, feeFor, hallProgress, hire, hostAccess, inHall, inviteMember, legendAccess, legendBeaten, legendMatchId, memberAccess, memberCandidates, moveClub, moveOffer, prestige, renovate, renovationOffer, stars, studentOf, tableOffer } from '../src/career/endgame';

const NOW = new Date(2027, 0, 4, 12).getTime();
const fresh = (): Career => withoutChallenges(newCareer('Glenn', 13, 'jade', 'wood-green', NOW));
const bySkill: TableSim = async (players) => players.map((p, i) => skillRank(p.skill) * 100 - i);
const masters = ROSTER.filter((p) => p.skill === 'master');
const experts = ROSTER.filter((p) => p.skill === 'expert');

/** A career rich and known enough to buy a club. */
function owner(money = 20_000_000): Career {
  const c = fresh();
  c.reputation = RANKS[CLUB.rank - 1].reputation;
  c.wallet = money;
  return c;
}

function withClub(money = 20_000_000): Career {
  const c = owner(money);
  buyClub(c, 'The Jade Room', NOW);
  return c;
}

async function table(c: Career, scores: number[]) {
  const match = newMatch(1);
  startTable(c, match);
  match.scores = scores;
  match.finished = true;
  return (await finishTable(c, bySkill, seededRng(3), NOW))!;
}

async function play(c: Career, id: string, scores = [600, -250, -350]) {
  enterTournament(c, tournamentById(id)!, seededRng(5), NOW);
  let stage = await table(c, scores);
  while (stage.advanced) stage = await table(c, scores);
  return stage.outcome!;
}

describe('buying a club', () => {
  it('is for players of the rank Professional with the money', () => {
    const c = fresh();
    c.wallet = 20_000_000;
    expect(clubAccess(c)).toMatchObject({ open: false });
    expect(buyClub(c, 'X', NOW)).toBe(false);
    c.reputation = RANKS[CLUB.rank - 1].reputation;
    c.wallet = CLUB.tiers[0].price - 1;
    expect(clubAccess(c).open).toBe(false);
    c.wallet = CLUB.tiers[0].price;
    expect(clubAccess(c).open).toBe(true);
  });

  it('takes the price and gives a small club with two tables', () => {
    const c = owner();
    expect(buyClub(c, '  The Jade Room  ', NOW)).toBe(true);
    expect(c.wallet).toBe(20_000_000 - CLUB.tiers[0].price);
    expect(c.club).toMatchObject({ name: 'The Jade Room', tier: 0, tables: CLUB.startTables, renovation: 0, staff: [], members: [], till: 0, hosted: 0 });
    expect(c.ledger[0].label).toBe('Club: Back-street club');
    expect(c.stats.lost).toBe(0);
    expect(buyClub(c, 'Another', NOW)).toBe(false);
  });

  it('names the club after the player when no name is given', () => {
    const c = owner();
    buyClub(c, '   ', NOW);
    expect(c.club!.name).toBe("Glenn's Club");
  });
});

describe('building the club', () => {
  it('adds tables up to what the premises hold', () => {
    const c = withClub();
    const tier = CLUB.tiers[0];
    while (tableOffer(c)) expect(buyTable(c, NOW)).toBe(true);
    expect(c.club!.tables).toBe(tier.maxTables);
    expect(buyTable(c, NOW)).toBe(false);
    expect(c.wallet).toBe(20_000_000 - tier.price - (tier.maxTables - CLUB.startTables) * tier.tablePrice);
  });

  it('does the renovations in order, each once', () => {
    const c = withClub();
    expect(renovationOffer(c)!.name).toBe(CLUB.renovations[0].name);
    for (let n = 0; n < CLUB.renovations.length; n++) expect(renovate(c, NOW)).toBe(true);
    expect(renovationOffer(c)).toBeNull();
    expect(renovate(c, NOW)).toBe(false);
    expect(c.club!.renovation).toBe(CLUB.renovations.length);
  });

  it('hires each member of staff once', () => {
    const c = withClub();
    const host = CLUB.staff[0];
    expect(hire(c, host, NOW)).toBe(true);
    expect(hire(c, host, NOW)).toBe(false);
    expect(c.club!.staff).toEqual([host.id]);
  });

  it('moves to bigger premises and keeps everything', () => {
    const c = withClub();
    buyTable(c, NOW);
    hire(c, CLUB.staff[1], NOW);
    expect(moveOffer(c)!.name).toBe('City club');
    const wallet = c.wallet;
    expect(moveClub(c, NOW)).toBe(true);
    expect(c.wallet).toBe(wallet - CLUB.tiers[1].price);
    expect(c.club).toMatchObject({ tier: 1, tables: 3, staff: [CLUB.staff[1].id] });
    moveClub(c, NOW);
    expect(moveOffer(c)).toBeNull();
  });

  it('refuses what the career cannot pay for', () => {
    const c = withClub(CLUB.tiers[0].price + 1000);
    expect(buyTable(c, NOW)).toBe(false);
    expect(renovate(c, NOW)).toBe(false);
    expect(hire(c, CLUB.staff[0], NOW)).toBe(false);
    expect(moveClub(c, NOW)).toBe(false);
    expect(c.wallet).toBe(1000);
  });
});

describe('house members', () => {
  it('are Experts and Masters the player has finished ahead of', () => {
    const c = withClub();
    const novice = rosterByName('Auntie Mei');
    c.people[masters[0].id] = { games: 2, ahead: 1, earnings: 0, titles: 0, tournaments: 0 };
    c.people[experts[0].id] = { games: 2, ahead: 0, earnings: 0, titles: 0, tournaments: 0 };
    c.people[novice.id] = { games: 5, ahead: 5, earnings: 0, titles: 0, tournaments: 0 };
    expect(memberCandidates(c).map((p) => p.id)).toEqual([masters[0].id]);
    expect(memberAccess(c, experts[0]).open).toBe(false);
    expect(memberAccess(c, novice).open).toBe(false);
  });

  it('cost a fee, and there is one for each table', () => {
    const c = withClub();
    for (const p of masters.slice(0, 3)) c.people[p.id] = { games: 1, ahead: 1, earnings: 0, titles: 0, tournaments: 0 };
    const wallet = c.wallet;
    expect(inviteMember(c, masters[0], NOW)).toBe(true);
    expect(c.wallet).toBe(wallet - CLUB.memberFee.master!);
    expect(inviteMember(c, masters[0], NOW)).toBe(false);
    expect(inviteMember(c, masters[1], NOW)).toBe(true);
    expect(memberAccess(c, masters[2])).toMatchObject({ open: false });
    buyTable(c, NOW);
    expect(inviteMember(c, masters[2], NOW)).toBe(true);
    expect(c.club!.members).toHaveLength(3);
  });
});

describe('prestige and stars', () => {
  it('starts at one star and grows with everything that is added', () => {
    const c = withClub(200_000_000);
    const club = c.club!;
    expect(stars(club)).toBe(1);
    const steps: number[] = [prestige(club)];
    renovate(c, NOW);
    steps.push(prestige(club));
    hire(c, CLUB.staff[3], NOW);
    steps.push(prestige(club));
    buyTable(c, NOW);
    buyTable(c, NOW);
    steps.push(prestige(club));
    club.hosted = 1;
    steps.push(prestige(club));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
  });

  it('cannot reach five stars at the first premises, and can at the grandest', () => {
    const c = withClub(500_000_000);
    const club = c.club!;
    const fill = () => {
      while (tableOffer(c)) buyTable(c, NOW);
      while (renovationOffer(c)) renovate(c, NOW);
      for (const s of CLUB.staff) hire(c, s, NOW);
      club.members = masters.slice(0, 4).map((p) => p.id);
      club.hosted = 5;
    };
    fill();
    expect(stars(club)).toBeLessThan(5);
    moveClub(c, NOW);
    moveClub(c, NOW);
    fill();
    expect(stars(club)).toBe(5);
  });
});

describe('club income', () => {
  it('comes from the tables, grows with staff, and pays the wages first', () => {
    const c = withClub();
    const club = c.club!;
    expect(dailyIncome(club)).toEqual({ tables: CLUB.startTables * CLUB.tableIncome, wages: 0, net: CLUB.startTables * CLUB.tableIncome });
    for (const s of CLUB.staff.filter((x) => x.income > 0)) {
      const before = dailyIncome(club).net;
      hire(c, s, NOW);
      expect(dailyIncome(club).net, s.id).toBeGreaterThan(before);
    }
  });

  it('goes into the till as days pass, and into the wallet when collected', () => {
    const c = withClub();
    const net = dailyIncome(c.club!).net;
    advanceDays(c, 5, NOW);
    expect(c.club!.till).toBe(net * 5);
    const wallet = c.wallet;
    expect(collect(c, NOW)).toBe(net * 5);
    expect(c.wallet).toBe(wallet + net * 5);
    expect(c.club!.till).toBe(0);
    expect(c.stats.clubIncome).toBe(net * 5);
    expect(collect(c, NOW)).toBe(0);
    expect(c.ledger[0].label).toBe('The Jade Room: takings');
  });

  it('is collected for the player when the season ends, for the days that were left', () => {
    const c = withClub();
    const net = dailyIncome(c.club!).net;
    c.season.day = SEASON.days - 1;
    const wallet = c.wallet;
    advanceDays(c, 10, NOW);
    expect(c.review!.takings).toBe(net * 2);
    expect(c.wallet).toBe(wallet + net * 2);
  });

  it('is modest: a season of a full first club earns less than the club cost', () => {
    const c = withClub(200_000_000);
    while (tableOffer(c)) buyTable(c, NOW);
    for (const s of CLUB.staff) hire(c, s, NOW);
    expect(dailyIncome(c.club!).net * SEASON.days).toBeLessThan(CLUB.tiers[0].price);
    expect(dailyIncome(c.club!).net).toBeGreaterThan(0);
  });
});

describe('a private game at the club', () => {
  it('is played with two house members, at the stake of the premises', () => {
    const c = withClub();
    c.club!.members = masters.slice(0, 3).map((p) => p.id);
    const rng = seededRng(4);
    for (let n = 0; n < 20; n++) {
      const [a, b] = drawMembers(c, rng);
      expect(a).not.toBe(b);
      expect(c.club!.members).toContain(rosterByName(a).id);
      expect(c.club!.members).toContain(rosterByName(b).id);
    }
    const venue = clubVenue(c, drawMembers(c, rng))!;
    expect(venue).toMatchObject({ id: CLUB_ID, name: 'The Jade Room', stake: CLUB.tiers[0].stake });
    expect(venueAccess(c, venue).open).toBe(true);
  });

  it('asks regulars of the Grandmaster Lounge when the club has fewer than two members', () => {
    const c = withClub();
    expect(drawMembers(c, seededRng(1))).toEqual(['Master Fong', 'Old Dragon Lee']);
    c.club!.members = [masters[0].id];
    const [a, b] = drawMembers(c, seededRng(1));
    expect(a).toBe(masters[0].name);
    expect(b).not.toBe(a);
  });

  it('is settled like any other game and keeps its two players while it is left', () => {
    const c = withClub();
    const guests: [string, string] = [masters[0].name, masters[1].name];
    startGame(c, clubVenue(c, guests)!, newMatch(CAREER.rounds));
    expect(venueById(CLUB_ID, c)!.opponents).toEqual(guests);
    c.active!.match.scores = [100, -40, -60];
    c.active!.match.finished = true;
    const wallet = c.wallet;
    const result = settleGame(c, NOW)!;
    expect(result.money).toBe(100 * CAREER.pointValue * CLUB.tiers[0].stake);
    expect(c.wallet).toBeGreaterThanOrEqual(wallet + result.money);
    expect(c.stats.venues[CLUB_ID]).toMatchObject({ games: 1, wins: 1 });
  });
});

describe('a club tournament', () => {
  it('needs a table for every three players', () => {
    const c = withClub();
    expect(hostAccess(c, 9)).toMatchObject({ open: false });
    buyTable(c, NOW);
    expect(hostAccess(c, 9).open).toBe(true);
    expect(hostAccess(c, 27).open).toBe(false);
    expect(CLUB_OPEN_SIZES).toEqual([9, 27]);
  });

  it('carries the name of the club, costs the hosting share and seats the house members', async () => {
    const c = withClub();
    buyTable(c, NOW);
    c.club!.members = masters.slice(0, 2).map((p) => p.id);
    const def = tournamentById(clubOpenId(c, 9))!;
    expect(def.name).toBe('The Jade Room Open');
    expect(def.entryFee).toBe(CLUB.tiers[0].firstPrize * CLUB.hostingShare);
    expect(tournamentAccess(c, def).open).toBe(true);
    const wallet = c.wallet;
    enterTournament(c, def, seededRng(2), NOW);
    expect(c.wallet).toBe(wallet - def.entryFee);
    expect(c.ledger[0].label).toBe('The Jade Room Open hosting cost');
    const field = c.tournament!.tables.flat();
    expect(field).toHaveLength(9);
    for (const id of c.club!.members) expect(field).toContain(id);
  });

  it('counts as hosted, pays its prize, and can be held once a season', async () => {
    const c = withClub();
    buyTable(c, NOW);
    const id = clubOpenId(c, 9);
    const out = await play(c, id);
    expect(out).toMatchObject({ place: 1, prize: CLUB.tiers[0].firstPrize });
    expect(c.club!.hosted).toBe(1);
    expect(c.stats.tournamentsWon).toBe(1);
    expect(tournamentAccess(c, tournamentById(id)!).open).toBe(false);
    expect(seasonEvents(c).some((e) => e.special!.kind === 'club')).toBe(false);
    c.season.day = SEASON.days;
    advanceDays(c, 1, NOW);
    expect(tournamentAccess(c, tournamentById(id)!).open).toBe(true);
  });
});

describe('legends', () => {
  it('are five Masters who are not in the roster or the world ranking', () => {
    expect(LEGENDS).toHaveLength(5);
    for (const l of LEGENDS) {
      expect(rosterPlayer(l.id)).toMatchObject({ name: l.name, skill: 'master', style: l.style });
      expect(ROSTER.some((p) => p.id === l.id)).toBe(false);
      expect(studentOf(l).skill).toBe('master');
    }
    expect(worldRanking(fresh()).some((r) => LEGENDS.some((l) => l.id === r.id))).toBe(false);
  });

  it('accept a match only from a player who has earned it', () => {
    const c = fresh();
    for (const l of LEGENDS) expect(legendAccess(c, l), l.id).toMatchObject({ open: false });
    c.trophies['national-open'] = { wins: 1, firstAt: 1 };
    c.rankBest = 8;
    expect(LEGENDS.filter((l) => legendAccess(c, l).open).map((l) => l.id)).toEqual(['lg1', 'lg2']);
    c.trophies['world-championship'] = { wins: 1, firstAt: 1 };
    c.rankBest = 1;
    expect(LEGENDS.filter((l) => legendAccess(c, l).open).map((l) => l.id)).toEqual(['lg1', 'lg2', 'lg3', 'lg4']);
    for (const l of LEGENDS.slice(0, 4)) c.legendWins[l.id] = 1;
    expect(legendAccess(c, LEGENDS[4]).open).toBe(true);
  });

  it('play a full game at a table of three with their student', () => {
    const def = tournamentById(legendMatchId(LEGENDS[0]))!;
    expect(def).toMatchObject({ players: 3, stageRounds: [3], entryFee: LEGENDS[0].fee, firstPrize: LEGENDS[0].fee * 2, rankingPoints: 0 });
    expect(def.special!.fieldIds).toEqual([LEGENDS[0].id, studentOf(LEGENDS[0]).id]);
  });

  it('count as defeated when the player wins, without a trophy or a tournament win', async () => {
    const c = fresh();
    c.wallet = 5_000_000;
    c.trophies['national-open'] = { wins: 1, firstAt: 1 };
    const legend = LEGENDS[0];
    const ranking = JSON.stringify(c.ranking);
    const out = await play(c, legendMatchId(legend));
    expect(out).toMatchObject({ place: 1, prize: legend.fee * 2 });
    expect(legendBeaten(c, legend)).toBe(true);
    expect(c.stats.tournamentsWon).toBe(0);
    expect(c.trophies[legendMatchId(legend)]).toBeUndefined();
    expect(JSON.stringify(c.ranking)).toBe(ranking);
    expect(c.news.some((n) => n.text.includes(`You have defeated ${legend.name}`))).toBe(true);
    expect(tournamentAccess(c, tournamentById(legendMatchId(legend))!).open).toBe(false);
  });

  it('do not count as defeated when the player loses, and never become rivals', async () => {
    const c = fresh();
    c.wallet = 5_000_000;
    c.trophies['national-open'] = { wins: 1, firstAt: 1 };
    for (let season = 0; season < 4; season++) {
      await play(c, legendMatchId(LEGENDS[0]), [-50, 60, -10]);
      c.season.day = SEASON.days;
      advanceDays(c, 1, NOW);
    }
    expect(legendBeaten(c, LEGENDS[0])).toBe(false);
    expect(c.people[LEGENDS[0].id].games).toBe(4);
    expect(rivalsOf(c).some((r) => r.player.id === LEGENDS[0].id)).toBe(false);
  });
});

describe('title defences', () => {
  const cup = TOURNAMENTS[0];
  const nextSeason = (c: Career) => {
    c.season.day = SEASON.days;
    advanceDays(c, 1, NOW);
  };

  it('makes the winner the holder of the title', async () => {
    const c = fresh();
    await play(c, cup.id);
    expect(c.held[cup.id]).toEqual({ since: 1, last: 1, defences: 0 });
    expect(defending(c, cup)).toBe(false);
    expect(feeFor(c, cup)).toBe(cup.entryFee);
  });

  it('asks the champion in for free next season, and counts a win as a defence', async () => {
    const c = fresh();
    await play(c, cup.id);
    nextSeason(c);
    expect(defending(c, cup)).toBe(true);
    expect(feeFor(c, cup)).toBe(0);
    const wallet = c.wallet;
    enterTournament(c, cup, seededRng(5), NOW);
    expect(c.wallet).toBe(wallet);
    let stage = await table(c, [600, -250, -350]);
    while (stage.advanced) stage = await table(c, [600, -250, -350]);
    expect(c.held[cup.id]).toEqual({ since: 1, last: 2, defences: 1 });
    expect(c.stats.titleDefences).toBe(1);
    expect(c.news.some((n) => n.text.includes('You defended your Rookie Cup title'))).toBe(true);
    expect(defending(c, cup)).toBe(false);
  });

  it('pays more reputation for a defence than for a first win', async () => {
    const c = fresh();
    const first = await play(c, cup.id);
    nextSeason(c);
    const second = await play(c, cup.id);
    expect(second.reputation).toBe(first.reputation + cup.reputation * 0.5);
  });

  it('does not count a second win in the same season', async () => {
    const c = fresh();
    await play(c, cup.id);
    await play(c, cup.id);
    expect(c.held[cup.id]).toEqual({ since: 1, last: 1, defences: 0 });
    expect(c.stats.titleDefences).toBe(0);
  });

  it('takes the title away when a season passes without winning it', async () => {
    const c = fresh();
    await play(c, cup.id);
    nextSeason(c);
    expect(c.held[cup.id]).toBeTruthy();
    expect(c.review!.lost).toEqual([]);
    nextSeason(c);
    expect(c.held[cup.id]).toBeUndefined();
    expect(c.review!.lost).toEqual(['Rookie Cup']);
    expect(c.trophies[cup.id]).toBeTruthy();
    expect(feeFor(c, cup)).toBe(cup.entryFee);
  });

  it('keeps the title when the champion loses the final but loses it at the end of that season', async () => {
    const c = fresh();
    await play(c, cup.id);
    nextSeason(c);
    await play(c, cup.id, [-100, 200, -100]);
    expect(c.held[cup.id]).toMatchObject({ last: 1 });
    nextSeason(c);
    expect(c.held[cup.id]).toBeUndefined();
  });
});

describe('the Hall of Fame', () => {
  it('has ten requirements and a new career meets none of them', () => {
    expect(HALL).toHaveLength(10);
    const c = fresh();
    expect(hallProgress(c).filter((h) => h.done)).toEqual([]);
    expect(inHall(c)).toBe(false);
  });

  it('takes the career in when every requirement is met, with the achievement and its items', () => {
    const c = fresh();
    c.reputation = RANKS[RANKS.length - 1].reputation;
    for (const t of TOURNAMENTS.filter((x) => x.major)) c.trophies[t.id] = { wins: 1, firstAt: 1 };
    c.stats.seasonsAtOne = 1;
    c.stats.titleDefences = 3;
    for (const l of LEGENDS) c.legendWins[l.id] = 1;
    c.stats.prizeMoney = 10_000_000;
    c.cityWins = { sg: 1, kl: 1, bk: 1, tp: 1, hk: 1, se: 1, mo: 1, sh: 1, tk: 1, lv: 1 };
    for (let n = 0; n < 20; n++) c.owned[['classic-ivory', 'bamboo', 'porcelain', 'jade-stone', 'obsidian', 'cherry', 'gold-trim', 'crystal', 'dragon', 'neon', 'felt-green', 'antique', 'minimalist', 'leather', 'marble', 'jade-table', 'automatic', 'chairs-wooden', 'chairs-leather', 'dealer-jade'][n]] = 1;
    c.club = { name: 'Club', tier: 2, tables: 12, renovation: 3, staff: CLUB.staff.map((s) => s.id), members: masters.slice(0, 3).map((p) => p.id), till: 0, hosted: 0 };
    expect(hallProgress(c).filter((h) => !h.done).map((h) => h.def.id)).toEqual(['club', 'host']);
    expect(awardAchievements(c, NOW).map((a) => a.id)).not.toContain('hall-of-fame');
    c.club.hosted = 3;
    expect(inHall(c)).toBe(true);
    expect(awardAchievements(c, NOW).map((a) => a.id)).toContain('hall-of-fame');
    for (const id of ['nine-dragons', 'frame-hall', 'title-hall']) expect(owns(c, itemById(id)!), id).toBe(true);
  });
});

describe('older saves', () => {
  it('opens a career saved before the endgame existed', () => {
    const old = JSON.parse(JSON.stringify(fresh()));
    for (const key of ['club', 'legendWins', 'held']) delete old[key];
    for (const key of ['titleDefences', 'seasonsAtOne', 'clubIncome', 'bestSeasonTitles', 'bestSeasonPrize']) delete old.stats[key];
    const c = upgradeCareer(old);
    expect(c.club).toBeNull();
    expect(c.held).toEqual({});
    expect(c.stats.titleDefences).toBe(0);
    expect(hallProgress(c)).toHaveLength(10);
    advanceDays(c, 1, NOW);
    expect(c.season.day).toBe(2);
  });
});
