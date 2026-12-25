import { describe, expect, it } from 'vitest';
import { decompose, isComplete, shanten } from '../src/engine/hand';
import { scoreHand, basePoints } from '../src/engine/scoring';
import { advanceMatch, chowOptions, claimOptions, evaluateWin, jokerStandsFor, kongOptions, newMatch, strongestSetClaim, swapOptions, playHand, type Agent, type GameEvent, type HandResult, type HandState } from '../src/engine/game';
import { createBot, type Skill } from '../src/engine/bot';
import { EAST, GREEN, JOKER, NORTH, RED, SOUTH, TOTAL_TILES, WHITE, buildTiles, isBonus, seededRng, type Tile } from '../src/engine/tiles';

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

/** A table where seat 1 holds the given kinds and the wall holds one spare tile. */
const tableWith = (kinds: number[]): HandState => {
  let id = 0;
  const tile = (kind: number): Tile => ({ id: id++, kind });
  const players = [0, 1, 2].map((seat) => ({ seat, hand: seat === 1 ? kinds.map(tile) : [], melds: [], bonus: [], discards: [] }));
  return { players, wall: [tile(0)], dealer: 0, roundWind: EAST, minTai: 3, turn: 0, drawnId: null, lastDiscard: null };
};

describe('joker in a claimed set', () => {
  it('lets one matching tile and a joker claim a pong', () => {
    const state = tableWith([RED, JOKER, 0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, SOUTH]);
    const options = claimOptions(state, 1, { id: 99, kind: RED }, 0);
    expect(options.canPong).toBe(true);
    expect(options.pongTiles.map((t) => t.kind)).toEqual([RED, JOKER]);
    expect(options.canKong).toBe(false);
  });
  it('keeps the joker when two matching tiles are in the hand', () => {
    const state = tableWith([RED, RED, JOKER, 1, 2, 3, 4, 5, 6, 7, 8, EAST, SOUTH]);
    const options = claimOptions(state, 1, { id: 99, kind: RED }, 0);
    expect(options.pongTiles.map((t) => t.kind)).toEqual([RED, RED]);
    // A kong cannot hold a joker.
    expect(options.canKong).toBe(false);
  });
  it('does not claim with jokers alone', () => {
    const state = tableWith([JOKER, JOKER, 0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, SOUTH]);
    expect(claimOptions(state, 1, { id: 99, kind: RED }, 0).canPong).toBe(false);
  });
  it('lets one neighbour tile and a joker claim a chow, offered once', () => {
    const state = tableWith([3, JOKER, EAST, SOUTH]);
    const chows = chowOptions(state.players[1].hand, { id: 99, kind: 4 });
    expect(chows.map((pair) => pair.map((t) => t.kind).sort((a, b) => a - b))).toEqual([[3, JOKER]]);
  });
  it('counts a joker on the table against the no-joker tai', () => {
    const state = tableWith([0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 0]);
    const joker = { id: 200, kind: JOKER };
    state.players[1].melds.push({ type: 'pong', tiles: [{ id: 201, kind: RED }, joker, { id: 202, kind: RED }], concealed: false });
    const score = evaluateWin(state, 1, null, true, false)!;
    const names = score.items.map((it) => it.name);
    expect(names).toContain('Red Dragon set');
    expect(names).not.toContain('No joker');
  });
});

describe('bonus tiles', () => {
  it('puts out every bonus tile in the hand before drawing the replacements', async () => {
    const rng = seededRng(3);
    let checked = 0;
    for (let n = 0; n < 40; n++) {
      const agents = (['skilled', 'skilled', 'skilled'] as Skill[]).map((s) => createBot(s, rng));
      // Replacement tiles that arrived in the current run of draws. Only these may still be bonus tiles in the hand.
      const fresh = new Set<number>();
      await playHand({
        dealer: 0,
        roundWind: EAST,
        minTai: 3,
        rng,
        agents,
        emit: (event: GameEvent, state) => {
          if (event.type === 'bonus') return;
          if (event.type !== 'draw' || !event.replacement) return void fresh.clear();
          const overlooked = state.players[event.seat].hand.filter((t) => isBonus(t.kind) && t.id !== state.drawnId && !fresh.has(t.id));
          expect(overlooked).toEqual([]);
          fresh.add(state.drawnId!);
          checked++;
        },
      });
    }
    expect(checked).toBeGreaterThan(40);
  });
  it('asks the player which bonus tile to put out', async () => {
    const rng = seededRng(5);
    const bots = (['skilled', 'skilled', 'skilled'] as Skill[]).map((s) => createBot(s, rng));
    let asked = 0;
    const person: Agent = { ...bots[0], chooseBonus: (_state, _seat, tiles) => (asked++, tiles[tiles.length - 1].id) };
    for (let n = 0; n < 10; n++) await playHand({ dealer: 0, roundWind: EAST, minTai: 3, rng, agents: [person, bots[1], bots[2]] });
    expect(asked).toBeGreaterThan(5);
  });
});

describe('taking a joker back from a set on the table', () => {
  const withMeld = (hand: number[], type: 'pong' | 'chow', meld: number[]) => {
    const state = tableWith(hand);
    state.players[1].melds.push({ type, tiles: meld.map((kind, i) => ({ id: 300 + i, kind })), concealed: false });
    return state;
  };
  it('offers the swap when the hand holds the tile the joker stands for', () => {
    const state = withMeld([RED, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8], 'pong', [RED, JOKER, RED]);
    expect(swapOptions(state.players[1])).toEqual([{ meld: 0, kind: RED }]);
  });
  it('does not turn a pong that holds a joker into a kong', () => {
    const state = withMeld([RED, 0, 1, 2, 3, 4, 5, 6, 7, 8, 8], 'pong', [RED, JOKER, RED]);
    expect(kongOptions(state.players[1])).toEqual([]);
  });
  it('lets any tile that completes the chow replace its joker', () => {
    const state = withMeld([2, 5, EAST], 'chow', [3, JOKER, 4]);
    expect(jokerStandsFor(state.players[1].melds[0])).toEqual([2, 5]);
    expect(jokerStandsFor({ type: 'chow', tiles: [{ id: 1, kind: 0 }, { id: 2, kind: JOKER }, { id: 3, kind: 2 }], concealed: false })).toEqual([1]);
  });
  it('moves the real tile into the set and the joker into the hand', async () => {
    const rng = seededRng(21);
    let swaps = 0;
    for (let n = 0; n < 120; n++) {
      const agents = (['novice', 'skilled', 'master'] as Skill[]).map((s) => createBot(s, rng));
      let jokersBefore = -1;
      await playHand({
        dealer: n % 3,
        roundWind: EAST,
        minTai: 3,
        rng,
        agents: agents.map((bot, seat) => ({
          ...bot,
          chooseTurn: (state: HandState, s: number, options: Parameters<Agent['chooseTurn']>[2]) => {
            if (options.swaps.length > 0) jokersBefore = state.players[seat].hand.filter((t) => t.kind === JOKER).length;
            return bot.chooseTurn(state, s, options);
          },
        })),
        emit: (event: GameEvent, state) => {
          if (event.type !== 'swap') return;
          swaps++;
          const p = state.players[event.seat];
          expect(p.hand.filter((t) => t.kind === JOKER).length).toBe(jokersBefore + 1);
          expect(p.hand.length + p.melds.length * 3).toBe(14);
        },
      });
    }
    expect(swaps).toBeGreaterThan(3);
  }, 20000);
});

describe('two players can pong the same discard', () => {
  const discard = { id: 99, kind: RED };
  const answerFor = (seat: number, kinds: number[]) => {
    const state = tableWith(kinds);
    return { seat, options: claimOptions(state, 1, discard, 0), action: { type: 'pong' } as const };
  };
  const withJoker = [RED, JOKER, 0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, SOUTH];
  const withPair = [RED, RED, 0, 1, 2, 3, 4, 5, 6, 7, 8, EAST, SOUTH];
  it('gives the tile to the player with two real tiles, even when the joker player is next in turn order', () => {
    expect(strongestSetClaim([answerFor(1, withJoker), answerFor(2, withPair)])?.seat).toBe(2);
    expect(strongestSetClaim([answerFor(1, withPair), answerFor(2, withJoker)])?.seat).toBe(1);
  });
  it('falls back to turn order when both would use a joker', () => {
    expect(strongestSetClaim([answerFor(1, withJoker), answerFor(2, withJoker)])?.seat).toBe(1);
  });
});
