// Checks career phase 4 on a desktop and a phone screen: season calendar, world map and destinations,
// challenges, rivals, sponsors, and the end of a season.
// Usage: node scripts/check-depth.mjs [folder for pictures] [address]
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
    if (out) await page.screenshot({ path: `${out}/depth-${name}-${label}.png` });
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
  await page.fill('#sign-email', `depth-${name}@example.com`);
  await page.click('[data-act="go"]');
  await page.waitForSelector('#sign-code:visible');
  await page.fill('#sign-code', '123456');
  await page.click('[data-act="go"]');
  await page.waitForSelector('.slots');
  await page.click('[data-new="1"]');
  await page.fill('#career-name', 'Glenn');
  await page.click('[data-act="create"]');

  // Dashboard.
  let t = await text();
  check(`${name}: the dashboard shows the season and the day`, /Season 1 · day 1 of 40/.test(t) && /next event on day 3/.test(t));
  check(`${name}: the dashboard offers the five new screens`, (await Promise.all(['calendar', 'map', 'challenges', 'rivals', 'sponsors'].map((a) => page.$(`[data-act="${a}"]`)))).every(Boolean));
  check(`${name}: the dashboard fits the screen`, await fits());
  await shot('dashboard');

  // Calendar.
  await open('calendar');
  t = await text();
  check(`${name}: the calendar lists the fourteen events`, (await page.$$('[data-event]')).length === 14);
  check(`${name}: the first city event is coming`, /Starts on day 3/.test(await page.innerText('[data-event="city-sg"]')));
  check(`${name}: an event of a locked destination says why`, /Opens at the rank Amateur/.test(await page.innerText('[data-event="city-kl"]')));
  check(`${name}: an invitational asks for reputation`, /Invitations go to players with 300 reputation/.test(await page.innerText('[data-event="lantern-invitational"]')));
  check(`${name}: the calendar fits the screen`, await fits());
  await shot('calendar');
  await open('rest');
  t = await text();
  check(`${name}: resting moves to the day of the next event`, /Day 3 of 40/.test(t));
  check(`${name}: the event can be entered now`, !!(await page.$('[data-enter="city-sg"]')) && /Open until day 8/.test(await page.innerText('[data-event="city-sg"]')));

  // A city event, entered and given up.
  await page.click('[data-enter="city-sg"]');
  t = await text();
  check(`${name}: the event opens as a tournament of local players`, /Lion City Cup/.test(t) && /Singapore/i.test(t) && /9 players left/.test(t));
  await shot('event');
  await open('withdraw');
  await open('go');
  await page.waitForSelector('[data-act="onward"], [data-act="more"]', { timeout: 90000 });
  if (await page.$('[data-act="onward"]')) await open('onward');
  await page.waitForSelector('[data-act="more"]');
  check(`${name}: the result leads back to the calendar`, /Season calendar/.test(await page.innerText('[data-act="more"]')));
  await open('more');
  t = await text();
  check(`${name}: the event is marked as played and the days have passed`, /Played: out before the final/.test(await page.innerText('[data-event="city-sg"]')) && /Day 5 of 40/.test(t));
  await open('back');

  // World map.
  await open('map');
  t = await text();
  check(`${name}: the map shows ten pins, one of them open`, (await page.$$('.map-pin')).length === 10 && (await page.$$('.map-pin:not(.locked)')).length === 1);
  check(`${name}: the map says how many destinations are open`, /1 of 10 destinations are open/.test(t));
  check(`${name}: the map fits the screen`, await fits());
  await shot('map');
  await page.click('.map-pin[data-city="kl"] .dot', { force: true });
  check(`${name}: a locked pin points at its row`, !!(await page.$('.venue.chosen[data-row="kl"]')) && /Opens at the rank Amateur/.test(await page.innerText('[data-row="kl"]')));
  await page.click('.map-pin[data-city="sg"] .dot', { force: true });
  t = await text();
  check(`${name}: an open pin opens the destination`, /Singapore tables/.test(t) && /Local players/i.test(t) && /Auntie Mei/.test(t) && /Pride of the Lion City/.test(t));
  check(`${name}: the destination fits the screen`, await fits());
  await shot('destination');

  // A game in the city.
  await open('sit');
  await page.waitForSelector('.plate-name');
  await page.waitForTimeout(1500);
  const plates = await page.$$eval('.plate-name', (els) => els.map((e) => e.textContent));
  const locals = ['Auntie Mei', 'Uncle Wong', 'Ah Seng', 'Madam Lim', 'Mr Tan', 'Siew Ling', 'Vincent Koh', 'Grace Chua', 'Desmond Ong', 'Jasmine Teo'];
  check(`${name}: the city game seats two different local players`, plates.includes('Glenn') && plates.filter((p) => locals.includes(p)).length === 2 && new Set(plates).size === 3, plates.join(', '));
  await page.click('#btn-menu');
  check(`${name}: the game menu names the city tables`, /Singapore tables/.test(await text()));
  await open('later');
  check(`${name}: the game that was left is offered again with the same place`, /You left a game at Singapore tables/.test(await text()));
  await open('resume');
  await page.waitForTimeout(1200);
  const again = await page.$$eval('.plate-name', (els) => els.map((e) => e.textContent));
  check(`${name}: the same two players are still at the table`, plates.every((p) => again.includes(p)), again.join(', '));
  await page.click('#btn-menu');
  await open('settle');
  await page.waitForSelector('[data-act="home"]');
  await open('home');
  check(`${name}: the game took a day`, /day 6 of 40/.test(await text()));

  // Challenges.
  await open('challenges');
  t = await text();
  check(`${name}: three daily and three weekly challenges and eight milestones are listed`, (await page.$$('[data-list="daily"] li')).length === 3 && (await page.$$('[data-list="weekly"] li')).length === 3 && (await page.$$('[data-list="milestones"] li')).length === 8);
  check(`${name}: challenges show their rewards`, /\$100 and 5 reputation/.test(t) && /\$500 and 20 reputation/.test(t));
  check(`${name}: the challenges fit the screen`, await fits());
  await shot('challenges');
  await open('back');

  // Rivals and sponsors at the start.
  await open('rivals');
  check(`${name}: there is no rival yet`, /You have no rival yet/.test(await text()));
  await open('back');
  await open('sponsors');
  t = await text();
  check(`${name}: six sponsors are listed and none signs a Rookie`, (await page.$$('[data-sponsor]')).length === 6 && (await page.$$('[data-sign]')).length === 0 && /Rising Star/.test(t));
  check(`${name}: the sponsors fit the screen`, await fits());
  await shot('sponsors-locked');
  await open('back');

  // Later in the career: a rival, a higher rank, and the last day of the season.
  await edit(`
    c.reputation = 3200;
    c.wallet = 80000;
    c.people.hk2 = { games: 7, ahead: 3, earnings: 0, titles: 0, tournaments: 2, meetings: 2, close: 3, streak: 2, bestMargin: 420, worstMargin: -610, money: -350, rival: 1 };
    c.cityWins = { sg: 3, kl: 1 };
    c.season.day = 40;
    c.season.stats = { games: 26, gamesWon: 11, tournaments: 3, titles: 1, finals: 1, prize: 7500, tableMoney: 2400 };
  `);
  await open('rivals');
  t = await text();
  check(`${name}: the rival is shown with the record`, /Raymond Ho/.test(t) && /Hong Kong/i.test(t) && /Ahead 2 in a row/.test(t) && /420 points ahead/.test(t) && /610 points behind/.test(t) && /−\$350/.test(t));
  check(`${name}: the rivals fit the screen`, await fits());
  await shot('rivals');
  await open('back');
  await open('map');
  check(`${name}: a higher rank opens more of the map`, (await page.$$('.map-pin:not(.locked)')).length === 9, String((await page.$$('.map-pin:not(.locked)')).length));
  await shot('map-open');
  await open('back');

  // The season ends.
  await open('calendar');
  check(`${name}: on the last day, resting ends the season`, /Rest until the season ends/.test(await page.innerText('[data-act="rest"]')));
  await open('rest');
  t = await text();
  check(`${name}: the season review shows the awards`, /Season 1 is over/.test(t) && /Title Winner/.test(t) && /Iron Player/.test(t) && /In Profit/.test(t) && /Start season 2/.test(t));
  check(`${name}: the season review fits the screen`, await fits());
  await shot('review');
  await page.reload();
  await toCareer();
  check(`${name}: the review is shown again after a reload, until it is closed`, /Season 1 is over/.test(await text()));
  await open('on');
  t = await text();
  check(`${name}: season 2 starts on day 1, and the awards were paid`, /Season 2 · day 1 of 40/.test(t) && /\$134,000/.test(t), (await page.innerText('.career-money')).replace(/\s+/g, ' '));

  // The rival asks for a match in the new season.
  await open('rivals');
  check(`${name}: the rival asks for a match this season`, /Raymond Ho's challenge/.test(await text()) && /Rival's match/i.test(await text()));
  await open('back');

  // A sponsor.
  await open('sponsors');
  check(`${name}: three sponsors make an offer at the rank Professional`, (await page.$$('[data-sign]')).length === 3);
  await page.click('[data-sign="golden-bamboo"]');
  t = await text();
  check(`${name}: signing shows the contract and its progress`, /Your sponsor/i.test(await page.innerText('[data-sponsor="golden-bamboo"]')) && /0 of 8 so far/.test(t) && (await page.$$('[data-sign]')).length === 0);
  await shot('sponsors');
  await open('back');
  t = await text();
  check(`${name}: the signing fee is paid`, /\$136,000/.test(t), (await page.innerText('.career-money')).replace(/\s+/g, ' '));
  await open('room');
  check(`${name}: the sponsor's tiles are in use`, /Golden Bamboo tiles/.test(await text()));
  await open('back');
  await open('ledger');
  check(`${name}: awards and the signing fee are in the ledger`, /Season 1 award: Title Winner/.test(await text()) && /Golden Bamboo Tile Company: signing fee/.test(await text()));

  check(`${name}: no script errors`, errors.length === 0, errors.join(' | '));
  await context.close();
}
await browser.close();
console.log(failed ? 'Some checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
