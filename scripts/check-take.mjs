// Checks that the player's tile waits on the wall until tapped, and that the setting turns this off.
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:5190/';
const shot = process.argv[3];
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const run = async (manualDraw, viewport) => {
  const page = await browser.newPage({ viewport });
  await page.goto(url);
  await page.evaluate((m) => localStorage.setItem('mahjong3.settings', JSON.stringify({ speed: 0.6, muted: true, manualDraw: m })), manualDraw);
  await page.reload();
  await page.click('[data-game="three"]');
  await page.click('[data-act="new"]');
  let waited = false;
  let glow = false;
  let hintWhileWaiting = false;
  let takenAfterTap = false;
  for (let step = 0; step < 300; step++) {
    const pick = await page.$('.tile.pick');
    if (pick) await pick.click({ force: true });
    const take = await page.$('.tile.take');
    if (take) {
      // The tile must stay on the wall for as long as it is not tapped.
      await page.waitForTimeout(2500);
      waited = !!(await page.$('.tile.take'));
      hintWhileWaiting = !!(await page.$('.actions.show .act'));
      glow = await page.evaluate(() => getComputedStyle(document.querySelector('.tile.take .tile-back'), '::after').boxShadow.includes('255, 210, 87'));
      if (shot) await page.screenshot({ path: `${shot}-${viewport.width}.png` });
      const id = await take.getAttribute('data-id');
      await take.click({ force: true });
      await page.waitForTimeout(500);
      // That tile has left the wall. A later tile may be waiting by now, so compare by tile.
      takenAfterTap = !(await page.$(`.tile.take[data-id="${id}"]`));
      break;
    }
    if (await page.$('.actions.show .act')) break;
    await page.waitForTimeout(200);
  }
  // Keep taking tiles until the game offers a discard or a claim.
  let turnOffered = false;
  for (let step = 0; step < 150 && !turnOffered; step++) {
    const pick = await page.$('.tile.pick');
    if (pick) await pick.click({ force: true });
    const take = await page.$('.tile.take');
    if (take) await take.click({ force: true });
    turnOffered = !!(await page.$('.actions.show .act'));
    await page.waitForTimeout(200);
  }
  await page.close();
  return { manualDraw, width: viewport.width, waited, glow, hintWhileWaiting, takenAfterTap, turnOffered };
};
const results = [await run(true, { width: 1366, height: 768 }), await run(true, { width: 390, height: 844 }), await run(false, { width: 1366, height: 768 })];
await browser.close();
console.log(JSON.stringify(results, null, 1));
const ok = results.every((r) => (r.manualDraw ? r.waited && r.glow && !r.hintWhileWaiting && r.takenAfterTap && r.turnOffered : !r.waited && r.turnOffered));
process.exit(ok ? 0 : 1);
