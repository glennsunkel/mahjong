import { describe, expect, it } from 'vitest';
import { decompose, isComplete, shanten } from '../src/engine/hand';
import { scoreHand, basePoints } from '../src/engine/scoring';
import { advanceMatch, newMatch, playHand, type Agent, type HandResult } from '../src/engine/game';
import { createBot, type Skill } from '../src/engine/bot';
import { EAST, GREEN, NORTH, RED, SOUTH, TOTAL_TILES, WHITE, buildTiles, seededRng } from '../src/engine/tiles';

/** Builds counts from a list of kinds. */
const hand = (...kinds: number[]) => {
  const c = new Array<number>(16).fill(0);
  kinds.forEach((k) => c[k]++);
  return c;
};

describe('tile set', () => {
  it('has 84 tiles', () => {
    expect(buildTiles()).toHaveLength(TOTAL_TILES);
  });
});

describe('complete hand check', () => {
  it('accepts four sets and a pair', () => {
    expect(isComplete(hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, EAST, RED, RED), 0, 4)).toBe(true);
  });
  it('rejects a hand one tile off', () => {
    expect(isComplete(hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, SOUTH, RED, RED), 0, 4)).toBe(false);
  });
  it('lets a joker fill the gap', () => {
    expect(isComplete(hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, RED, RED), 1, 4)).toBe(true);
    expect(isComplete(hand(0, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, EAST, RED, RED), 1, 4)).toBe(true);
  });
  it('handles a joker as the low end of a chow', () => {
    // 2-3 dots + joker, plus a pair, one set needed.
    expect(isComplete(hand(7, 8, RED, RED), 1, 1)).toBe(true);
  });
  it('works with exposed sets', () => {
    expect(isComplete(hand(4, 4), 0, 0)).toBe(true);
    expect(isComplete(hand(4), 1, 0)).toBe(true);
    expect(isComplete(hand(4, 5), 0, 0)).toBe(false);
  });
  it('rejects honours used as a run', () => {
    expect(isComplete(hand(EAST, SOUTH, 11, RED, RED), 0, 1)).toBe(false);
  });
});

describe('shanten', () => {
  it('is -1 for a complete hand and 0 for a ready hand', () => {
    expect(shanten(hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, EAST, RED, RED), 0, 4)).toBe(-1);
    expect(shanten(hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, EAST, RED), 0, 4)).toBe(0);
  });
  it('counts a joker as one tile found', () => {
    expect(shanten(hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, RED), 1, 4)).toBe(0);
  });
});

describe('scoring', () => {
  const base = { exposed: [], bonus: [], seatWind: EAST, roundWind: EAST, selfDraw: false, replacement: false };
  const names = (r: ReturnType<typeof scoreHand>) => r!.items.map((i) => i.name);

  it('scores all dots, concealed, no joker', () => {
    const r = scoreHand({ ...base, counts: hand(0, 1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 4), jokers: 0 });
    expect(names(r)).toEqual(expect.arrayContaining(['All dots', 'Concealed hand', 'No joker', 'All chows']));
    expect(r!.tai).toBe(7);
  });
  it('scores seat and round wind separately', () => {
    const r = scoreHand({ ...base, counts: hand(0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, EAST, EAST, 4, 4), jokers: 0 });
    // seat 1 + round 1 + concealed 1 + no joker 1
    expect(r!.tai).toBe(4);
  });
  it('prefers the split that scores more', () => {
    // 111 222 333 dots reads as three pongs (all pongs) rather than three chows.
    const r = scoreHand({ ...base, counts: hand(0, 0, 0, 1, 1, 1, 2, 2, 2, RED, RED, RED, 4, 4), jokers: 0 });
    expect(names(r)).toContain('All pongs');
  });
  it('caps big three dragons at the limit', () => {
    const r = scoreHand({ ...base, counts: hand(RED, RED, RED, GREEN, GREEN, GREEN, WHITE, WHITE, WHITE, 0, 1, 2, 4, 4), jokers: 0 });
    expect(r!.tai).toBe(10);
  });
  it('counts a joker-helped dragon set', () => {
    const r = scoreHand({ ...base, counts: hand(RED, RED, 0, 1, 2, 3, 4, 5, 6, 7, 8, NORTH, NORTH), jokers: 1 });
    expect(r).not.toBeNull();
    // Either the dragon set or the North set is completed by the joker; both score 1. Concealed 1.
    expect(r!.tai).toBe(2);
  });
  it('counts bonus tiles and a complete group', () => {
    const r = scoreHand({ ...base, bonus: [17, 18, 19, 20, 25], counts: hand(0, 1, 2, 3, 4, 5, 6, 7, 8, SOUTH, SOUTH, SOUTH, 4, 4), jokers: 0 });
    expect(r!.tai).toBe(5 + 1 + 2);
  });
  it('doubles points per tai', () => {
    expect(basePoints(1)).toBe(1);
    expect(basePoints(5)).toBe(16);
    expect(basePoints(14)).toBe(512);
  });
  it('lists several splits for an ambiguous hand', () => {
    expect(decompose(hand(0, 0, 0, 1, 1, 1, 2, 2, 2, 4, 4), 0, 3).length).toBeGreaterThan(1);
  });
});

describe('match flow', () => {
  it('passes the deal after a non-dealer win and ends after the last round', () => {
    const m = newMatch(1);
    const win = (winner: number | null): HandResult => ({ winner, discarder: null, score: null, payments: [0, 0, 0], winningTileId: null });
    advanceMatch(m, win(1));
    expect(m.dealer).toBe(1);
    advanceMatch(m, win(1));
    expect(m.dealer).toBe(1);
    advanceMatch(m, win(0));
    advanceMatch(m, win(0));
    expect(m.finished).toBe(true);
  });
});

describe('full hands between computer players', () => {
  it('keeps all 84 tiles accounted for and payments balanced', async () => {
    const rng = seededRng(7);
    let wins = 0;
    for (let n = 0; n < 150; n++) {
      const agents = (['novice', 'skilled', 'master'] as Skill[]).map((s) => createBot(s, rng));
      const { state, result } = await playHand({ dealer: n % 3, roundWind: EAST, minTai: 3, rng, agents });
      const ids = new Set<number>();
      const add = (t: { id: number }) => ids.add(t.id);
      state.wall.forEach(add);
      for (const p of state.players) {
        p.hand.forEach(add);
        p.bonus.forEach(add);
        p.discards.forEach(add);
        p.melds.forEach((m) => m.tiles.forEach(add));
      }
      expect(ids.size).toBe(TOTAL_TILES);
      expect(result.payments.reduce((a, b) => a + b, 0)).toBe(0);
      if (result.winner !== null) {
        wins++;
        expect(result.score!.tai).toBeGreaterThanOrEqual(3);
        const w = state.players[result.winner];
        expect(w.hand.length + w.melds.length * 3).toBe(14);
      }
    }
    expect(wins).toBeGreaterThan(60);
  });
});

describe('claims offered to a player who decides last', () => {
  it('never offers a claim that another player then overrules', async () => {
    const rng = seededRng(11);
    let accepted = 0;
    let overruled = 0;
    for (let n = 0; n < 200; n++) {
      const bots = (['novice', 'skilled', 'master'] as Skill[]).map((s) => createBot(s, rng));
      let pending = false;
      const person: Agent = {
        decidesLast: true,
        chooseTurn: (state, seat, options) => bots[0].chooseTurn(state, seat, options),
        chooseClaim: async (state, seat, options) => {
          const action = await bots[0].chooseClaim(state, seat, options);
          if (action.type !== 'pass') {
            pending = true;
            accepted++;
          }
          return action;
        },
      };
      await playHand({
        dealer: n % 3,
        roundWind: EAST,
        minTai: 3,
        rng,
        agents: [person, bots[1], bots[2]],
        emit: (event) => {
          // The first event after an accepted claim must be that claim or that win.
          const honoured = (event.type === 'claim' && event.seat === 0) || (event.type === 'win' && event.result.winner === 0);
          if (pending && !honoured) overruled++;
          pending = false;
        },
      });
    }
    expect(accepted).toBeGreaterThan(50);
    expect(overruled).toBe(0);
  }, 20000);
});
