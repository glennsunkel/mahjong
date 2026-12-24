import { decompose, type HandSet } from './hand';
import { NORTH, bonusGroup, bonusGroupName, isBonus, isDot, isDragon, isHonour, kindName } from './tiles';

export const LIMIT_TAI = 10;

export interface TaiItem {
  name: string;
  tai: number;
  /** The tiles that earned this tai. Absent when the whole hand earned it. */
  tiles?: number[];
}

export interface ScoreInput {
  /** Concealed normal-kind counts, including the winning tile. */
  counts: number[];
  jokers: number;
  /** Sets already laid on the table. */
  exposed: HandSet[];
  /** Kinds of the bonus tiles the player has shown. */
  bonus: number[];
  seatWind: number;
  roundWind: number;
  selfDraw: boolean;
  /** The winning tile was a replacement for a kong or a bonus tile. */
  replacement: boolean;
}

export interface ScoreResult {
  tai: number;
  /** Tai before the limit is applied. */
  rawTai: number;
  items: TaiItem[];
  sets: HandSet[];
}

/** Tai that do not depend on how the concealed tiles are split. */
export function fixedTaiItems(input: Pick<ScoreInput, 'bonus'>): TaiItem[] {
  const items: TaiItem[] = [];
  const bonus = input.bonus.filter(isBonus);
  if (bonus.length > 0) items.push({ name: `Bonus tiles × ${bonus.length}`, tai: bonus.length, tiles: bonus.slice().sort((a, b) => a - b) });
  const perGroup = [0, 0, 0, 0];
  for (const k of bonus) perGroup[bonusGroup(k)]++;
  perGroup.forEach((n, g) => {
    if (n === 4) items.push({ name: `Complete ${bonusGroupName(g)} group`, tai: 1, tiles: bonus.filter((k) => bonusGroup(k) === g).sort((a, b) => a - b) });
  });
  return items;
}

function scoreSplit(input: ScoreInput, concealedSets: HandSet[]): { rawTai: number; items: TaiItem[] } {
  const sets = [...input.exposed, ...concealedSets];
  const groups = sets.filter((s) => s.type !== 'pair');
  const pair = sets.find((s) => s.type === 'pair');
  const items: TaiItem[] = fixedTaiItems(input);
  const limit = (name: string) => ({ rawTai: LIMIT_TAI, items: [{ name, tai: LIMIT_TAI }] });

  const isTriple = (s: HandSet) => s.type === 'pong' || s.type === 'kong';
  const dragonTriples = groups.filter((s) => isTriple(s) && isDragon(s.kind));

  // Jokers in sets on the table count as well as jokers in the hand.
  const jokers = input.jokers + input.exposed.reduce((n, s) => n + s.jokers, 0);
  if (jokers === 4) return limit('Four jokers');
  if (dragonTriples.length === 3) return limit('Big three dragons');
  if (sets.every((s) => s.kind === -1 || isHonour(s.kind))) return limit('All honours');

  for (const s of groups) {
    if (!isTriple(s)) continue;
    if (isDragon(s.kind)) items.push({ name: `${kindName(s.kind)} set`, tai: 1, tiles: s.tiles });
    if (s.kind === input.seatWind) items.push({ name: `Seat wind (${kindName(s.kind)})`, tai: 1, tiles: s.tiles });
    if (s.kind === input.roundWind) items.push({ name: `Round wind (${kindName(s.kind)})`, tai: 1, tiles: s.tiles });
    if (s.kind === NORTH) items.push({ name: 'North set', tai: 1, tiles: s.tiles });
    if (s.type === 'kong') items.push(s.concealed ? { name: 'Concealed kong', tai: 2, tiles: s.tiles } : { name: 'Exposed kong', tai: 1, tiles: s.tiles });
  }

  if (input.selfDraw) items.push({ name: 'Self-drawn win', tai: 1 });
  if (input.exposed.every((s) => s.concealed)) items.push({ name: 'Concealed hand', tai: 1 });
  if (jokers === 0) items.push({ name: 'No joker', tai: 1 });
  if (input.replacement) items.push({ name: 'Win on a replacement tile', tai: 1 });

  if (groups.every((s) => s.type === 'chow')) items.push({ name: 'All chows', tai: 1 });
  if (groups.every(isTriple)) items.push({ name: 'All pongs', tai: 2 });
  if (dragonTriples.length === 2 && pair && isDragon(pair.kind)) items.push({ name: 'Small three dragons', tai: 3 });
  if (sets.every((s) => s.kind === -1 || isDot(s.kind))) items.push({ name: 'All dots', tai: 4 });

  return { rawTai: items.reduce((sum, it) => sum + it.tai, 0), items };
}

/** Best-scoring reading of a complete hand, or null when the tiles do not form a hand. */
export function scoreHand(input: ScoreInput): ScoreResult | null {
  const setsNeeded = 4 - input.exposed.length;
  const splits = decompose(input.counts, input.jokers, setsNeeded);
  let best: ScoreResult | null = null;
  for (const split of splits) {
    const { rawTai, items } = scoreSplit(input, split);
    if (!best || rawTai > best.rawTai) {
      best = { tai: Math.min(LIMIT_TAI, rawTai), rawTai, items, sets: [...input.exposed, ...split] };
      if (rawTai >= LIMIT_TAI) break;
    }
  }
  return best;
}

/** Points one payer owes for a hand of `tai`, before the discarder or self-draw doubling. */
export function basePoints(tai: number): number {
  return 2 ** (Math.min(LIMIT_TAI, Math.max(1, tai)) - 1);
}
