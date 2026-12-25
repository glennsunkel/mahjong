// Plays several hands on a desktop and a phone screen, taking pictures of the new screens along the way.
// Usage: node scripts/play-check.mjs <folder for pictures> [address] [number of hands]
import { chromium } from 'playwright';
const out = process.argv[2];
const url = process.argv[3] ?? 'http://localhost:5190/';
const wanted = Number(process.argv[4] ?? 3);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let failed = false;
for (const [name, viewport] of [['desktop', { width: 1366, height: 768 }], ['phone', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.6, muted: true })));
  await page.reload();
  await page.click('[data-game="three"]');
  await page.click('[data-act="new"]');
  const shots = { pick: 0, joker: 0, swap: 0, mid: 0, result: 0 };
  let hands = 0;
  for (let step = 0; step < 9000 && hands < wanted; step++) {
    if (await page.$('[data-act="next"]')) {
      await page.waitForTimeout(700);
      if ((await page.$('.tai-list.detailed')) && shots.result < 2) await page.screenshot({ path: `${out}/${name}-result-${shots.result++}.png` });
      hands++;
      await page.click('[data-act="next"]');
      await page.waitForTimeout(300);
      if (await page.$('[data-act="new"]')) await page.click('[data-act="new"]');
      continue;
    }
    const pick = await page.$('.tile.pick');
    if (pick) {
      if (!shots.pick++) await page.screenshot({ path: `${out}/${name}-pick.png` });
      await pick.click({ force: true });
    }
    const take = await page.$('.tile.take');
    if (take) await take.click({ force: true });
    const acts = await page.$$('.actions.show .act');
    if (acts.length > 0) {
      const labels = await Promise.all(acts.map((a) => a.innerText()));
      const jokerClaim = await page.$$eval('.actions .act', (els) => els.some((e) => /Pong|Kong/.test(e.innerText) && e.querySelector('.act-tiles')));
      if (jokerClaim && !shots.joker++) await page.screenshot({ path: `${out}/${name}-joker-claim.png` });
      const swap = labels.findIndex((l) => /Take back/.test(l));
      if (swap >= 0) {
        if (!shots.swap++) await page.screenshot({ path: `${out}/${name}-swap.png` });
        await acts[swap].click();
        await page.waitForTimeout(900);
        if (shots.swap === 1) await page.screenshot({ path: `${out}/${name}-swap-after.png` });
        continue;
      }
      const win = labels.findIndex((l) => /Win/.test(l));
      const call = labels.findIndex((l) => /Pong|Chow|Kong/.test(l));
      if (win >= 0) await acts[win].click();
      else if (call >= 0) await acts[call].click();
      else if (labels.includes('Pass')) await acts[labels.indexOf('Pass')].click();
      else {
        if (step > 60 && !shots.mid++) await page.screenshot({ path: `${out}/${name}-mid.png` });
        await acts[labels.indexOf('Hint')].click();
        const tile = await page.$('.tile.hint');
        await tile.click();
        await tile.click();
      }
    }
    await page.waitForTimeout(120);
  }
  console.log(name, JSON.stringify(shots), 'hands', hands, 'page errors', errors.length, errors.slice(0, 3));
  if (errors.length > 0 || hands < wanted) failed = true;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
