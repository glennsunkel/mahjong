// Opens the game in a headless browser, plays a little, and saves screenshots for review.
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.';
const url = process.argv[3] ?? 'http://localhost:5190/';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];
for (const [name, w, h] of [['desktop', 1366, 768], ['phone', 390, 844]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(url);
  await page.evaluate(() => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.6, muted: true })));
  await page.reload();
  await page.click('[data-game="three"]');
  await page.waitForSelector('[data-act="new"]');
  await page.screenshot({ path: `${out}/${name}-1-menu.png` });
  await page.click('[data-act="new"]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${name}-2-deal.png` });
  // Play: on each prompt take the first sensible action.
  let shots = 0;
  for (let step = 0; step < 400; step++) {
    if (await page.$('[data-act="next"]')) break;
    // Our bonus tiles wait in the hand until they are tapped.
    const pick = await page.$('.tile.pick');
    if (pick) await pick.click({ force: true });
    // Our tile waits on the wall until it is tapped.
    const take = await page.$('.tile.take');
    if (take) await take.click({ force: true });
    const acts = await page.$$('.actions.show .act');
    if (acts.length > 0) {
      const labels = await Promise.all(acts.map((a) => a.innerText()));
      if (shots < 1 && labels.some((l) => /Pong|Chow|Kong|Win/.test(l))) {
        await page.screenshot({ path: `${out}/${name}-4-claim.png` });
        shots++;
      }
      const pick = labels.findIndex((l) => /Win/.test(l)) >= 0 ? labels.findIndex((l) => /Win/.test(l)) : labels.findIndex((l) => /Pong|Chow|Kong/.test(l));
      if (pick >= 0) {
        await acts[pick].click();
      } else if (labels.includes('Pass')) {
        await acts[labels.indexOf('Pass')].click();
      } else {
        // Our turn: ask for the hint, then discard the hinted tile.
        await acts[labels.indexOf('Hint')].click();
        const tile = await page.$('.tile.hint');
        if (step === 0 || step % 37 === 5) await page.screenshot({ path: `${out}/${name}-3-turn-${step}.png` });
        await tile.click();
        await tile.click();
      }
    }
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}-5-result.png` });
  if (await page.$('[data-act="next"]')) {
    await page.evaluate(() => (document.getElementById('overlay').style.display = 'none'));
    await page.screenshot({ path: `${out}/${name}-6-reveal.png` });
  }
  await page.close();
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no page errors');
