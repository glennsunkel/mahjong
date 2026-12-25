// Plays Mahjong Solitaire in a headless browser: every layout is dealt and shown, one board is
// solved by its stored solution, and another is played badly to check stuck, shuffle and undo.
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:5190/';
const shots = process.argv[3];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];
const results = {};
const LAYOUTS = ['stones', 'gardens', 'diamond', 'pyramid', 'cross', 'butterfly', 'turtle', 'citadel', 'staircase', 'pagoda', 'fortress', 'greatwall'];

for (const [name, w, h] of [['desktop', 1366, 768], ['phone', 390, 844], ['wide-phone', 844, 390]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: name !== 'desktop' });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  // A headless browser has no sound card, and says so. That is not a fault in the game.
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('AudioContext encountered an error from the audio device') && errors.push(`${name}: ${m.text()}`));
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mahjong3.settings', JSON.stringify({ muted: true, solCleared: 11 }));
  });
  await page.reload();
  await page.waitForSelector('[data-game="solitaire"]');
  if (shots) await page.screenshot({ path: `${shots}/${name}-0-home.png` });
  await page.click('[data-game="solitaire"]');
  if (shots) await page.screenshot({ path: `${shots}/${name}-1-menu.png` });

  const deal = async (id) => {
    if (!(await page.$('[data-layout]'))) {
      if (await page.$('.overlay.open [data-act="new"]')) await page.click('[data-act="new"]');
      else await page.click('[data-btn="new"]');
    }
    await page.click(`[data-layout="${id}"]`);
    await page.waitForTimeout(1500);
  };
  const stats = () =>
    page.evaluate(() => {
      const g = window.__solitaire.game;
      const stage = document.querySelector('.sol-stage').getBoundingClientRect();
      const board = document.querySelector('.sol-board').getBoundingClientRect();
      const tile = document.querySelector('.stile').getBoundingClientRect();
      return {
        tiles: g.remaining,
        shownTiles: Number(document.querySelector('[data-stat="tiles"]').textContent),
        pairs: g.pairs().length,
        shownPairs: Number(document.querySelector('[data-stat="pairs"]').textContent),
        onBoard: document.querySelectorAll('.stile:not(.gone)').length,
        fits: board.left >= stage.left - 1 && board.right <= stage.right + 1 && board.top >= stage.top - 1 && board.bottom <= stage.bottom + 1,
        tileWidth: Math.round(tile.width),
      };
    });

  const perLayout = {};
  for (const id of LAYOUTS) {
    await deal(id);
    perLayout[id] = await stats();
    if (shots) await page.screenshot({ path: `${shots}/${name}-layout-${id}.png` });
    if (id === 'turtle' && name === 'desktop') {
      await page.click('[data-btn="new"]');
      if (shots) await page.screenshot({ path: `${shots}/${name}-2-picker.png` });
      await page.click('[data-act="back"]');
      await page.click('[data-act="resume"]');
    }
  }

  // Select, hint, blocked tile.
  await deal('turtle');
  const firstPair = await page.evaluate(() => window.__solitaire.game.pairs()[0]);
  await page.click(`.stile[data-i="${firstPair[0]}"]`, { force: true });
  const selected = await page.evaluate((i) => document.querySelector(`.stile[data-i="${i}"]`).classList.contains('selected'), firstPair[0]);
  await page.click('[data-btn="hint"]');
  const hinted = await page.$$eval('.stile.hint', (els) => els.length);
  if (shots) await page.screenshot({ path: `${shots}/${name}-3-select-hint.png` });
  const blocked = await page.$('.stile.blocked');
  await blocked.click({ force: true });
  const afterBlocked = (await stats()).tiles;
  // Remove one pair, then undo.
  await page.click(`.stile[data-i="${firstPair[0]}"]`, { force: true });
  await page.click(`.stile[data-i="${firstPair[1]}"]`, { force: true });
  const afterPair = await stats();
  await page.click('[data-btn="undo"]');
  await page.waitForTimeout(700);
  const afterUndo = await stats();

  // Reload: the game in progress can be continued.
  await page.click(`.stile[data-i="${firstPair[0]}"]`, { force: true });
  await page.click(`.stile[data-i="${firstPair[1]}"]`, { force: true });
  await page.reload();
  await page.click('[data-game="solitaire"]');
  const canContinue = !!(await page.$('[data-act="continue"]'));
  if (canContinue) await page.click('[data-act="continue"]');
  const continued = (await stats()).tiles;

  // Play badly until stuck, then shuffle.
  let stuck = null;
  for (let round = 0; round < 12 && !stuck; round++) {
    await deal('turtle');
    for (let step = 0; step < 80; step++) {
      const pair = await page.evaluate(() => window.__solitaire.game.pairs()[0]);
      if (!pair) break;
      await page.click(`.stile[data-i="${pair[0]}"]`, { force: true });
      await page.click(`.stile[data-i="${pair[1]}"]`, { force: true });
    }
    const s = await stats();
    if (s.tiles > 0 && s.pairs === 0) {
      await page.waitForTimeout(600);
      const note = await page.textContent('.sol-note');
      const shuffleOn = await page.isEnabled('[data-btn="shuffle"]');
      if (shots) await page.screenshot({ path: `${shots}/${name}-4-stuck.png` });
      await page.click('[data-btn="shuffle"]');
      await page.waitForTimeout(900);
      const after = await stats();
      stuck = { tiles: s.tiles, note, shuffleOn, pairsAfterShuffle: after.pairs, tilesAfterShuffle: after.tiles, shuffleOffAgain: !(await page.isEnabled('[data-btn="shuffle"]')) };
    }
  }

  // Solve a board with its stored solution and check the win screen.
  await deal('diamond');
  const solution = await page.evaluate(() => window.__solitaire.game.solution);
  for (const [a, b] of solution) {
    await page.click(`.stile[data-i="${a}"]`, { force: true });
    await page.click(`.stile[data-i="${b}"]`, { force: true });
  }
  await page.waitForSelector('.win-stats', { timeout: 5000 }).catch(() => {});
  const won = !!(await page.$('.win-stats'));
  if (shots) await page.screenshot({ path: `${shots}/${name}-5-win.png` });
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('mahjong3.solitaire.best') ?? '{}'));

  // Change game: the three-player menu is still there.
  await page.click('[data-act="pick"]');
  await page.click('[data-act="back"]');
  await page.click('[data-act="home"]');
  await page.click('[data-game="three"]');
  const threeMenu = !!(await page.$('[data-act="rules"]')) && (await page.evaluate(() => document.body.dataset.game)) === 'three';

  results[name] = { perLayout, selected, hinted, afterBlocked, afterPair: afterPair.tiles, afterUndo: afterUndo.tiles, canContinue, continued, stuck, won, bestSaved: 'diamond' in best, threeMenu };
  await page.close();
}
// Progress: a new player has only level 1 open. Clearing it opens level 2.
{
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(`levels: ${e.message}`));
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('mahjong3.settings', JSON.stringify({ muted: true }));
  });
  await page.reload();
  await page.click('[data-game="solitaire"]');
  const playLabel = await page.textContent('[data-act="play"]');
  await page.click('[data-act="new"]');
  const openAtStart = await page.$$eval('[data-layout]:not([disabled])', (els) => els.map((e) => e.dataset.layout));
  const lockedAtStart = await page.$$eval('[data-layout][disabled]', (els) => els.length);
  if (shots) await page.screenshot({ path: `${shots}/levels-1-start.png` });
  await page.click('[data-act="back"]');
  await page.click('[data-act="play"]');
  await page.waitForTimeout(1200);
  const solve = async () => {
    for (const [a, b] of await page.evaluate(() => window.__solitaire.game.solution)) {
      await page.click(`.stile[data-i="${a}"]`, { force: true });
      await page.click(`.stile[data-i="${b}"]`, { force: true });
    }
    await page.waitForSelector('.win-stats', { timeout: 5000 });
  };
  const first = await page.evaluate(() => window.__solitaire.game.layout.id);
  // Only tiles with the same picture may leave together.
  const samePicture = await page.evaluate(() => {
    const g = window.__solitaire.game;
    return g.pairs().every(([a, b]) => document.querySelector(`.stile[data-i="${a}"] svg`).innerHTML === document.querySelector(`.stile[data-i="${b}"] svg`).innerHTML);
  });
  await solve();
  if (shots) await page.screenshot({ path: `${shots}/levels-2-win.png` });
  await page.click('[data-act="next"]');
  await page.waitForTimeout(1200);
  const second = await page.evaluate(() => window.__solitaire.game.layout.id);
  const label = await page.textContent('.sol-label');
  await page.click('[data-btn="new"]');
  const openAfter = await page.$$eval('[data-layout]:not([disabled])', (els) => els.length);
  if (shots) await page.screenshot({ path: `${shots}/levels-3-after.png` });
  results.levels = { playLabel, openAtStart, lockedAtStart, first, samePicture, second, label, openAfter };
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 1));
console.log(JSON.stringify(results.levels));
let ok = errors.length === 0;
const lv = results.levels;
delete results.levels;
ok &&= lv.openAtStart.join() === 'stones' && lv.lockedAtStart === 11 && lv.first === 'stones' && lv.samePicture && lv.second === 'gardens' && lv.openAfter === 2;
for (const r of Object.values(results)) {
  for (const s of Object.values(r.perLayout)) ok &&= s.fits && s.tiles === s.onBoard && s.tiles === s.shownTiles && s.pairs === s.shownPairs && s.pairs > 0;
  ok &&= r.selected && r.hinted === 2 && r.afterBlocked === 144 && r.afterPair === 142 && r.afterUndo === 144 && r.canContinue && r.continued === 142 && r.won && r.bestSaved && r.threeMenu;
  ok &&= !!r.stuck && r.stuck.shuffleOn && r.stuck.pairsAfterShuffle > 0 && r.stuck.tilesAfterShuffle === r.stuck.tiles && r.stuck.shuffleOffAgain;
}
if (errors.length) console.log('Errors:\n' + errors.join('\n'));
console.log(ok ? 'OK' : 'FAILED');
process.exit(ok ? 0 : 1);
