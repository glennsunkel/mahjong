/** Plays a table of three computer players with the real engine, without showing it. */
import { createBot } from '../engine/bot';
import { START_POINTS, advanceMatch, newMatch, playHand } from '../engine/game';
import { EAST, type Rng } from '../engine/tiles';
import type { TableSim } from './tournament';

/**
 * `breathe` is called between hands, so a page can stay responsive while many tables are played.
 */
export function makeTableSim(rng: Rng, minTai: number, breathe: () => Promise<void> = async () => {}): TableSim {
  return async (players, rounds) => {
    const agents = players.map((p) => createBot(p.skill, rng, p.style));
    const match = newMatch(rounds, Math.floor(rng() * 3));
    while (!match.finished) {
      const { result } = await playHand({ dealer: match.dealer, roundWind: EAST + match.round, minTai, rng, agents });
      advanceMatch(match, result);
      await breathe();
    }
    return match.scores.map((s) => s - START_POINTS);
  };
}
