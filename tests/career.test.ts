import { describe, expect, it } from 'vitest';
import { withoutChallenges } from './helpers';
import { newMatch, type HandResult, type MatchState } from '../src/engine/game';
import { CAREER, RANKS, VENUES } from '../src/career/config';
import { RECOVERY_VENUE, buyIn, formatMoney, isCareer, needsRecovery, newCareer, nextRank, placeOf, rankOf, recordHand, settleGame, startGame, venueAccess, venueById, type Career } from '../src/career/career';

const fresh = (): Career => withoutChallenges(newCareer('Glenn', 13, 'jade', 'wood-green', 1000));
const venue = (id: string) => venueById(id)!;

function hand(payments: number[], winner: number | null, discarder: number | null, tai = 3): HandResult {
  return { winner, discarder, payments, winningTileId: null, score: winner === null ? null : { tai, rawTai: tai, items: [], sets: [] } };
}

/** Plays the given hands at a venue and settles. */
function play(career: Career, venueId: string, hands: HandResult[], finished = true) {
  const match: MatchState = newMatch(CAREER.rounds);
  startGame(career, venue(venueId), match);
  for (const h of hands) {
    h.payments.forEach((p, s) => (match.scores[s] += p));
    recordHand(career, h, match, 1500);
  }
  match.finished = finished;
  return settleGame(career, 2000)!;
}

describe('starting a career', () => {
  it('gives the starting money, no reputation and the first rank', () => {
    const c = fresh();
    expect(c.wallet).toBe(5000);
    expect(c.reputation).toBe(0);
    expect(rankOf(c.reputation).name).toBe('Rookie');
    expect(c.ledger).toHaveLength(1);
    expect(c.stats.earned).toBe(0);
    expect(isCareer(JSON.parse(JSON.stringify(c)))).toBe(true);
  });

  it('opens only the neighbourhood venues', () => {
    const c = fresh();
    const open = VENUES.filter((v) => venueAccess(c, v).open).map((v) => v.id);
    expect(open).toEqual(['community', 'coffee']);
  });
});

describe('the career tables in the document', () => {
  it('has the ten ranks with rising reputation', () => {
    expect(RANKS.map((r) => r.reputation)).toEqual([0, 100, 300, 750, 1500, 3000, 6000, 10000, 20000, 50000]);
  });
  it('has the eight venues with their stake multipliers', () => {
    expect(VENUES.map((v) => v.stake)).toEqual([1, 2, 5, 10, 20, 50, 100, 250]);
  });
  it('never asks for a rank before an earlier venue does', () => {
    for (let i = 1; i < VENUES.length; i++) expect(VENUES[i].rank).toBeGreaterThanOrEqual(VENUES[i - 1].rank);
  });
});

describe('ranks', () => {
  it('moves up at each reputation mark', () => {
    expect(rankOf(99).name).toBe('Rookie');
    expect(rankOf(100).name).toBe('Amateur');
    expect(rankOf(50000).name).toBe('Mahjong Legend');
    expect(nextRank(100)?.name).toBe('Club Player');
    expect(nextRank(50000)).toBeUndefined();
  });
});

describe('a casual game', () => {
  it('starts every seat at zero', () => {
    const c = fresh();
    const match = newMatch(1);
    startGame(c, venue('community'), match);
    expect(match.scores).toEqual([0, 0, 0]);
  });

  it('pays the winnings at the venue stake', () => {
    const c = fresh();
    const s = play(c, 'coffee', [hand([16, -8, -8], 0, null)]);
    expect(s.money).toBe(16);
    expect(c.wallet).toBe(5016);
    expect(s.place).toBe(1);
    expect(c.ledger[0]).toMatchObject({ label: 'Neighbourhood Coffee Shop', amount: 16, balance: 5016 });
    expect(c.active).toBeNull();
  });

  it('collects the losses', () => {
    const c = fresh();
    const s = play(c, 'community', [hand([-8, 12, -4], 1, 0)]);
    expect(s.money).toBe(-4);
    expect(c.wallet).toBe(4996);
    expect(c.stats.dealtIn).toBe(1);
    expect(c.stats.lost).toBe(4);
  });

  it('never takes more money than the player has', () => {
    const c = fresh();
    c.wallet = 900;
    const s = play(c, 'coffee', [hand([-1024, 1536, -512], 1, 0, 10)]);
    expect(c.wallet).toBe(0);
    expect(s.money).toBe(-900);
    expect(s.forgiven).toBe(124);
  });

  it('settles at the scores as they stand when the player leaves early, without a win', () => {
    const c = fresh();
    const s = play(c, 'community', [hand([-40, 60, -20], 1, 0)], false);
    expect(c.wallet).toBe(4980);
    expect(c.stats.games).toBe(1);
    expect(c.stats.gamesWon).toBe(0);
    const ahead = play(c, 'community', [hand([16, -8, -8], 0, null)], false);
    expect(ahead.money).toBe(8);
    expect(c.stats.gamesWon).toBe(0);
    expect(s.reputation).toBe(0);
  });

  it('counts hands, wins and the biggest hand', () => {
    const c = fresh();
    play(c, 'coffee', [hand([16, -8, -8], 0, null, 3), hand([96, -64, -32], 0, 1, 6), hand([0, 0, 0], null, null)]);
    expect(c.stats).toMatchObject({ hands: 3, handsWon: 2, selfDrawWins: 1, discardWins: 1, biggestHandTai: 6, mostValuableHand: 96, games: 1, gamesWon: 1 });
    expect(c.stats.venues.coffee).toEqual({ games: 1, wins: 1, net: 112 });
  });
});

describe('reputation', () => {
  it('is earned for winning hands and for winning the game, scaled by the venue', () => {
    const c = fresh();
    const r = CAREER.reputation;
    const s = play(c, 'coffee', [hand([16, -8, -8], 0, null)]);
    expect(s.reputation).toBe(Math.round((r.handWin + r.selfDraw + r.gameWin) * 1.5));
    expect(c.reputation).toBe(s.reputation);
  });

  it('gives a little for second place and nothing for last', () => {
    const second = play(fresh(), 'community', [hand([0, 12, -12], 1, 2)]);
    expect(second.place).toBe(2);
    expect(second.reputation).toBe(CAREER.reputation.gameSecond);
    const last = play(fresh(), 'community', [hand([-8, 12, -4], 1, 0)]);
    expect(last.place).toBe(3);
    expect(last.reputation).toBe(0);
  });

  it('adds more for games won in a row', () => {
    const c = fresh();
    const one = play(c, 'community', [hand([16, -8, -8], 0, null)]);
    const two = play(c, 'community', [hand([16, -8, -8], 0, null)]);
    expect(two.reputation - one.reputation).toBe(CAREER.reputation.streakStep);
    expect(c.stats.streak).toBe(2);
    play(c, 'community', [hand([-8, 12, -4], 1, 0)]);
    expect(c.stats.streak).toBe(0);
    expect(c.stats.longestStreak).toBe(2);
  });

  it('opens new venues when the rank goes up', () => {
    const c = fresh();
    c.reputation = 95;
    const s = play(c, 'community', [hand([16, -8, -8], 0, null)]);
    expect(s.rankBefore.name).toBe('Rookie');
    expect(s.rankAfter.name).toBe('Amateur');
    expect(s.opened.map((v) => v.id)).toEqual(['local-club']);
  });

  it('cannot open a venue the player cannot afford', () => {
    const c = fresh();
    c.reputation = 100000;
    const top = VENUES[VENUES.length - 1];
    expect(venueAccess(c, top)).toEqual({ open: false, reason: expect.stringContaining('$75,000') });
    c.wallet = buyIn(top);
    expect(venueAccess(c, top).open).toBe(true);
  });
});

describe('running out of money', () => {
  it('offers the free game only when no venue can be afforded', () => {
    const c = fresh();
    expect(needsRecovery(c)).toBe(false);
    c.wallet = buyIn(VENUES[0]) - 1;
    expect(needsRecovery(c)).toBe(true);
  });

  it('pays a fixed reward for the free game and more for winning it', () => {
    const c = fresh();
    c.wallet = 0;
    const lost = play(c, RECOVERY_VENUE.id, [hand([-8, 12, -4], 1, 0)]);
    expect(lost.money).toBe(CAREER.recovery.playReward);
    const won = play(c, RECOVERY_VENUE.id, [hand([16, -8, -8], 0, null)]);
    expect(won.money).toBe(CAREER.recovery.playReward + CAREER.recovery.winReward);
    expect(c.wallet).toBe(CAREER.recovery.playReward * 2 + CAREER.recovery.winReward);
  });

  it('gets the player back to a paying table within a few free games', () => {
    const c = fresh();
    c.wallet = 0;
    let games = 0;
    while (needsRecovery(c) && games < 10) {
      play(c, RECOVERY_VENUE.id, [hand([-8, 12, -4], 1, 0)]);
      games++;
    }
    expect(games).toBeLessThanOrEqual(3);
  });
});

describe('money', () => {
  it('shows cents only when there are some', () => {
    expect(formatMoney(5000)).toBe('$5,000');
    expect(formatMoney(12.5, true)).toBe('+$12.50');
    expect(formatMoney(-8)).toBe('\u2212$8');
  });
  it('keeps the wallet in whole amounts', () => {
    const c = fresh();
    play(c, 'community', [hand([-7, 10, -3], 1, 0)]);
    expect(Number.isInteger(c.wallet)).toBe(true);
  });
});

describe('placing', () => {
  it('does not push the player down for a tie', () => {
    expect(placeOf([10, 10, -20])).toBe(1);
    expect(placeOf([0, 10, -10])).toBe(2);
  });
});
