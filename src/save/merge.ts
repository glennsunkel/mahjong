/**
 * How two copies of one saved item are combined when the same player has played on two devices,
 * or played before signing in. Without a rule here, the copy saved last simply wins.
 */

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {});
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Settings: the newer copy wins, but the solitaire level reached is never lowered. */
export function combineSettings(newer: unknown, older: unknown): unknown {
  const solCleared = Math.max(num(rec(newer).solCleared), num(rec(older).solCleared));
  return { ...rec(newer), solCleared };
}

/** Best solitaire results: the faster time is kept for every layout. */
export function combineBest(newer: unknown, older: unknown): unknown {
  const out: Rec = { ...rec(older), ...rec(newer) };
  for (const [layout, result] of Object.entries(rec(older))) {
    const mine = rec(out[layout]);
    if (num(rec(result).timeMs) > 0 && num(rec(result).timeMs) < num(mine.timeMs)) out[layout] = result;
  }
  return out;
}
