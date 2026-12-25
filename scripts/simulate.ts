// Plays many matches between computer players and prints how each skill level and style does.
// Usage: npx tsx scripts/simulate.ts [matches per line-up] [minimum tai]
import { createBot } from '../src/engine/bot';
import { advanceMatch, newMatch, playHand } from '../src/engine/game';
import { STYLES, personalityLabel, type Personality, type Skill, type Style } from '../src/engine/personalities';
import { EAST, seededRng } from '../src/engine/tiles';

const matches = Number(process.argv[2] ?? 300);
const minTai = Number(process.argv[3] ?? 3);
const p = (skill: Skill, style: Style = 'balanced'): Personality => ({ skill, style });
const only = process.argv[4];
const all: Personality[][] = [
  [p('novice'), p('casual'), p('skilled')],
  [p('casual'), p('skilled'), p('expert')],
  [p('skilled'), p('expert'), p('master')],
  [p('novice'), p('skilled'), p('master')],
  // Each style against two players of the same level with no strong habits.
  ...STYLES.filter((s) => s !== 'balanced').flatMap((s) => [
    [p('skilled', s), p('skilled'), p('skilled')],
    [p('master', s), p('master'), p('master')],
  ]),
];
// A fourth argument of "levels" plays only the line-ups that compare skill levels.
const lineups = only === 'levels' ? all.slice(0, 4) : only === 'styles' ? all.slice(4) : all;

const started = Date.now();
let allHands = 0;
for (const lineup of lineups) {
  const rng = seededRng(20261223);
  const names = lineup.map((l, i) => `${personalityLabel(l)}${lineup.findIndex((o) => personalityLabel(o) === personalityLabel(l)) === i ? '' : ' (other)'}`);
  const net: Record<string, number> = {};
  const wins: Record<string, number> = {};
  const seats: Record<string, number> = {};
  let hands = 0;
  let draws = 0;
  let taiSum = 0;
  for (let m = 0; m < matches; m++) {
    // Rotate who sits where so seat order does not favour a player.
    const order = lineup.map((_, i) => (i + m) % 3);
    const agents = order.map((i) => createBot(lineup[i].skill, rng, lineup[i].style));
    const match = newMatch(1, m % 3);
    while (!match.finished) {
      const { result } = await playHand({ dealer: match.dealer, roundWind: EAST + match.round, minTai, rng, agents });
      hands++;
      if (result.winner === null) draws++;
      else {
        const who = names[order[result.winner]];
        wins[who] = (wins[who] ?? 0) + 1;
        taiSum += result.score!.tai;
      }
      advanceMatch(match, result);
    }
    order.forEach((i, seat) => {
      net[names[i]] = (net[names[i]] ?? 0) + match.scores[seat] - 2000;
      seats[names[i]] = (seats[names[i]] ?? 0) + 1;
    });
  }
  allHands += hands;
  console.log(`\n${lineup.map(personalityLabel).join(' / ')} — ${matches} matches, ${hands} hands, ${((draws / hands) * 100).toFixed(0)}% drawn, mean winning tai ${(taiSum / (hands - draws)).toFixed(1)}`);
  for (const s of Object.keys(seats)) {
    console.log(`  ${s.padEnd(24)} net per match ${(net[s] / seats[s]).toFixed(1).padStart(8)}   hands won per match ${((wins[s] ?? 0) / seats[s]).toFixed(2)}`);
  }
}
console.log(`\n${allHands} hands in ${((Date.now() - started) / 1000).toFixed(1)} s, ${((Date.now() - started) / allHands).toFixed(1)} ms a hand`);
