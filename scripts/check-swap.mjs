// Checks "Take back Fei" on the local development server: it puts a pong with a joker on the table for the player,
// leaves the matching tile in the hand, and checks that the button swaps the two.
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:5190/';
const shot = process.argv[3];
const JOKER = 16;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.6, muted: true, manualDraw: false, autoBonus: true })));
await page.reload();
await page.click('[data-game="three"]');
await page.click('[data-act="new"]');
const labels = async () => Promise.all((await page.$$('.actions.show .act')).map((a) => a.innerText()));
const waitForTurn = async () => {
  for (let step = 0; step < 400; step++) {
    const l = await labels();
    if (l.includes('Hint')) return true;
    if (l.includes('Pass')) await (await page.$$('.actions.show .act'))[l.indexOf('Pass')].click();
    if (await page.$('[data-act="next"]')) return false;
    await page.waitForTimeout(150);
  }
  return false;
};

// Runs in the page. Builds the pong: two tiles of the kind and a joker come from wherever they are,
// and three hand tiles take their places, so every tile is still somewhere on the table.
const buildPong = (JOKER) => {
  const state = window.__table.state;
  const me = state.players[0];
  const everywhere = [state.wall, ...state.players.flatMap((p) => [p.discards, ...p.melds.map((m) => m.tiles)]), state.players[1].hand, state.players[2].hand];
  const elsewhere = (kind, skip) => {
    for (const list of everywhere) {
      const tile = list.find((t) => t.kind === kind && !skip.includes(t));
      if (tile) return { list, tile };
    }
    return null;
  };
  for (const keep of me.hand) {
    if (keep.kind >= JOKER) continue;
    const a = elsewhere(keep.kind, []);
    const b = a && elsewhere(keep.kind, [a.tile]);
    const j = elsewhere(JOKER, []);
    if (!a || !b || !j) continue;
    const spare = me.hand.filter((t) => t !== keep && t.kind !== keep.kind && t.kind < JOKER).slice(0, 3);
    if (spare.length < 3) continue;
    [a, b, j].forEach((from, i) => (from.list[from.list.indexOf(from.tile)] = spare[i]));
    for (const t of spare) me.hand.splice(me.hand.indexOf(t), 1);
    me.melds.push({ type: 'pong', tiles: [a.tile, j.tile, b.tile], concealed: false, from: 1 });
    const discard = me.hand.find((t) => t.kind !== keep.kind && t.kind !== JOKER);
    if (!discard) return null;
    window.__table.render(true);
    return { kind: keep.kind, discardId: discard.id, jokerId: j.tile.id };
  }
  return null;
};

// The hand can end before the player's next turn, so try again on a fresh hand a few times.
let offered = false;
let setup = null;
const notes = [];
for (let attempt = 0; attempt < 5 && !offered; attempt++) {
  if (await page.$('[data-act="next"]')) {
    await page.click('[data-act="next"]');
    await page.waitForTimeout(400);
    if (await page.$('[data-act="new"]')) await page.click('[data-act="new"]');
  }
  if (!(await waitForTurn())) {
    notes.push('hand ended before the first turn');
    continue;
  }
  setup = await page.evaluate(buildPong, JOKER);
  if (!setup) {
    notes.push('could not set the table up');
    continue;
  }
  // Discard a tile that is not the matching one, so the next turn starts with the swap on offer.
  const tile = await page.$(`.tile[data-id="${setup.discardId}"]`);
  await tile.click({ force: true });
  await tile.click({ force: true });
  await page.waitForTimeout(1200);
  if (!(await waitForTurn())) {
    notes.push('hand ended before the next turn');
    continue;
  }
  offered = (await labels()).some((l) => /Take back Fei/.test(l));
  if (!offered) notes.push('turn came without the button');
}
if (shot) await page.screenshot({ path: `${shot}-before.png` });

let swapped = false;
let buttonGone = false;
if (offered) {
  const acts = await page.$$('.actions.show .act');
  await acts[(await labels()).findIndex((l) => /Take back Fei/.test(l))].click();
  await page.waitForTimeout(1500);
  swapped = await page.evaluate(
    ({ jokerId, JOKER }) => {
      const me = window.__table.state.players[0];
      return me.hand.some((t) => t.id === jokerId) && me.melds.some((m) => m.tiles.length === 3 && m.tiles.every((t) => t.kind !== JOKER));
    },
    { jokerId: setup.jokerId, JOKER },
  );
  const now = await labels();
  buttonGone = !now.some((l) => /Take back Fei/.test(l)) && now.includes('Hint');
  if (shot) await page.screenshot({ path: `${shot}-after.png` });
}
await browser.close();
console.log(JSON.stringify({ offered, swapped, turnContinuesWithoutButton: buttonGone, pageErrors: errors.length, retries: notes }));
process.exit(offered && swapped && buttonGone && errors.length === 0 ? 0 : 1);
