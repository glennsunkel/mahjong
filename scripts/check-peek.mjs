// Plays to the first hand result, then checks that "Look at the table" hides the result and a tap brings it back.
import { chromium } from 'playwright';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.goto(process.argv[2] ?? 'http://localhost:5190/');
await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.6, muted: true })));
await page.reload();
await page.click('[data-game="three"]');
await page.click('[data-act="new"]');
for (let step = 0; step < 600 && !(await page.$('[data-act="peek"]')); step++) {
  // Our bonus tiles wait in the hand until they are tapped.
  const pick = await page.$('.tile.pick');
  if (pick) await pick.click({ force: true });
  // Our tile waits on the wall until it is tapped.
  const take = await page.$('.tile.take');
  if (take) await take.click({ force: true });
  const acts = await page.$$('.actions.show .act');
  if (acts.length > 0) {
    const labels = await Promise.all(acts.map((a) => a.innerText()));
    const win = labels.findIndex((l) => /Win/.test(l));
    if (win >= 0) await acts[win].click();
    else if (labels.includes('Pass')) await acts[labels.indexOf('Pass')].click();
    else {
      await acts[labels.indexOf('Hint')].click();
      const tile = await page.$('.tile.hint');
      await tile.click();
      await tile.click();
    }
  }
  await page.waitForTimeout(200);
}
await page.click('[data-act="peek"]');
await page.waitForTimeout(300);
const peeking = await page.evaluate(() => document.getElementById('overlay').classList.contains('peek'));
const panelHidden = await page.evaluate(() => getComputedStyle(document.querySelector('.panel')).display === 'none');
await page.mouse.click(683, 400);
await page.waitForTimeout(300);
const back = await page.evaluate(() => !document.getElementById('overlay').classList.contains('peek') && !!document.querySelector('[data-act="next"]'));
await browser.close();
console.log(JSON.stringify({ peeking, panelHidden, resultBackAfterTap: back }));
process.exit(peeking && panelHidden && back ? 0 : 1);
