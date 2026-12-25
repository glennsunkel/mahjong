import { shanten } from './hand';
import { fixedTaiItems } from './scoring';
import {
  meldKind,
  PLAYERS,
  seatWindOf,
  type Agent,
  type ClaimAction,
  type ClaimOptions,
  type HandState,
  type TurnAction,
  type TurnOptions,
} from './game';
import { JOKER, NORMAL_KINDS, NORTH, countKinds, isDot, isDragon, isHonour, type Rng, type Tile } from './tiles';

import { SKILL_PROFILES, STYLE_PROFILES, type Skill, type SkillProfile, type Style, type StyleProfile } from './personalities';

export { SKILLS, SKILL_LABEL, type Skill, type Style } from './personalities';

/** What one computer player goes by: its skill level and its style. */
interface Mind {
  skill: SkillProfile;
  style: StyleProfile;
}

/** True when an opponent has shown enough sets to be close to winning. */
function threatened(state: HandState, seat: number): boolean {
  return state.players.some((p) => p.seat !== seat && p.melds.length >= 2);
}

/** The style in force now. A style that adapts picks one of two others from the state of the table. */
function styleNow(style: Style, state: HandState, seat: number): StyleProfile {
  const profile = STYLE_PROFILES[style];
  if (!profile.adapts) return profile;
  return STYLE_PROFILES[threatened(state, seat) ? profile.adapts.whenThreatened : profile.adapts.otherwise];
}

/** Copies of each normal kind the seat cannot see: not in its hand, not on the table. */
function unseenCounts(state: HandState, seat: number, countTable: boolean): number[] {
  const unseen = new Array<number>(NORMAL_KINDS).fill(4);
  const see = (t: Tile) => {
    if (t.kind < NORMAL_KINDS) unseen[t.kind]--;
  };
  state.players[seat].hand.forEach(see);
  if (!countTable) return unseen;
  for (const p of state.players) {
    p.discards.forEach(see);
    for (const m of p.melds) if (!m.concealed || p.seat === seat) m.tiles.forEach(see);
  }
  return unseen.map((n) => Math.max(0, n));
}

/** Number of unseen tiles that would bring the hand one step closer. */
function usefulTiles(counts: number[], jokers: number, setsNeeded: number, unseen: number[], current: number): number {
  let total = 0;
  for (let k = 0; k < NORMAL_KINDS; k++) {
    if (unseen[k] === 0) continue;
    counts[k]++;
    if (shanten(counts, jokers, setsNeeded) < current) total += unseen[k];
    counts[k]--;
  }
  return total;
}

function scoringHonour(state: HandState, seat: number, kind: number): number {
  let tai = 0;
  if (isDragon(kind)) tai++;
  if (kind === seatWindOf(state, seat)) tai++;
  if (kind === state.roundWind) tai++;
  if (kind === NORTH) tai++;
  return tai;
}

/** Tai the seat already holds for certain, and tai it keeps only while its hand stays as it is. */
function taiOutlook(state: HandState, seat: number): { sure: number; concealed: boolean; jokerFree: boolean } {
  const p = state.players[seat];
  let sure = fixedTaiItems({ bonus: p.bonus.map((t) => t.kind) }).reduce((s, it) => s + it.tai, 0);
  for (const m of p.melds) {
    if (m.type === 'chow') continue;
    sure += scoringHonour(state, seat, meldKind(m));
    if (m.type === 'kong') sure += m.concealed ? 2 : 1;
  }
  return {
    sure,
    concealed: p.melds.every((m) => m.concealed),
    jokerFree: !p.hand.some((t) => t.kind === JOKER) && !p.melds.some((m) => m.tiles.some((t) => t.kind === JOKER)),
  };
}

/** How risky it is to discard `kind` against an opponent who looks close to winning. */
function danger(state: HandState, seat: number, kind: number, unseen: number[]): number {
  let worst = 0;
  for (const opp of state.players) {
    if (opp.seat === seat) continue;
    const open = opp.melds.length;
    const threat = open >= 3 ? 1 : open === 2 ? 0.6 : state.wall.length < 14 ? 0.35 : 0;
    if (threat === 0) continue;
    let risk: number;
    if (opp.discards.some((t) => t.kind === kind)) risk = 0.15;
    else if (isHonour(kind)) risk = [0.05, 0.35, 0.6, 0.8, 0.8][unseen[kind]];
    else if (unseen[kind] === 0) risk = 0.4;
    else risk = kind === 0 || kind === 8 ? 0.75 : 1;
    worst = Math.max(worst, risk * threat);
  }
  return worst;
}

interface DiscardChoice {
  tile: Tile;
  shanten: number;
  value: number;
}

function rankDiscards(state: HandState, seat: number, mind: Mind, rng: Rng): DiscardChoice[] {
  const { skill, style } = mind;
  const p = state.players[seat];
  const setsNeeded = 4 - p.melds.length;
  const { counts, jokers } = countKinds(p.hand);
  const unseen = unseenCounts(state, seat, skill.countsTable);
  const safety = Math.max(skill.safety, style.safetyFloor) * style.safety;
  const outlook = taiOutlook(state, seat);
  const likelyTai = outlook.sure + (outlook.concealed ? 1 : 0) + (outlook.jokerFree ? 1 : 0);
  const taiShort = Math.max(0, state.minTai - likelyTai);
  const currentBest = shanten(counts, jokers, setsNeeded);

  const choices: DiscardChoice[] = [];
  const seen = new Set<number>();
  for (const tile of p.hand) {
    if (seen.has(tile.kind)) continue;
    seen.add(tile.kind);
    if (tile.kind === JOKER) {
      // A joker is thrown only when nothing else is left.
      choices.push({ tile, shanten: 99, value: -1e9 });
      continue;
    }
    const k = tile.kind;
    counts[k]--;
    const sh = shanten(counts, jokers, setsNeeded);
    let value = -sh * 1000;

    if (skill.efficiency) {
      value += usefulTiles(counts, jokers, setsNeeded, unseen, sh) * 12;
      // Dead honours and edge tiles go first when everything else is equal.
      if (isHonour(k) && counts[k] === 0) value += 6 + (3 - unseen[k]) * 4;
      else if (isDot(k) && (k === 0 || k === 8)) value += 3;
      // When the hand is short of tai, hold on to honours that score.
      const worth = scoringHonour(state, seat, k);
      if (worth > 0 && taiShort > 0) {
        if (counts[k] >= 1) value -= 260 * worth * style.honours;
        else if (unseen[k] >= 2 && state.wall.length > 20) value -= 40 * worth * style.honours;
      }
    }
    if (safety > 0) {
      const risk = danger(state, seat, k, unseen);
      // Speed wins in this game, so safety only decides between discards of similar worth.
      const close = style.safeWhenClose ? (currentBest === 1 ? 90 : 40) : currentBest === 1 ? 40 : 0;
      value -= risk * safety * (currentBest >= 2 ? 150 : close);
    }
    if (skill.noise > 0) value += rng() * skill.noise;
    counts[k]++;
    choices.push({ tile, shanten: sh, value });
  }
  return choices.sort((a, b) => b.value - a.value);
}

function pickDiscard(state: HandState, seat: number, mind: Mind, rng: Rng): Tile {
  const { skill } = mind;
  const ranked = rankDiscards(state, seat, mind, rng);
  if (skill.blunder > 0 && rng() < skill.blunder) {
    const pool = ranked.filter((c) => c.tile.kind !== JOKER);
    if (pool.length > 0) return pool[Math.floor(rng() * pool.length)].tile;
  }
  // Most levels sometimes settle for the second-best discard; a master does not.
  if (skill.secondBest > 0 && ranked.length > 1 && ranked[1].tile.kind !== JOKER && rng() < skill.secondBest) return ranked[1].tile;
  return ranked[0].tile;
}

/** Shanten after claiming: the two or three hand tiles leave, one set fewer is needed, then the best discard. */
function shantenAfterClaim(state: HandState, seat: number, removeKinds: number[]): number {
  const p = state.players[seat];
  const counted = countKinds(p.hand);
  const counts = counted.counts;
  let jokers = counted.jokers;
  for (const k of removeKinds) {
    if (k === JOKER) jokers--;
    else counts[k]--;
  }
  const setsNeeded = 4 - p.melds.length - 1;
  let best = 99;
  for (let k = 0; k < NORMAL_KINDS; k++) {
    if (counts[k] === 0) continue;
    counts[k]--;
    best = Math.min(best, shanten(counts, jokers, setsNeeded));
    counts[k]++;
  }
  return best === 99 ? shanten(counts, Math.max(0, jokers - 1), setsNeeded) : best;
}

export function createBot(skillName: Skill, rng: Rng, styleName: Style = 'balanced'): Agent {
  const skill = SKILL_PROFILES[skillName];
  return {
    chooseTurn(state: HandState, seat: number, options: TurnOptions): TurnAction {
      if (options.canWin) return { type: 'win' };
      // Taking a joker back is always worth it: a joker in the hand can stand for any tile.
      if (options.swaps.length > 0) return { type: 'swap', meld: options.swaps[0].meld, kind: options.swaps[0].kind };
      const p = state.players[seat];
      const style = styleNow(styleName, state, seat);
      if (options.kongs.length > 0) {
        const { counts, jokers } = countKinds(p.hand);
        const setsNeeded = 4 - p.melds.length;
        const before = shanten(counts, jokers, setsNeeded);
        for (const k of options.kongs) {
          if (!skill.carefulClaims || style.kongHappy) return { type: 'kong', kind: k };
          const added = p.melds.some((m) => m.type === 'pong' && meldKind(m) === k);
          if (added) {
            counts[k]--;
            const after = shanten(counts, jokers, setsNeeded);
            counts[k]++;
            // The fourth tile is spare unless it is needed in a chow.
            if (after <= before) return { type: 'kong', kind: k };
          } else {
            counts[k] -= 4;
            const after = shanten(counts, jokers, setsNeeded - 1);
            counts[k] += 4;
            if (after <= before) return { type: 'kong', kind: k };
          }
        }
      }
      return { type: 'discard', tileId: pickDiscard(state, seat, { skill, style }, rng).id };
    },

    chooseClaim(state: HandState, seat: number, options: ClaimOptions): ClaimAction {
      if (options.canWin) return { type: 'win' };
      const p = state.players[seat];
      const kind = options.tile.kind;
      const { counts, jokers } = countKinds(p.hand);
      const setsNeeded = 4 - p.melds.length;
      const before = shanten(counts, jokers, setsNeeded);
      const worth = scoringHonour(state, seat, kind);
      const style = styleNow(styleName, state, seat);

      if (!skill.carefulClaims) {
        if (options.canKong) return { type: 'kong' };
        if (options.canPong && rng() < 0.9) return { type: 'pong' };
        if (style.chows && options.chows.length > 0 && rng() < 0.6) {
          const [a, b] = options.chows[0];
          if (shantenAfterClaim(state, seat, [a.kind, b.kind]) <= before) return { type: 'chow', tileIds: [a.id, b.id] };
        }
        return { type: 'pass' };
      }

      // Opening the hand gives up the concealed-hand tai. Check the hand can still reach the minimum.
      const outlook = taiOutlook(state, seat);
      const taiAfterOpening = outlook.sure + worth + (outlook.jokerFree ? 1 : 0);
      const slack = style.taiHope;
      // A player who likes a closed hand opens it only for a set that scores, or once it is open already.
      const staysClosed = style.claims < 0 && outlook.concealed && worth === 0;
      const taiAllows = taiAfterOpening + slack >= state.minTai;

      if (options.canKong && taiAllows && (!staysClosed || style.kongHappy)) {
        counts[kind] -= 3;
        const after = shanten(counts, jokers, setsNeeded - 1);
        counts[kind] += 3;
        if (after <= before) return { type: 'kong' };
      }
      if (options.canPong && taiAllows && !staysClosed) {
        const after = shantenAfterClaim(state, seat, options.pongTiles.map((t) => t.kind));
        if (after < before || ((worth > 0 || style.claims > 0) && after <= before)) return { type: 'pong' };
      }
      if (style.chows && options.chows.length > 0 && taiAllows && !staysClosed) {
        let bestPair: [Tile, Tile] | null = null;
        // An eager player also takes a chow that keeps the hand level, because it fixes a set.
        let bestAfter = style.claims > 0 ? before + 1 : before;
        for (const [a, b] of options.chows) {
          const after = shantenAfterClaim(state, seat, [a.kind, b.kind]);
          if (after < bestAfter) {
            bestAfter = after;
            bestPair = [a, b];
          }
        }
        if (bestPair) {
          return { type: 'chow', tileIds: [bestPair[0].id, bestPair[1].id] };
        }
      }
      return { type: 'pass' };
    },
  };
}

/** The discard a skilled player would make. Used for the hint button. */
export function suggestDiscard(state: HandState, seat: number, rng: Rng): Tile {
  return pickDiscard(state, seat, { skill: SKILL_PROFILES.master, style: STYLE_PROFILES.balanced }, rng);
}

export const nextSeat = (seat: number) => (seat + 1) % PLAYERS;
