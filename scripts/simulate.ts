// Plays many matches between computer players and prints how each skill level does.
import { createBot, type Skill } from '../src/engine/bot';
import { advanceMatch, newMatch, playHand } from '../src/engine/game';
import { EAST, seededRng } from '../src/engine/tiles';

const matches = Number(process.argv[2] ?? 300);
const minTai = Number(process.argv[3] ?? 3);
const lineups: Skill[][] = [
  ['novice', 'skilled', 'master'],
  ['skilled', 'skilled', 'master'],
  ['skilled', 'master', 'master'],
  ['novice', 'novice', 'skilled'],
];

for (const lineup of lineups) {
  const rng = seededRng(20261223);
  const net: Record<string, number> = {};
  const wins: Record<string, number> = {};
  const seats: Record<string, number> = {};
  let hands = 0;
  let draws = 0;
  let taiSum = 0;
  for (let m = 0; m < matches; m++) {
    // Rotate who sits where so seat order does not favour a level.
    const order = lineup.map((_, i) => lineup[(i + m) % 3]);
    const agents = order.map((s) => createBot(s, rng));
    const match = newMatch(1, m % 3);
    while (!match.finished) {
      const { result } = await playHand({ dealer: match.dealer, roundWind: EAST + match.round, minTai, rng, agents });
      hands++;
      if (result.winner === null) draws++;
      else {
        wins[order[result.winner]] = (wins[order[result.winner]] ?? 0) + 1;
        taiSum += result.score!.tai;
      }
      advanceMatch(match, result);
    }
    order.forEach((s, i) => {
      net[s] = (net[s] ?? 0) + match.scores[i] - 2000;
      seats[s] = (seats[s] ?? 0) + 1;
    });
  }
  console.log(`\n${lineup.join(' / ')} — ${matches} matches, ${hands} hands, ${((draws / hands) * 100).toFixed(0)}% drawn, mean winning tai ${(taiSum / (hands - draws)).toFixed(1)}`);
  for (const s of Object.keys(seats)) {
    console.log(`  ${s.padEnd(8)} net per match per seat ${(net[s] / seats[s]).toFixed(1).padStart(8)}   hands won per seat ${(((wins[s] ?? 0) / seats[s]) ).toFixed(2)}`);
  }
}
