// Checks career phase 5 on a desktop and a phone screen: the player's club, club tournaments, legends,
// the Hall of Fame and title defences.
// Usage: node scripts/check-endgame.mjs [folder for pictures] [address]
import { chromium } from 'playwright';
const out = process.argv[2];
const url = process.argv[3] ?? 'http://localhost:5190/';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = false;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  if (!ok) failed = true;
};

for (const [name, viewport] of [['desktop', { width: 1366, height: 768 }], ['phone', { width: 390, height: 844 }]]) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const shot = async (label) => {
    await page.waitForTimeout(700);
    if (out) await page.screenshot({ path: `${out}/endgame-${name}-${label}.png` });
  };
  const text = () => page.innerText('.panel');
  const fits = () => page.$eval('.panel', (p) => p.scrollWidth <= p.clientWidth + 1);
  const open = async (act) => {
    await page.click(`[data-act="${act}"]`);
    await page.waitForTimeout(150);
  };
  const toCareer = async () => {
    await page.click('[data-game="three"]');
    await page.click('[data-act="career"]');
    await page.click('[data-open="1"]');
  };
  /** Changes the saved career and loads it again. */
  const edit = async (change) => {
    await page.evaluate((body) => {
      const key = Object.keys(localStorage).find((k) => /^mahjong3\.u\..*\.career\.1$/.test(k));
      const c = JSON.parse(localStorage.getItem(key));
      new Function('c', body)(c);
      localStorage.setItem(key, JSON.stringify(c));
    }, change);
    await page.reload();
    await toCareer();
  };

  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.5, muted: true, manualDraw: false, autoBonus: true })));
  await page.reload();
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  await page.fill('#sign-email', `endgame-${name}@example.com`);
  await page.click('[data-act="go"]');
  await page.waitForSelector('#sign-code:visible');
  await page.fill('#sign-code', '123456');
  await page.click('[data-act="go"]');
  await page.waitForSelector('.slots');
  await page.click('[data-new="1"]');
  await page.fill('#career-name', 'Glenn');
  await page.click('[data-act="create"]');

  // Dashboard and the locked screens of a new career.
  let t = await text();
  check(`${name}: the dashboard offers the three new screens`, (await Promise.all(['club', 'legends', 'hall'].map((a) => page.$(`[data-act="${a}"]`)))).every(Boolean));
  check(`${name}: nothing is listed as not built`, !/Not built yet/i.test(t));
  await open('club');
  t = await text();
  check(`${name}: a new career cannot buy a club and is told why`, /Professional/.test(t) && !(await page.$('[data-act="buy"]')));
  check(`${name}: the three kinds of club are shown`, /Back-street club/i.test(t) && /City club/i.test(t) && /Grand club/i.test(t));
  await shot('club-locked');
  await open('back');
  await open('legends');
  t = await text();
  check(`${name}: five legends are listed and none accepts a match yet`, (await page.$$('[data-legend]')).length === 5 && (await page.$$('[data-enter]')).length === 0);
  check(`${name}: a legend says what the player must do first`, /Win the National Open/.test(await page.innerText('[data-legend="lg1"]')));
  check(`${name}: the legends screen fits`, await fits());
  await shot('legends-locked');
  await open('back');
  await open('hall');
  t = await text();
  check(`${name}: the Hall of Fame lists ten milestones, none complete`, (await page.$$('[data-list="hall"] li')).length === 10 && /0 of 10/.test(t));
  check(`${name}: the Hall of Fame shows career records`, /Titles defended/i.test(t) && /Legends defeated/i.test(t));
  check(`${name}: the Hall of Fame fits`, await fits());
  await shot('hall');
  await open('back');

  // Buying and building a club.
  await edit('c.reputation = 3000; c.wallet = 5000000;');
  await open('club');
  check(`${name}: a Professional with the money can buy`, !!(await page.$('[data-act="buy"]')));
  await page.fill('#club-name', 'The Jade Room');
  await open('buy');
  t = await text();
  check(`${name}: the club is bought and named`, /The Jade Room/i.test(t) && /Back-street club/i.test(t) && /★☆☆☆☆/.test(t));
  check(`${name}: it starts with two tables of four`, /Tables: 2 of 4/i.test(t));
  check(`${name}: a tournament needs more tables`, !(await page.$('[data-host="9"]')));
  await page.click('[data-do="table"]');
  await page.waitForTimeout(150);
  t = await text();
  check(`${name}: a table is added`, /Tables: 3 of 4/i.test(t) && /A new table is in/.test(t));
  await page.click('[data-do="hire:host"]');
  await page.waitForTimeout(150);
  await page.click('[data-do="renovate"]');
  await page.waitForTimeout(150);
  t = await text();
  check(`${name}: staff are hired and the renovation is done`, /Hired/i.test(t) && /The renovation is finished/.test(t));
  check(`${name}: the club earns each day`, /for each day of the season/.test(t));
  await page.fill('#club-name', 'Dragon Gate');
  await page.click('[data-do="rename"]');
  await page.waitForTimeout(150);
  check(`${name}: the club is renamed`, /Dragon Gate/i.test(await page.innerText('.panel h2')));
  check(`${name}: the club screen fits`, await fits());
  await shot('club');
  await open('back');
  await open('ledger');
  check(`${name}: the club is in the ledger`, /Club: Back-street club/.test(await text()));
  await open('back');

  // The till.
  await edit('c.club.till = 9000;');
  check(`${name}: the dashboard says there is money in the till`, /Dragon Gate has \$9,000 in the till/.test(await page.innerText('[data-club-line]')));
  await open('club');
  await page.click('[data-do="collect"]');
  await page.waitForTimeout(150);
  t = await text();
  check(`${name}: the takings are collected`, /You collected \$9,000/.test(t) && /\$0/.test(await page.innerText('[data-till]')));

  // A club tournament.
  check(`${name}: the nine-player open can be hosted with three tables`, !!(await page.$('[data-host="9"]')) && !(await page.$('[data-host="27"]')));
  check(`${name}: the open carries the club's name`, /Dragon Gate Open/i.test(await page.innerText('[data-open="9"]')));
  await page.click('[data-host="9"]');
  await page.waitForTimeout(200);
  t = await text();
  check(`${name}: hosting leads to the tournament's tables`, /Dragon Gate Open/i.test(t) && /Sit down/i.test(t));
  await shot('club-open');
  await open('withdraw');
  check(`${name}: withdrawing names the hosting cost`, /hosting cost/.test(await text()));
  await open('stay');
  await edit('c.tournament = null;');
  await open('ledger');
  check(`${name}: the hosting cost is in the ledger`, /Dragon Gate Open hosting cost/.test(await text()));
  await open('back');

  // A private game.
  await open('club');
  await page.click('[data-do="play"]');
  await page.waitForSelector('.plate-name');
  const plates = await page.$$eval('.plate-name', (els) => els.map((e) => e.textContent));
  check(`${name}: a private game starts at the club's table`, plates.length === 3, plates.join(', '));
  await shot('club-game');
  await page.reload();
  await toCareer();
  await edit('c.active = null;');

  // Legends.
  await edit("c.trophies['national-open'] = { wins: 1, firstAt: 1 }; c.wallet = 5000000;");
  await open('legends');
  check(`${name}: The Abbot accepts a match after the National Open`, !!(await page.$('[data-enter="legend:lg1"]')) && (await page.$$('[data-enter]')).length === 1);
  await page.click('[data-enter="legend:lg1"]');
  await page.waitForTimeout(200);
  t = await text();
  check(`${name}: the match is at a table with the legend`, /A match with The Abbot/i.test(t));
  await shot('legend-match');
  await edit("c.tournament = null; c.legendWins = { lg1: 1 }; c.people.lg1 = { games: 1, ahead: 1, earnings: 0, titles: 0, tournaments: 0 };");
  await open('legends');
  check(`${name}: a defeated legend is marked`, /Defeated once in 1 match/i.test(await page.innerText('[data-legend="lg1"]')));
  await shot('legends');
  await open('back');

  // Title defences.
  await edit("c.trophies['rookie-cup'] = { wins: 1, firstAt: 1 }; c.held = { 'rookie-cup': { since: 0, last: 0, defences: 1 } };");
  await open('tournaments');
  t = await text();
  check(`${name}: the champion is asked to defend and enters free`, /You hold this title\. Win it this season to defend it/.test(t) && /No entry fee for the defending champion/.test(t));
  await shot('defence');
  await open('back');
  await open('hall');
  t = await text();
  check(`${name}: the Hall of Fame lists the title held`, /Rookie Cup/.test(t) && /to defend this season/i.test(t));
  check(`${name}: one legend is counted`, /1 of 5/.test(t));
  await open('back');

  // The end of the season: takings are paid and an undefended title is lost.
  await edit('c.season.day = 40; c.club.till = 5000;');
  await open('calendar');
  for (let n = 0; n < 8 && (await page.$eval('.panel', (p) => p.dataset.screen)) !== 'season-review'; n++) await open('rest');
  t = await text();
  check(`${name}: the season review pays the club's takings`, !!(await page.$('[data-takings]')));
  check(`${name}: the season review names the title that was lost`, /Rookie Cup/.test(await page.innerText('[data-lost]').catch(() => '')));
  await shot('review');
  await open('on');
  await open('tournaments');
  check(`${name}: the title is no longer held`, !(await page.$('[data-held]')));
  await open('back');

  check(`${name}: no script errors`, errors.length === 0, errors.join(' | '));
  await context.close();
}
await browser.close();
console.log(failed ? 'Some checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
