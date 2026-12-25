import { isComplete, type HandSet } from './hand';
import { basePoints, scoreHand, type ScoreResult } from './scoring';
import { EAST, JOKER, buildTiles, countKinds, isBonus, isDot, shuffle, sortTiles, type Rng, type Tile } from './tiles';

export const PLAYERS = 3;

export interface TableMeld {
  type: 'chow' | 'pong' | 'kong';
  tiles: Tile[];
  concealed: boolean;
  /** Seat the claimed tile came from, when it was claimed. */
  from?: number;
  claimedId?: number;
}

export interface PlayerState {
  seat: number;
  hand: Tile[];
  melds: TableMeld[];
  bonus: Tile[];
  discards: Tile[];
}

export interface HandState {
  players: PlayerState[];
  wall: Tile[];
  dealer: number;
  roundWind: number;
  minTai: number;
  turn: number;
  /** Tile the current player has just drawn, shown apart from the hand. */
  drawnId: number | null;
  lastDiscard: { tile: Tile; from: number } | null;
}

export type TurnAction =
  | { type: 'discard'; tileId: number }
  | { type: 'win' }
  | { type: 'kong'; kind: number }
  | { type: 'swap'; meld: number; kind: number };

/** A joker in one of the player's sets on the table that a hand tile of `kind` can replace. */
export interface JokerSwap {
  /** Index of the set in the player's melds. */
  meld: number;
  kind: number;
}

export interface TurnOptions {
  canWin: boolean;
  /** Kinds the player may declare a kong of. */
  kongs: number[];
  /** Jokers on the table the player may take back, by putting the real tile in their place. */
  swaps: JokerSwap[];
}

export type ClaimAction =
  | { type: 'pass' }
  | { type: 'win' }
  | { type: 'pong' }
  | { type: 'kong' }
  | { type: 'chow'; tileIds: [number, number] };

export interface ClaimOptions {
  tile: Tile;
  from: number;
  canWin: boolean;
  canPong: boolean;
  canKong: boolean;
  /** The two hand tiles a pong would use. A joker is used only when a matching tile is missing. Empty when no pong is possible. */
  pongTiles: Tile[];
  /** The three hand tiles a kong would use. Empty when no kong is possible. */
  kongTiles: Tile[];
  /** Each entry is the two hand tiles that complete a chow with the discard. */
  chows: [Tile, Tile][];
}

export interface Agent {
  chooseTurn(state: HandState, seat: number, options: TurnOptions): Promise<TurnAction> | TurnAction;
  chooseClaim(state: HandState, seat: number, options: ClaimOptions): Promise<ClaimAction> | ClaimAction;
  /**
   * Picks which bonus tile in the hand to put out next. When absent, bonus tiles go out by themselves.
   */
  chooseBonus?(state: HandState, seat: number, tiles: Tile[]): Promise<number> | number;
  /**
   * When true, this player is asked about a discard only after the others have answered,
   * and is offered only the claims that would actually succeed.
   */
  decidesLast?: boolean;
}

export type GameEvent =
  | { type: 'deal' }
  | { type: 'bonus'; seat: number; tile: Tile }
  | { type: 'draw'; seat: number; replacement: boolean }
  | { type: 'discard'; seat: number; tile: Tile }
  | { type: 'claim'; seat: number; from: number; call: 'chow' | 'pong' | 'kong' }
  | { type: 'kong'; seat: number; concealed: boolean }
  | { type: 'swap'; seat: number; kind: number }
  | { type: 'win'; result: HandResult }
  | { type: 'exhausted' };

export interface HandResult {
  winner: number | null;
  /** Seat that discarded the winning tile; null for a self-drawn win or a draw. */
  discarder: number | null;
  score: ScoreResult | null;
  /** Points won or lost by each seat. */
  payments: number[];
  winningTileId: number | null;
}

export type EventSink = (event: GameEvent, state: HandState) => Promise<void> | void;

export const seatWindOf = (state: Pick<HandState, 'dealer'>, seat: number) =>
  EAST + ((seat - state.dealer + PLAYERS) % PLAYERS);

/** The tile a set on the table is made of: the lowest tile that is not a joker. */
export function meldKind(m: TableMeld): number {
  return Math.min(...m.tiles.filter((t) => t.kind !== JOKER).map((t) => t.kind));
}

export function meldToSet(m: TableMeld): HandSet {
  const tiles = m.tiles.map((t) => t.kind);
  return { type: m.type, kind: meldKind(m), jokers: tiles.filter((k) => k === JOKER).length, concealed: m.concealed, tiles };
}

/** Scores the seat's hand as a win. `extra` is a discard being claimed for the win. */
export function evaluateWin(
  state: HandState,
  seat: number,
  extra: Tile | null,
  selfDraw: boolean,
  replacement: boolean,
): ScoreResult | null {
  const p = state.players[seat];
  if (extra && (extra.kind === JOKER || isBonus(extra.kind))) return null;
  const tiles = extra ? [...p.hand, extra] : p.hand;
  const { counts, jokers } = countKinds(tiles);
  const setsNeeded = 4 - p.melds.length;
  if (!isComplete(counts, jokers, setsNeeded)) return null;
  return scoreHand({
    counts,
    jokers,
    exposed: p.melds.map(meldToSet),
    bonus: p.bonus.map((t) => t.kind),
    seatWind: seatWindOf(state, seat),
    roundWind: state.roundWind,
    selfDraw,
    replacement,
  });
}

export function kongOptions(p: PlayerState): number[] {
  const { counts } = countKinds(p.hand);
  const kinds: number[] = [];
  counts.forEach((c, k) => {
    if (c === 4) kinds.push(k);
    // A kong cannot hold a joker, so a pong made with a joker cannot grow into a kong.
    else if (c >= 1 && p.melds.some((m) => m.type === 'pong' && meldKind(m) === k && !hasJoker(m))) kinds.push(k);
  });
  return kinds;
}

const hasJoker = (m: TableMeld) => m.tiles.some((t) => t.kind === JOKER);

/** The tiles that could take the place of a joker in the set: the pong's tile, or any tile that completes the chow. */
export function jokerStandsFor(m: TableMeld): number[] {
  if (!hasJoker(m)) return [];
  const real = m.tiles.filter((t) => t.kind !== JOKER).map((t) => t.kind);
  if (m.type !== 'chow') return [meldKind(m)];
  const lo = Math.min(...real);
  const hi = Math.max(...real);
  const kinds: number[] = [];
  for (let k = Math.max(0, hi - 2); k <= Math.min(8, lo + 2); k++) if (!real.includes(k)) kinds.push(k);
  return kinds;
}

/** Jokers in the player's sets on the table that a tile in the hand can replace. */
export function swapOptions(p: PlayerState): JokerSwap[] {
  const out: JokerSwap[] = [];
  p.melds.forEach((m, meld) => {
    for (const kind of jokerStandsFor(m)) if (p.hand.some((t) => t.kind === kind)) out.push({ meld, kind });
  });
  return out;
}

export function chowOptions(hand: Tile[], discard: Tile): [Tile, Tile][] {
  if (!isDot(discard.kind)) return [];
  const find = (k: number) => hand.find((t) => t.kind === k);
  const joker = hand.find((t) => t.kind === JOKER);
  const out: [Tile, Tile][] = [];
  const seen = new Set<string>();
  for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
    const ka = discard.kind + a;
    const kb = discard.kind + b;
    if (ka < 0 || kb > 8) continue;
    // A joker fills one missing tile. At least one of the two hand tiles must be a real tile.
    const x = find(ka);
    const y = find(kb);
    const pair: [Tile, Tile] | null = x && y ? [x, y] : x && joker ? [x, joker] : y && joker ? [joker, y] : null;
    if (!pair) continue;
    const key = pair.map((t) => t.id).sort((m, n) => m - n).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(pair);
  }
  return out;
}

export function claimOptions(state: HandState, seat: number, tile: Tile, from: number): ClaimOptions {
  const p = state.players[seat];
  const claimable = tile.kind !== JOKER && !isBonus(tile.kind);
  const wallLeft = state.wall.length > 0;
  const same = p.hand.filter((t) => t.kind === tile.kind);
  const jokers = p.hand.filter((t) => t.kind === JOKER);
  // A joker can stand in for a missing tile, but at least one matching tile must come from the hand.
  const pick = (n: number) => (claimable && same.length >= 1 && same.length + jokers.length >= n ? [...same, ...jokers].slice(0, n) : []);
  const pongTiles = pick(2);
  // A kong cannot hold a joker: it needs three real matching tiles.
  const kongTiles = claimable && wallLeft && same.length >= 3 ? same.slice(0, 3) : [];
  const score = claimable ? evaluateWin(state, seat, tile, false, false) : null;
  return {
    tile,
    from,
    canWin: !!score && score.tai >= state.minTai,
    canPong: pongTiles.length > 0,
    canKong: kongTiles.length > 0,
    pongTiles,
    kongTiles,
    chows: claimable && seat === (from + 1) % PLAYERS ? chowOptions(p.hand, tile) : [],
  };
}

export interface ClaimAnswer {
  seat: number;
  options: ClaimOptions;
  action: ClaimAction;
}

/**
 * The pong or kong claim that takes the discard, from answers listed in turn order.
 * A player who holds the real matching tiles comes before a player who would use a joker.
 */
export function strongestSetClaim<T extends ClaimAnswer>(answers: T[]): T | undefined {
  let best: T | undefined;
  for (const a of answers) {
    const valid = (a.action.type === 'kong' && a.options.canKong) || (a.action.type === 'pong' && a.options.canPong);
    // More real tiles wins. Turn order decides only between equal claims.
    if (valid && (!best || realTilesUsed(a) > realTilesUsed(best))) best = a;
  }
  return best;
}

/** How many real tiles, not jokers, the answer's pong or kong would take from the hand. */
function realTilesUsed(a: ClaimAnswer): number {
  const tiles = a.action.type === 'kong' ? a.options.kongTiles : a.action.type === 'pong' ? a.options.pongTiles : [];
  return tiles.filter((t) => t.kind !== JOKER).length;
}

export const hasAnyClaim = (o: ClaimOptions) => o.canWin || o.canPong || o.canKong || o.chows.length > 0;

function newHandState(dealer: number, roundWind: number, minTai: number, rng: Rng): HandState {
  const wall = shuffle(buildTiles(), rng);
  const players: PlayerState[] = [];
  for (let s = 0; s < PLAYERS; s++) players.push({ seat: s, hand: [], melds: [], bonus: [], discards: [] });
  return { players, wall, dealer, roundWind, minTai, turn: dealer, drawnId: null, lastDiscard: null };
}

function payments(winner: number, discarder: number | null, tai: number): number[] {
  const base = basePoints(tai);
  const pay = [0, 0, 0];
  for (let s = 0; s < PLAYERS; s++) {
    if (s === winner) continue;
    const amount = discarder === null || discarder === s ? base * 2 : base;
    pay[s] -= amount;
    pay[winner] += amount;
  }
  return pay;
}

export interface HandConfig {
  dealer: number;
  roundWind: number;
  minTai: number;
  rng: Rng;
  agents: Agent[];
  emit?: EventSink;
  /** Called once with the fresh state before the deal, so a screen can attach to it. */
  onState?: (state: HandState) => void;
}

/** Plays one hand from the deal to a win or an empty wall. */
export async function playHand(cfg: HandConfig): Promise<{ state: HandState; result: HandResult }> {
  const state = newHandState(cfg.dealer, cfg.roundWind, cfg.minTai, cfg.rng);
  cfg.onState?.(state);
  const emit = async (e: GameEvent) => {
    if (cfg.emit) await cfg.emit(e, state);
  };
  const { players, wall } = state;

  // Deal 13 tiles each.
  for (let n = 0; n < 13; n++) for (let i = 0; i < PLAYERS; i++) players[(cfg.dealer + i) % PLAYERS].hand.push(wall.pop()!);
  for (const p of players) sortTiles(p.hand);
  await emit({ type: 'deal' });

  /** Shows bonus tiles in the seat's hand and draws replacements. False when the wall ran out. */
  const settleBonus = async (seat: number): Promise<boolean> => {
    const p = players[seat];
    for (;;) {
      // Every bonus tile in the hand goes out first. Then the same number of new tiles is drawn.
      let shown = 0;
      for (;;) {
        const waiting = p.hand.filter((t) => isBonus(t.kind));
        if (waiting.length === 0) break;
        const agent = cfg.agents[seat];
        const wanted = agent.chooseBonus ? await agent.chooseBonus(state, seat, waiting) : waiting[0].id;
        const tile = waiting.find((t) => t.id === wanted) ?? waiting[0];
        p.hand.splice(p.hand.indexOf(tile), 1);
        p.bonus.push(tile);
        if (state.drawnId === tile.id) state.drawnId = null;
        shown++;
        await emit({ type: 'bonus', seat, tile });
      }
      if (shown === 0) return true;
      for (let n = 0; n < shown; n++) {
        const next = wall.shift();
        if (!next) return false;
        p.hand.push(next);
        state.drawnId = next.id;
        await emit({ type: 'draw', seat, replacement: true });
      }
    }
  };

  const exhausted = async () => {
    state.drawnId = null;
    await emit({ type: 'exhausted' });
    return { state, result: { winner: null, discarder: null, score: null, payments: [0, 0, 0], winningTileId: null } };
  };

  const finish = async (winner: number, discarder: number | null, score: ScoreResult, winningTileId: number | null) => {
    const result: HandResult = { winner, discarder, score, payments: payments(winner, discarder, score.tai), winningTileId };
    await emit({ type: 'win', result });
    return { state, result };
  };

  for (let i = 0; i < PLAYERS; i++) {
    const seat = (cfg.dealer + i) % PLAYERS;
    if (!(await settleBonus(seat))) return exhausted();
    state.drawnId = null;
    sortTiles(players[seat].hand);
  }

  let seat = cfg.dealer;
  let needDraw = true;
  let replacement = false;
  let mayWin = true;

  for (;;) {
    state.turn = seat;
    const p = players[seat];

    if (needDraw) {
      const tile = wall.pop();
      if (!tile) return exhausted();
      p.hand.push(tile);
      state.drawnId = tile.id;
      await emit({ type: 'draw', seat, replacement });
      const hadBonus = isBonus(tile.kind);
      if (!(await settleBonus(seat))) return exhausted();
      if (hadBonus) replacement = true;
    }

    // The player acts until a tile is discarded.
    let discard: Tile | null = null;
    while (!discard) {
      const score = mayWin ? evaluateWin(state, seat, null, true, replacement) : null;
      const options: TurnOptions = {
        canWin: !!score && score.tai >= state.minTai,
        kongs: wall.length > 0 ? kongOptions(p) : [],
        swaps: swapOptions(p),
      };
      const action = await cfg.agents[seat].chooseTurn(state, seat, options);

      if (action.type === 'win' && options.canWin && score) {
        return finish(seat, null, score, state.drawnId);
      }

      if (action.type === 'swap') {
        const swap = options.swaps.find((s) => s.meld === action.meld && s.kind === action.kind);
        if (swap) {
          // The real tile goes into the set and the joker comes back to the hand.
          const set = p.melds[swap.meld];
          const real = p.hand.find((t) => t.kind === swap.kind)!;
          const at = set.tiles.findIndex((t) => t.kind === JOKER);
          const joker = set.tiles[at];
          set.tiles[at] = real;
          p.hand[p.hand.indexOf(real)] = joker;
          if (set.type === 'chow') sortTiles(set.tiles);
          if (state.drawnId === real.id) state.drawnId = null;
          sortTiles(p.hand);
          await emit({ type: 'swap', seat, kind: swap.kind });
          continue;
        }
      }

      if (action.type === 'kong' && options.kongs.includes(action.kind)) {
        const k = action.kind;
        const added = p.melds.find((m) => m.type === 'pong' && meldKind(m) === k && !hasJoker(m));
        if (added) {
          const idx = p.hand.findIndex((t) => t.kind === k);
          added.tiles.push(...p.hand.splice(idx, 1));
          added.type = 'kong';
        } else {
          const four = p.hand.filter((t) => t.kind === k);
          p.hand = p.hand.filter((t) => t.kind !== k);
          p.melds.push({ type: 'kong', tiles: four, concealed: true });
        }
        state.drawnId = null;
        sortTiles(p.hand);
        await emit({ type: 'kong', seat, concealed: !added });
        const next = wall.shift();
        if (!next) return exhausted();
        p.hand.push(next);
        state.drawnId = next.id;
        replacement = true;
        mayWin = true;
        await emit({ type: 'draw', seat, replacement: true });
        if (!(await settleBonus(seat))) return exhausted();
        continue;
      }

      const wanted = action.type === 'discard' ? p.hand.findIndex((t) => t.id === action.tileId) : -1;
      // An invalid choice falls back to the newest tile so the hand can never stall.
      const idx = wanted >= 0 ? wanted : p.hand.length - 1;
      [discard] = p.hand.splice(idx, 1);
    }

    sortTiles(p.hand);
    p.discards.push(discard);
    state.drawnId = null;
    state.lastDiscard = { tile: discard, from: seat };
    replacement = false;
    await emit({ type: 'discard', seat, tile: discard });

    // Other players may claim the discard.
    const others = [1, 2].map((d) => (seat + d) % PLAYERS);
    const offers = others.map((s) => ({ seat: s, options: claimOptions(state, s, discard!, seat) }));
    // Win beats pong and kong, which beat chow. Between two wins, the player next in turn order has it.
    const rank = (a: ClaimAction) => (a.type === 'win' ? 3 : a.type === 'pong' || a.type === 'kong' ? 2 : a.type === 'chow' ? 1 : 0);
    type Answer = (typeof offers)[number] & { action: ClaimAction };
    const answers: Answer[] = [];
    const ask = async (o: (typeof offers)[number], options: ClaimOptions) => {
      const action: ClaimAction = hasAnyClaim(options) ? await cfg.agents[o.seat].chooseClaim(state, o.seat, options) : { type: 'pass' };
      answers.push({ ...o, options, action });
    };
    for (const o of offers.filter((x) => !cfg.agents[x.seat].decidesLast)) await ask(o, o.options);
    for (const o of offers.filter((x) => cfg.agents[x.seat].decidesLast)) {
      // Offer only what the answers so far cannot overrule.
      const best = Math.max(0, ...answers.map((a) => rank(a.action)));
      const earlierWin = answers.some((a) => a.action.type === 'win' && others.indexOf(a.seat) < others.indexOf(o.seat));
      // A pong or kong stays on offer when it would beat the set claim already made:
      // more real tiles, or the same number and earlier in turn order.
      const rival = best === 2 ? strongestSetClaim(answers) : undefined;
      const earlier = (a: ClaimAnswer) => others.indexOf(o.seat) < others.indexOf(a.seat);
      const beats = (tiles: Tile[]) => {
        if (best === 3) return false;
        if (!rival) return true;
        const real = tiles.filter((t) => t.kind !== JOKER).length;
        return real > realTilesUsed(rival) || (real === realTilesUsed(rival) && earlier(rival));
      };
      const pongOk = o.options.canPong && beats(o.options.pongTiles);
      const kongOk = o.options.canKong && beats(o.options.kongTiles);
      await ask(o, {
        ...o.options,
        canWin: o.options.canWin && !earlierWin,
        canPong: pongOk,
        canKong: kongOk,
        pongTiles: pongOk ? o.options.pongTiles : [],
        kongTiles: kongOk ? o.options.kongTiles : [],
        chows: best < 2 ? o.options.chows : [],
      });
    }
    answers.sort((a, b) => others.indexOf(a.seat) - others.indexOf(b.seat));

    const winner = answers.find((a) => a.action.type === 'win' && a.options.canWin);
    if (winner) {
      const score = evaluateWin(state, winner.seat, discard, false, false)!;
      p.discards.pop();
      players[winner.seat].hand.push(discard);
      state.drawnId = discard.id;
      return finish(winner.seat, seat, score, discard.id);
    }

    const triple = strongestSetClaim(answers);
    const chow = answers.find((a) => a.action.type === 'chow' && a.options.chows.length > 0);
    const claim = triple ?? chow;

    if (!claim) {
      seat = (seat + 1) % PLAYERS;
      needDraw = true;
      mayWin = true;
      continue;
    }

    const c = players[claim.seat];
    p.discards.pop();
    state.lastDiscard = null;
    const take = (ids: number[]) => {
      const taken = c.hand.filter((t) => ids.includes(t.id));
      c.hand = c.hand.filter((t) => !ids.includes(t.id));
      return taken;
    };

    if (claim.action.type === 'chow') {
      const wantedIds = claim.action.tileIds;
      const valid = claim.options.chows.find((pair) => pair.every((t) => wantedIds.includes(t.id))) ?? claim.options.chows[0];
      const tiles = sortTiles([...take(valid.map((t) => t.id)), discard]);
      c.melds.push({ type: 'chow', tiles, concealed: false, from: seat, claimedId: discard.id });
      await emit({ type: 'claim', seat: claim.seat, from: seat, call: 'chow' });
    } else {
      const isKong = claim.action.type === 'kong';
      const ids = (isKong ? claim.options.kongTiles : claim.options.pongTiles).map((t) => t.id);
      const tiles = [...take(ids), discard];
      c.melds.push({ type: isKong ? 'kong' : 'pong', tiles, concealed: false, from: seat, claimedId: discard.id });
      await emit({ type: 'claim', seat: claim.seat, from: seat, call: isKong ? 'kong' : 'pong' });
      if (isKong) {
        const next = wall.shift();
        if (!next) return exhausted();
        c.hand.push(next);
        state.drawnId = next.id;
        state.turn = claim.seat;
        await emit({ type: 'draw', seat: claim.seat, replacement: true });
        if (!(await settleBonus(claim.seat))) return exhausted();
        seat = claim.seat;
        needDraw = false;
        replacement = true;
        mayWin = true;
        continue;
      }
    }

    seat = claim.seat;
    needDraw = false;
    replacement = false;
    mayWin = false;
  }
}

/** Running totals for a match of several hands. */
export interface MatchState {
  scores: number[];
  dealer: number;
  /** 0 = East round, 1 = South, 2 = West. */
  round: number;
  /** How many times the deal has passed on inside this round. */
  dealsPassed: number;
  handNumber: number;
  /** Hands the current dealer has kept the deal for. */
  dealerStreak: number;
  rounds: number;
  finished: boolean;
}

export const START_POINTS = 2000;

export function newMatch(rounds: number, firstDealer = 0): MatchState {
  return { scores: [START_POINTS, START_POINTS, START_POINTS], dealer: firstDealer, round: 0, dealsPassed: 0, handNumber: 1, dealerStreak: 0, rounds, finished: false };
}

/** Applies a hand result: pays out, then keeps or passes the deal. */
export function advanceMatch(match: MatchState, result: HandResult): void {
  result.payments.forEach((p, s) => (match.scores[s] += p));
  match.handNumber++;
  const dealerKeeps = result.winner === null || result.winner === match.dealer;
  // A dealer keeps the deal at most three hands in a row, so a round always ends.
  if (dealerKeeps && match.dealerStreak < 2) {
    match.dealerStreak++;
    return;
  }
  match.dealerStreak = 0;
  match.dealer = (match.dealer + 1) % PLAYERS;
  match.dealsPassed++;
  if (match.dealsPassed === PLAYERS) {
    match.dealsPassed = 0;
    match.round++;
    if (match.round >= match.rounds) match.finished = true;
  }
}
