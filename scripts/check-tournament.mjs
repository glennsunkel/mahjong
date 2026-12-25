// Checks tournaments, the world ranking and the trophy cabinet on a desktop and a phone screen.
// Plays the Rookie Cup to its end with test accounts on the development server.
// Usage: node scripts/check-tournament.mjs [folder for pictures] [address]
import { chromium } from 'playwright';
const out = process.argv[2];
const url = process.argv[3] ?? 'http://localhost:5190/';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = false;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failed = true;
};

/** Plays the hand on the table until the given selector shows. */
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
      const call = labels.findIndex((l) => /Pong|Kong/.test(l));
      if (win >= 0) await acts[win].click();
      else if (call >= 0) await acts[call].click();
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

const career = (page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^mahjong3\.u\..*\.career\.1$/.test(k));
    return JSON.parse(localStorage.getItem(key));
  });

for (const [name, viewport] of [['desktop', { width: 1366, height: 768 }], ['phone', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The panel fades in, so a picture waits for it.
  const shot = async (label) => {
    if (!out) return;
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${name}-${label}.png` });
  };
  const text = () => page.innerText('.panel');

  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.5, muted: true, manualDraw: false, autoBonus: true })));
  await page.reload();
  await page.click('[data-game="three"]');

  // Quick-match settings offer the five skill levels.
  await page.click('[data-act="settings"]');
  const settingsText = await text();
  check(`${name}: settings offer five skill levels`, ['Novice', 'Casual', 'Skilled', 'Expert', 'Master'].every((l) => settingsText.includes(l)));
  await shot('settings');
  await page.click('[data-act="done"]');

  await page.click('[data-act="career"]');
  await page.fill('#sign-email', `cup-${name}@example.com`);
  await page.click('[data-act="go"]');
  await page.fill('#sign-code', '123456');
  await page.click('[data-act="go"]');
  await page.waitForSelector('.slots');
  await page.click('[data-new="1"]');
  await page.fill('#career-name', 'Glenn');
  await page.click('[data-act="create"]');
  check(`${name}: the dashboard shows the world ranking place`, /world number 86/.test(await text()));

  // Tournaments: only the Rookie Cup is open.
  await page.click('[data-act="tournaments"]');
  const enter = await page.$$eval('[data-enter]', (els) => els.map((e) => e.dataset.enter));
  let t = await text();
  check(`${name}: only the Rookie Cup can be entered`, enter.join() === 'rookie-cup' && /Win the Rookie Cup to be invited/.test(t), enter.join());
  check(`${name}: prizes are the first prize, half and a quarter`, /prizes \$500, \$250, \$125/.test(t) && /prizes \$4,000,000, \$2,000,000, \$1,000,000/.test(t));
  await shot('tournaments');
  await page.click('[data-enter="rookie-cup"]');
  t = await text();
  check(`${name}: the tournament screen shows the stage and the tables`, /Semi-final · 9 players left/.test(t) && /Your table/i.test(t) && /Other tables/i.test(t));
  check(`${name}: the entry fee was taken`, (await career(page)).wallet === 4900);
  await shot('hub');

  // Sit down, leave, and come back.
  await page.click('[data-act="play"]');
  await page.waitForSelector('.plate-name');
  await page.waitForTimeout(1500);
  const saved = await career(page);
  const plates = await page.$$eval('.plate-name', (els) => els.map((e) => e.textContent));
  check(`${name}: the table shows the player and two tournament players`, plates.includes('Glenn') && plates.length === 3, plates.join(', '));
  check(`${name}: scores are shown as points, not money`, (await page.$$eval('.plate-score', (els) => els.map((e) => e.textContent))).every((s) => /pts/.test(s)));
  await page.click('#btn-menu');
  check(`${name}: the menu offers to withdraw`, /Withdraw from the tournament/.test(await text()));
  await page.click('[data-act="later"]');
  check(`${name}: back at the tournament screen`, /Go back to the table/.test(await text()));
  await page.click('[data-act="play"]');

  // Play tables until the tournament is over for the player.
  let stages = 0;
  for (;;) {
    const done = await playUntil(page, '[data-act="onward"], [data-act="more"]');
    if (!done) break;
    await page.waitForTimeout(500);
    if (await page.$('[data-act="more"]')) break;
    stages++;
    t = await text();
    const advanced = /You go through/i.test(t);
    await shot(`stage-${stages}`);
    check(`${name}: the stage result lists three tables`, (await page.$$('.tables li')).length === 3, t.split('\n')[0]);
    await page.click('[data-act="onward"]');
    if (!advanced) break;
    await page.click('[data-act="play"]');
  }
  await page.waitForSelector('[data-act="more"]');
  await page.waitForTimeout(500);
  await shot('outcome');
  t = await text();
  const after = await career(page);
  check(`${name}: the result shows the final table, prize and ranking`, /Final table/i.test(t) && /Prize/.test(t) && /World ranking/.test(t), t.split('\n')[0]);
  const prizes = after.ledger.filter((e) => /prize/.test(e.label)).reduce((sum, e) => sum + e.amount, 0);
  // Challenges and milestones pay their own rewards. They are in the ledger under their own names.
  const extras = after.ledger.filter((e) => /challenge|Milestone/.test(e.label)).reduce((sum, e) => sum + e.amount, 0);
  check(`${name}: the wallet changed only by the fee, the prize and challenge rewards`, after.wallet === 4900 + prizes + extras && after.tournament === null, `balance ${after.wallet}, prize ${prizes}, rewards ${extras}`);
  check(`${name}: the champion has a title on record`, Object.values(after.people).filter((p) => p.titles === 1).length === (after.trophies['rookie-cup'] ? 0 : 1));
  check(`${name}: the hands were counted`, after.stats.hands > saved.stats.hands && after.stats.tournamentsEntered === 1, `hands ${after.stats.hands}`);

  await page.click('[data-act="home"]');
  await shot('dashboard');
  await page.click('[data-act="rankings"]');
  check(`${name}: the ranking lists the player among 86`, (await page.$$('.ranking li')).length === 87 && !!(await page.$('.ranking li.me')));
  await shot('ranking');
  await page.click('[data-act="back"]');
  await page.click('[data-act="cabinet"]');
  check(`${name}: the cabinet has ten trophies and the achievements`, (await page.$$('.cup')).length === 10 && (await page.$$('.achievements li')).length >= 10);
  await shot('cabinet');
  await page.click('[data-act="back"]');
  await page.click('[data-act="stats"]');
  check(`${name}: statistics show the tournament`, /Entered\s*1/.test(await text()));

  check(`${name}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
