// Checks the career shop and the player's Mahjong room on a desktop and a phone screen:
// buying, using, the room picture, and a home game dressed in what was bought.
// Usage: node scripts/check-shop.mjs [folder for pictures] [address]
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
    if (out) await page.screenshot({ path: `${out}/shop-${name}-${label}.png` });
  };
  const text = () => page.innerText('.panel');
  const fits = () => page.$eval('.panel', (p) => p.scrollWidth <= p.clientWidth + 1);
  const cssVar = (v) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), v);
  const buyItem = async (id) => {
    await page.click(`[data-buy="${id}"]`);
    await page.click('[data-act="yes"]');
  };

  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.5, muted: true, manualDraw: false, autoBonus: true })));
  await page.reload();
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  await page.fill('#sign-email', `shop-${name}@example.com`);
  await page.click('[data-act="go"]');
  await page.waitForSelector('#sign-code:visible');
  await page.fill('#sign-code', '123456');
  await page.click('[data-act="go"]');
  await page.waitForSelector('.slots');
  await page.click('[data-new="1"]');
  await page.fill('#career-name', 'Glenn');
  await page.click('[data-act="create"]');
  let t = await text();
  check(`${name}: the dashboard offers the shop and the room`, !!(await page.$('[data-act="shop"]')) && !!(await page.$('[data-act="room"]')));
  check(`${name}: the dashboard shows the starting title`, /NEWCOMER/i.test(t));

  // The shop.
  await page.click('[data-act="shop"]');
  t = await text();
  check(`${name}: the shop opens on tile sets with the balance`, /\$5,000/.test(t) && /Classic ivory tiles/.test(t) && /Futuristic neon tiles/.test(t));
  check(`${name}: the starting tile set is in use`, /In use/i.test(await page.innerText('[data-item="jade"]')));
  check(`${name}: an item that costs too much is locked, with the amount missing`, /You need \$395,000 more/.test(await page.innerText('[data-item="dragon"]')) && !(await page.$('[data-buy="dragon"]')));
  check(`${name}: an earned item says how it is earned`, /Awarded for winning the National Open/.test(await page.innerText('[data-item="championship"]')));
  check(`${name}: the shop fits the screen`, await fits());
  await shot('tiles');

  // Buying asks first.
  await page.click('[data-buy="classic-ivory"]');
  t = await text();
  check(`${name}: buying shows the price and the balance after`, /Buy Classic ivory tiles\?/.test(t) && /\$4,600/.test(t));
  await shot('confirm');
  await page.click('[data-act="no"]');
  check(`${name}: "Not now" takes no money`, /\$5,000/.test(await text()));
  await buyItem('classic-ivory');
  t = await text();
  check(`${name}: the item is bought, in use, and paid for`, /You bought Classic ivory tiles/.test(t) && /\$4,600/.test(t) && /In use/i.test(await page.innerText('[data-item="classic-ivory"]')));
  check(`${name}: the set used before can be used again`, !!(await page.$('[data-use="jade"]')));

  // Other pages.
  await page.click('[data-page="tables"]');
  await buyItem('felt-green');
  await shot('tables');
  await page.click('[data-page="extras"]');
  check(`${name}: table extras list chairs, markers, nameplates and effects`, /Chairs/i.test(await text()) && /Dealer marker/i.test(await text()) && /Nameplate/i.test(await text()) && /Victory effect/i.test(await text()));
  await buyItem('chairs-wooden');
  check(`${name}: the extras page fits the screen`, await fits());
  await page.click('[data-page="player"]');
  await buyItem('frame-bronze');
  check(`${name}: the player page fits the screen`, await fits());
  await shot('player');
  await page.click('[data-page="sound"]');
  check(`${name}: sounds can be listened to`, (await page.$$('[data-listen]')).length === 7);
  await page.click('[data-listen="win-bells"]');
  await page.click('[data-listen="music-garden"]');
  await shot('sound');
  await page.click('[data-page="room"]');
  await buyItem('decor-plant');
  await buyItem('decor-scroll');
  t = await text();
  check(`${name}: a decoration bought is in the room`, /In your room/i.test(await page.innerText('[data-item="decor-plant"]')));
  check(`${name}: the balance is right after six purchases`, /\$500\b/.test(await page.innerText('.balance')), await page.innerText('.balance'));
  check(`${name}: the room page fits the screen`, await fits());
  await shot('room-page');

  // The room.
  await page.click('[data-act="room"]');
  t = await text();
  check(`${name}: the room shows a picture`, !!(await page.$('.room-scene svg')));
  check(`${name}: the room names the decorations`, /Potted bamboo, Calligraphy scroll/.test(t));
  check(`${name}: the room lists what is in use`, /Classic ivory tiles/.test(t) && /Traditional green felt table/.test(t) && /Traditional wooden chairs/.test(t) && /Bronze frame/.test(t));
  check(`${name}: the room offers a home game`, /Host a game here/.test(t) && /Auntie Mei/.test(t) && !!(await page.$('[data-act="host"]')));
  check(`${name}: the room names the next room`, /Next room: Traditional Mahjong room, \$10,000/.test(t));
  check(`${name}: the avatar has the frame`, !!(await page.$('.career-head .avatar.frame-bronze')));
  check(`${name}: the room fits the screen`, await fits());
  await shot('room');

  // Changing what is in use.
  await page.click('[data-change="tiles"]');
  t = await text();
  check(`${name}: the list to change from holds only what is owned`, /Classic ivory tiles/.test(t) && /Basic tiles, blue backs/.test(t) && !/neon/.test(t));
  await page.click('[data-use="indigo"]');
  check(`${name}: another set is put to use`, /In use/i.test(await page.innerText('[data-item="indigo"]')));
  await page.click('[data-use="classic-ivory"]');
  await shot('change');
  await page.click('[data-act="back"]');

  // A home game, dressed in what was bought.
  await page.click('[data-act="host"]');
  await page.waitForSelector('.plate-name');
  await page.waitForTimeout(1500);
  const plates = await page.$$eval('.plate-name', (els) => els.map((e) => e.textContent));
  check(`${name}: the home game seats the guests`, plates.includes('Glenn') && plates.includes('Auntie Mei') && plates.includes('Uncle Wong'), plates.join(', '));
  check(`${name}: the bought tile set is on the table`, (await cssVar('--back')) === '#6b4a2a' && (await cssVar('--face-1')) === '#fffaf0', `${await cssVar('--back')} ${await cssVar('--face-1')}`);
  check(`${name}: the bought table is under it`, (await cssVar('--felt')) === '#1c6b47' && (await cssVar('--rim')) === '#3a2416', `${await cssVar('--felt')} ${await cssVar('--rim')}`);
  await page.waitForTimeout(2500);
  await shot('home-game');

  // Leaving puts the usual look back.
  await page.click('#btn-menu');
  check(`${name}: the game menu names the home game`, /Home game · Small apartment/.test(await text()));
  await page.click('[data-act="settle"]');
  await page.waitForSelector('[data-act="home"]');
  check(`${name}: the usual look is back after the game`, (await cssVar('--back')) === '#1c7d50' && (await cssVar('--rim')) === '#2a150c', `${await cssVar('--back')} ${await cssVar('--rim')}`);
  await page.click('[data-act="home"]');

  // Money in and out, and a reload.
  await page.click('[data-act="ledger"]');
  check(`${name}: purchases are in the ledger`, /Shop: Classic ivory tiles/.test(await text()) && /Shop: Potted bamboo/.test(await text()));
  await page.click('[data-act="back"]');
  await page.click('[data-act="stats"]');
  check(`${name}: statistics show the money spent`, /Spent in the shop and on the club\s*\$4,500/.test(await text()));
  await page.reload();
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  await page.click('[data-open="1"]');
  await page.click('[data-act="room"]');
  check(`${name}: purchases are kept after a reload`, /Classic ivory tiles/.test(await text()) && /Potted bamboo/.test(await text()));

  // A career that owns everything: every item is drawn and the dearest ones dress the table.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^mahjong3\.u\..*\.career\.1$/.test(k));
    const c = JSON.parse(localStorage.getItem(key));
    c.wallet = 9000000;
    for (const id of ['neon', 'marble', 'chairs-leather', 'dealer-dragon', 'plate-gold', 'victory-dragon', 'frame-gold', 'backdrop-night', 'room-club', 'decor-plant', 'decor-dice', 'decor-scroll', 'decor-rack', 'decor-lantern', 'decor-rug', 'decor-lamp', 'decor-painting', 'decor-cabinet', 'decor-aquarium', 'decor-screen', 'decor-lion']) c.owned[id] = 1;
    c.tiles = 'neon';
    c.table = 'marble';
    c.using = { chairs: 'chairs-leather', dealer: 'dealer-dragon', nameplate: 'plate-gold', victory: 'victory-dragon', frame: 'frame-gold', backdrop: 'backdrop-night', room: 'room-club' };
    for (const id of ['rookie-cup', 'neighbourhood-open', 'community-championship', 'city-open', 'national-open']) c.trophies[id] = { wins: 1, firstAt: 1 };
    localStorage.setItem(key, JSON.stringify(c));
  });
  await page.reload();
  await page.click('[data-game="three"]');
  await page.click('[data-act="career"]');
  await page.click('[data-open="1"]');
  await page.click('[data-act="room"]');
  t = await text();
  check(`${name}: the best room shows every decoration and the trophies`, /Grandmaster Mahjong club/.test(t) && /Jade lion/.test(t) && /5 trophies on show/.test(t) && /250x stake/.test(t));
  check(`${name}: the full room fits the screen`, await fits());
  await shot('room-full');
  await page.click('[data-act="shop"]');
  await page.click('[data-page="tiles"]');
  check(`${name}: a tile set earned with a trophy can be used`, !!(await page.$('[data-use="championship"]')));
  await page.click('[data-act="room"]');
  await page.click('[data-act="host"]');
  await page.waitForSelector('.plate-name');
  await page.waitForTimeout(4000);
  const dressed = await page.evaluate(() => [document.documentElement.dataset.plate, document.documentElement.dataset.victory].join(' '));
  check(`${name}: the nameplate and the victory effect are on the table`, dressed === 'plate-gold dragon', dressed);
  check(`${name}: the neon tiles have their line of light`, (await cssVar('--trim')) === '#3df2ff', await cssVar('--trim'));
  await shot('home-game-full');

  check(`${name}: no script errors`, errors.length === 0, errors.join(' | '));
  await context.close();
}
await browser.close();
console.log(failed ? 'Some checks failed.' : 'All checks passed.');
process.exit(failed ? 1 : 0);
