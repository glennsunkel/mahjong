// Checks sign-in (test accounts on the development server), saved progress and career mode,
// on a desktop and a phone screen. Plays one whole career game.
// Usage: node scripts/check-career.mjs [folder for pictures] [address]
import { chromium } from 'playwright';
const out = process.argv[2];
const url = process.argv[3] ?? 'http://localhost:5190/';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = false;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failed = true;
};

/** Plays the hand on the table until a result or the given selector shows. */
async function playUntil(page, selector) {
  for (let step = 0; step < 9000; step++) {
    if (await page.$(selector)) return true;
    if (await page.$('[data-act="next"]')) {
      await page.click('[data-act="next"]');
      await page.waitForTimeout(300);
      continue;
    }
    const pick = await page.$('.tile.pick');
    if (pick) await pick.click({ force: true });
    const take = await page.$('.tile.take');
    if (take) await take.click({ force: true });
    const acts = await page.$$('.actions.show .act');
    if (acts.length > 0) {
      const labels = await Promise.all(acts.map((a) => a.innerText()));
      const win = labels.findIndex((l) => /Win/.test(l));
      if (win >= 0) await acts[win].click();
      else if (labels.includes('Pass')) await acts[labels.indexOf('Pass')].click();
      else if (labels.includes('Hint')) {
        await acts[labels.indexOf('Hint')].click();
        const tile = await page.$('.tile.hint');
        if (tile) {
          await tile.click();
          await tile.click();
        }
      }
    }
    await page.waitForTimeout(100);
  }
  return false;
}

for (const [name, viewport] of [['desktop', { width: 1366, height: 768 }], ['phone', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const shot = async (label) => out && (await page.screenshot({ path: `${out}/${name}-${label}.png` }));
  const text = () => page.innerText('.panel');

  await page.goto(url);
  // Progress made before signing in: solitaire level 4 cleared.
  await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.5, muted: true, manualDraw: false, autoBonus: true, solCleared: 4 })));
  await page.reload();
  check(`${name}: first screen offers sign-in`, /Sign in to save your progress/.test(await text()));
  await shot('home');

  // Career mode asks for a sign-in.
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  check(`${name}: career asks for sign-in`, /Sign in/.test(await text()) && !!(await page.$('#sign-email')));
  await page.click('[data-act="go"]');
  check(`${name}: an empty email address is refused`, /Type your email address/.test(await text()));
  await page.fill('#sign-email', `player-${name}@example.com`);
  await page.click('[data-act="go"]');
  await page.waitForSelector('#sign-code:visible');
  await shot('sign-in-code');
  await page.fill('#sign-code', '12');
  await page.click('[data-act="go"]');
  check(`${name}: a short code is refused`, /all the digits/.test(await text()));
  await page.fill('#sign-code', '123456');
  await page.click('[data-act="go"]');
  await page.waitForSelector('.slots');
  check(`${name}: signed in, three empty career slots`, (await page.$$('.slot.empty')).length === 3);

  // Progress from before signing in is in the account now.
  const carried = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^mahjong3\.u\..*\.settings$/.test(k));
    return key ? JSON.parse(localStorage.getItem(key)).solCleared : null;
  });
  check(`${name}: solitaire level from before signing in is carried over`, carried === 4, `level ${carried}`);

  // New career.
  await page.click('[data-new="1"]');
  await page.click('[data-act="create"]');
  check(`${name}: a career needs a name`, !!(await page.$('#career-name.missing')));
  await page.fill('#career-name', 'Glenn');
  await page.click('[data-pick="avatar"][data-value="13"]');
  await page.click('[data-pick="tiles"][data-value="indigo"]');
  await shot('new-career');
  await page.click('[data-act="create"]');
  let t = await text();
  check(`${name}: dashboard shows the starting money and rank`, /\$5,000/.test(t) && /Rookie/.test(t) && /0 reputation/.test(t));
  await shot('dashboard-start');

  // Venues.
  await page.click('[data-act="play"]');
  check(`${name}: the home game and two venues are open, six are locked`, (await page.$$('.venue:not(.locked)')).length === 3 && (await page.$$('.venue.locked')).length === 6);
  await shot('venues');
  await page.click('[data-venue="coffee"]');
  await page.waitForSelector('.plate-name');
  await page.waitForTimeout(1500);
  const plates = await page.$$eval('.plate-name', (els) => els.map((e) => e.textContent));
  check(`${name}: the table shows the career name and the venue regulars`, plates.includes('Glenn') && plates.includes('Ah Seng') && plates.includes('Madam Lim'), plates.join(', '));
  const back = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--back').trim());
  check(`${name}: the chosen tile colour is on the table`, back === '#2a5aa0', back);

  // Leave and come back later.
  await page.click('#btn-menu');
  check(`${name}: the menu is the career game menu`, /Leave the table and settle now/.test(await text()));
  await shot('game-menu');
  await page.click('[data-act="later"]');
  check(`${name}: the dashboard offers the game that was left`, /You left a game at Neighbourhood Coffee Shop/.test(await text()));

  // A reload keeps the sign-in, the career and the game.
  await page.reload();
  check(`${name}: still signed in after a reload`, /Signed in as player-/.test(await text()));
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  await page.click('[data-open="1"]');
  await page.click('[data-act="resume"]');
  await page.waitForTimeout(1200);
  await shot('table');

  // Play the whole game.
  const finished = await playUntil(page, '[data-act="again"]');
  check(`${name}: the game was played to the end`, finished);
  await page.waitForTimeout(600);
  await shot('settlement');
  t = await text();
  check(`${name}: the result shows money, reputation and balance`, /Reputation/.test(t) && /Balance/.test(t), t.split('\n').slice(0, 2).join(' / '));
  const saved = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^mahjong3\.u\..*\.career\.1$/.test(k));
    return JSON.parse(localStorage.getItem(key));
  });
  const ledgerOk = saved.wallet === 5000 + saved.ledger.filter((e) => e.label !== 'Starting money').reduce((sum, e) => sum + e.amount, 0);
  check(`${name}: one game is counted and the balance matches the money history`, saved.stats.games === 1 && saved.active === null && ledgerOk, `balance ${saved.wallet}, hands ${saved.stats.hands}, reputation ${saved.reputation}`);

  await page.click('[data-act="home"]');
  await shot('dashboard-after');
  await page.click('[data-act="stats"]');
  check(`${name}: statistics show the game`, /Games played\s*1/.test(await text()));
  await shot('stats');
  await page.click('[data-act="back"]');
  await page.click('[data-act="ledger"]');
  check(`${name}: money history lists the starting money`, /Starting money/.test(await text()));
  await page.click('[data-act="back"]');

  // The account copy. Changes are sent a moment after they are made.
  await page.waitForTimeout(2200);
  const cloud = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('mahjong3.testcloud.'));
    const docs = JSON.parse(localStorage.getItem(key) ?? '{}');
    return { keys: Object.keys(docs).sort(), games: docs['career.1']?.value?.stats?.games };
  });
  check(`${name}: the career is saved to the account`, cloud.games === 1, cloud.keys.join(', '));

  // Sign out: the career is not shown to a player without an account.
  await page.click('[data-act="back"]');
  await page.click('[data-act="back"]');
  await page.click('[data-act="home"]');
  await page.click('[data-act="account"]');
  await shot('account');
  await page.click('[data-act="out"]');
  await page.waitForSelector('[data-game="three"]');
  check(`${name}: signed out`, /Sign in to save your progress/.test(await text()));
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  check(`${name}: career asks for sign-in again`, !!(await page.$('#sign-email')));

  // Signing in again brings the career back.
  await page.fill('#sign-email', `player-${name}@example.com`);
  await page.click('[data-act="go"]');
  await page.fill('#sign-code', '654321');
  await page.click('[data-act="go"]');
  await page.waitForSelector('.slots');
  check(`${name}: the career is back after signing in again`, /Glenn/.test(await text()) && (await page.$$('.slot.empty')).length === 2);

  check(`${name}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
