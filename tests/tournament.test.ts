import { describe, expect, it } from 'vitest';
import { withoutChallenges } from './helpers';
import { newMatch } from '../src/engine/game';
import { SKILLS, STYLES, SKILL_PROFILES, STYLE_PROFILES, skillRank } from '../src/engine/personalities';
import { seededRng } from '../src/engine/tiles';
import { ACHIEVEMENTS, TOURNAMENTS, VENUES } from '../src/career/config';
import { CATALOGUE } from '../src/career/catalogue';
import { DESTINATIONS } from '../src/career/world';
import { CLUB, LEGENDS } from '../src/career/endgameData';
import { YOU, newCareer, opponentsOf, upgradeCareer, worldRank, worldRanking, type Career } from '../src/career/career';
import { ROSTER, rosterPlayer } from '../src/career/roster';
import { makeTableSim } from '../src/career/simulate';
import { enterTournament, finishTable, pickField, playsAs, prizeFor, stageName, startTable, tableOpponents, tournamentAccess, tournamentById, type TableSim } from '../src/career/tournament';

const fresh = (): Career => withoutChallenges(newCareer('Glenn', 13, 'jade', 'wood-green', 1000));
const def = (id: string) => tournamentById(id)!;
/** The stronger player always wins the table. */
const bySkill: TableSim = async (players) => players.map((p, i) => skillRank(p.skill) * 100 - i);

/** Plays the player's table to the given scores and finishes the stage. */
async function playTable(career: Career, scores: number[], rng = seededRng(7), sim = bySkill) {
  const match = newMatch(1);
  startTable(career, match);
  match.scores = scores;
  match.finished = true;
  return (await finishTable(career, sim, rng, 5000))!;
}

/** Wins every table of a tournament. */
async function win(career: Career, id: string, rng = seededRng(11)) {
  enterTournament(career, def(id), rng, 2000);
  let stage = await playTable(career, [500, -200, -300], rng);
  while (stage.advanced) stage = await playTable(career, [500, -200, -300], rng);
  return stage.outcome!;
}

describe('the personality file', () => {
  it('has five skill levels and the seven styles of the career document, plus a plain one', () => {
    expect(SKILLS).toEqual(['novice', 'casual', 'skilled', 'expert', 'master']);
    expect(STYLES).toHaveLength(8);
    for (const s of SKILLS) expect(SKILL_PROFILES[s].label).toBeTruthy();
    for (const s of STYLES) expect(STYLE_PROFILES[s].blurb).toBeTruthy();
  });
  it('makes each level slip less than the one below', () => {
    // A tile thrown at random costs more than settling for the second-best tile.
    const slips = SKILLS.map((s) => SKILL_PROFILES[s].blunder * 3 + SKILL_PROFILES[s].secondBest);
    for (let i = 1; i < slips.length; i++) expect(slips[i]).toBeLessThan(slips[i - 1]);
  });
  it('lets every level and style play whole hands by the rules', async () => {
    const rng = seededRng(5);
    for (const style of STYLES) {
      const scores = await makeTableSim(rng, 3)(SKILLS.slice(0, 3).map((skill) => ({ skill, style })), 1);
      expect(scores.reduce((a, b) => a + b, 0)).toBe(0);
    }
  }, 30000);
});

describe('the roster', () => {
  it('has enough named players for an 81-player tournament, with no repeats', () => {
    expect(ROSTER.length).toBeGreaterThanOrEqual(80);
    expect(new Set(ROSTER.map((p) => p.id)).size).toBe(ROSTER.length);
    expect(new Set(ROSTER.map((p) => p.name)).size).toBe(ROSTER.length);
  });
  it('has players of every level and every style', () => {
    for (const s of SKILLS) expect(ROSTER.some((p) => p.skill === s)).toBe(true);
    for (const s of STYLES.filter((x) => x !== 'balanced')) expect(ROSTER.some((p) => p.style === s)).toBe(true);
  });
  it('seats regulars at venues who get stronger from venue to venue', () => {
    const strength = VENUES.map((v) => opponentsOf(v).reduce((sum, o) => sum + skillRank(o.skill), 0));
    for (let i = 1; i < strength.length; i++) expect(strength[i]).toBeGreaterThanOrEqual(strength[i - 1]);
    expect(strength[strength.length - 1]).toBe(10);
  });
});

describe('the tournaments in the document', () => {
  it('has the ten tournaments with their sizes, fees and first prizes', () => {
    expect(TOURNAMENTS.map((t) => [t.players, t.entryFee, t.firstPrize])).toEqual([
      [9, 100, 500], [9, 250, 1250], [27, 500, 7500], [27, 1000, 15000], [27, 2500, 40000],
      [81, 5000, 200000], [81, 10000, 400000], [81, 25000, 1000000], [81, 50000, 2000000], [81, 100000, 4000000],
    ]);
  });
  it('has one stage for every division by three', () => {
    for (const t of TOURNAMENTS) expect(3 ** t.stageRounds.length).toBe(t.players);
  });
  it('plays short at the start and longer as the prize grows', () => {
    // Rounds the winner has to play in all.
    const length = TOURNAMENTS.map((t) => t.stageRounds.reduce((a, b) => a + b, 0));
    for (let i = 1; i < length.length; i++) expect(length[i]).toBeGreaterThanOrEqual(length[i - 1]);
    expect(TOURNAMENTS[0].stageRounds).toEqual([1, 1]);
    expect(Math.max(...TOURNAMENTS[9].stageRounds)).toBe(3);
  });
  it('pays second place half and third place a quarter of the first prize', () => {
    expect([1, 2, 3, 4].map((p) => prizeFor(def('city-open'), p))).toEqual([15000, 7500, 3750, 0]);
  });
  it('names the stages', () => {
    expect([0, 1, 2, 3].map((s) => stageName(def('national-open'), s))).toEqual(['Round 1', 'Round 2', 'Semi-final', 'Final']);
    expect([0, 1].map((s) => stageName(def('rookie-cup'), s))).toEqual(['Semi-final', 'Final']);
  });
  it('invites the right number of players from the right levels', () => {
    for (const t of TOURNAMENTS) {
      const field = pickField(t, seededRng(3));
      expect(new Set(field).size).toBe(t.players - 1);
    }
    const rookies = pickField(def('rookie-cup'), seededRng(3)).map((id) => rosterPlayer(id)!.skill);
    expect(rookies.every((s) => s === 'novice' || s === 'casual')).toBe(true);
  });
  it('steps every player up at the biggest events, but never above Master', () => {
    const novice = ROSTER.find((p) => p.skill === 'novice')!;
    const master = ROSTER.find((p) => p.skill === 'master')!;
    expect(playsAs(def('rookie-cup'), novice).skill).toBe('novice');
    expect(playsAs(def('world-championship'), novice).skill).toBe('skilled');
    expect(playsAs(def('world-championship'), master).skill).toBe('master');
  });
});

describe('entering a tournament', () => {
  it('opens only the Rookie Cup at the start', () => {
    const c = fresh();
    expect(TOURNAMENTS.filter((t) => tournamentAccess(c, t).open).map((t) => t.id)).toEqual(['rookie-cup']);
    expect(tournamentAccess(c, def('neighbourhood-open'))).toEqual({ open: false, reason: 'Win the Rookie Cup to be invited.' });
  });
  it('takes the entry fee and seats the player with two others', () => {
    const c = fresh();
    enterTournament(c, def('rookie-cup'), seededRng(1), 2000);
    expect(c.wallet).toBe(4900);
    expect(c.tournament!.tables).toHaveLength(3);
    expect(c.tournament!.tables[0][0]).toBe(YOU);
    expect(tableOpponents(c)).toHaveLength(2);
    expect(new Set(c.tournament!.tables.flat()).size).toBe(9);
    expect(c.stats.tournamentsEntered).toBe(1);
  });
  it('refuses a player who cannot pay the fee, or who is in a tournament already', () => {
    const c = fresh();
    c.wallet = 50;
    expect(tournamentAccess(c, def('rookie-cup')).open).toBe(false);
    c.wallet = 5000;
    enterTournament(c, def('rookie-cup'), seededRng(1), 2000);
    expect(tournamentAccess(c, def('rookie-cup')).open).toBe(false);
  });
});

describe('playing a tournament', () => {
  it('moves the table winner to the next stage and leaves the wallet alone', async () => {
    const c = fresh();
    enterTournament(c, def('community-championship'), seededRng(2), 2000);
    const stage = await playTable(c, [300, -100, -200]);
    expect(stage.advanced).toBe(true);
    expect(stage.tables).toHaveLength(9);
    expect(c.tournament!.stage).toBe(1);
    expect(c.tournament!.tables).toHaveLength(3);
    expect(c.tournament!.tables[0][0]).toBe(YOU);
    expect(c.wallet).toBe(4500);
  });

  it('ends for a player who does not win their table, and still finds a champion', async () => {
    const c = fresh();
    enterTournament(c, def('community-championship'), seededRng(2), 2000);
    const stage = await playTable(c, [-300, 400, -100]);
    expect(stage.advanced).toBe(false);
    expect(stage.outcome).toMatchObject({ place: null, prize: 0, stage: 0 });
    expect(rosterPlayer(stage.outcome!.champion)).toBeTruthy();
    expect(c.tournament).toBeNull();
    expect(c.wallet).toBe(4500);
    expect(c.people[stage.outcome!.champion]).toMatchObject({ titles: 1, earnings: 7500 });
    expect(c.trophies).toEqual({});
  });

  it('pays the first prize, a trophy and the next invitation to the winner', async () => {
    const c = fresh();
    const out = await win(c, 'rookie-cup');
    expect(out).toMatchObject({ place: 1, prize: 500, champion: YOU });
    // The win was with a basic tile set, which is also a milestone worth $2,500.
    expect(c.wallet).toBe(5000 - 100 + 500 + 2500);
    expect(c.trophies['rookie-cup']).toMatchObject({ wins: 1 });
    expect(out.opened?.id).toBe('neighbourhood-open');
    expect(tournamentAccess(c, def('neighbourhood-open')).open).toBe(true);
    expect(c.stats).toMatchObject({ tournamentsWon: 1, prizeMoney: 500 });
    expect(out.reputation).toBeGreaterThanOrEqual(def('rookie-cup').reputation);
    expect(out.achievements.map((a) => a.id)).toContain('on-the-board');
    expect(c.ledger.map((e) => e.label)).toEqual(['Milestone: Plain and Simple', 'Rookie Cup prize', 'Rookie Cup entry fee', 'Starting money']);
  });

  it('pays half for second place at the final table', async () => {
    const c = fresh();
    enterTournament(c, def('rookie-cup'), seededRng(4), 2000);
    await playTable(c, [300, -100, -200]);
    const stage = await playTable(c, [0, 200, -200]);
    expect(stage.outcome).toMatchObject({ place: 2, prize: 250 });
    expect(c.wallet).toBe(5000 - 100 + 250);
    expect(c.trophies).toEqual({});
    expect(tournamentAccess(c, def('neighbourhood-open')).open).toBe(false);
  });

  it('counts a withdrawal as a lost table', async () => {
    const c = fresh();
    enterTournament(c, def('rookie-cup'), seededRng(4), 2000);
    const match = newMatch(1);
    startTable(c, match);
    match.scores = [900, -400, -500];
    const stage = (await finishTable(c, bySkill, seededRng(4), 5000, true))!;
    expect(stage.advanced).toBe(false);
    expect(stage.outcome!.place).toBeNull();
    expect(c.stats.gamesWon).toBe(0);
  });

  it('keeps a record against the players at the table', async () => {
    const c = fresh();
    enterTournament(c, def('rookie-cup'), seededRng(4), 2000);
    const [a, b] = tableOpponents(c);
    await playTable(c, [100, 300, -400]);
    expect(c.people[a.id]).toMatchObject({ games: 1, ahead: 0 });
    expect(c.people[b.id]).toMatchObject({ games: 1, ahead: 1 });
  });

  it('opens each tournament by winning the one before, all the way up', async () => {
    const c = fresh();
    c.wallet = 1_000_000;
    for (const t of TOURNAMENTS) {
      expect(tournamentAccess(c, t).open).toBe(true);
      const out = await win(c, t.id);
      expect(out.place).toBe(1);
    }
    expect(c.stats.tournamentsWon).toBe(10);
    expect(Object.keys(c.achievements)).toEqual(expect.arrayContaining(['world-champion', 'living-legend', 'finalist', 'local-hero', 'millionaire']));
  });

  it('plays a whole tournament with the real computer players', async () => {
    const c = fresh();
    const rng = seededRng(9);
    enterTournament(c, def('rookie-cup'), rng, 2000);
    const stage = await playTable(c, [-50, 80, -30], rng, makeTableSim(rng, 3));
    expect(stage.tables).toHaveLength(3);
    for (const t of stage.tables.slice(1)) expect(t.scores.reduce((x, y) => x + y, 0)).toBe(0);
    expect(stage.outcome!.finalTable.ids).toHaveLength(3);
  }, 30000);
});

describe('the world ranking', () => {
  it('starts the player at the bottom, below every computer player', () => {
    const c = fresh();
    expect(worldRanking(c)).toHaveLength(ROSTER.length + 1);
    expect(worldRank(c)).toBe(ROSTER.length + 1);
    const top = rosterPlayer(worldRanking(c)[0].id)!;
    expect(top.skill).toBe('master');
  });
  it('moves the player up after a tournament win and remembers the best place', async () => {
    const c = fresh();
    const out = await win(c, 'rookie-cup');
    expect(out.worldAfter).toBeLessThan(out.worldBefore);
    expect(c.rankBest).toBe(out.worldAfter);
    expect(c.rankPrevious).toBe(ROSTER.length + 1);
  });
});

describe('achievements and older saves', () => {
  it('has a rule for every achievement', async () => {
    const c = fresh();
    c.wallet = 1_000_000;
    c.stats.highestBalance = 1_000_000;
    c.stats.longestStreak = 10;
    c.stats.comebacks = 1;
    c.rankBest = 1;
    for (const t of TOURNAMENTS) await win(c, t.id);
    c.stats.bestBeaten = 5;
    // The rest of the Hall of Fame: the top rank, a season at number one, title defences, the legends, prize money and a five-star club.
    c.reputation = 50_000;
    c.stats.seasonsAtOne = 1;
    c.stats.titleDefences = 3;
    c.stats.prizeMoney = 10_000_000;
    for (const l of LEGENDS) c.legendWins[l.id] = 1;
    c.club = { name: 'Club', tier: 2, tables: 12, renovation: 3, staff: CLUB.staff.map((x) => x.id), members: ROSTER.filter((p) => p.skill === 'master').slice(0, 3).map((p) => p.id), till: 0, hosted: 3 };
    // A win in every destination, for the Globetrotter.
    for (const d of DESTINATIONS) c.cityWins[d.code] = 1;
    // Twenty bought items, for the Collector.
    for (let n = 0; n < 20; n++) c.owned[CATALOGUE.filter((i) => i.price > 0)[n].id] = 1;
    await win(c, 'rookie-cup');
    expect(Object.keys(c.achievements).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
  });
  it('opens a career saved before tournaments existed', () => {
    const old = JSON.parse(JSON.stringify(fresh()));
    for (const key of ['tournament', 'people', 'ranking', 'rankPrevious', 'rankBest', 'trophies', 'achievements']) delete old[key];
    delete old.stats.tournamentsWon;
    old.stats.games = 7;
    const c = upgradeCareer(old);
    expect(c.stats).toMatchObject({ games: 7, tournamentsWon: 0 });
    expect(tournamentAccess(c, def('rookie-cup')).open).toBe(true);
    expect(worldRank(c)).toBe(ROSTER.length + 1);
  });
});
