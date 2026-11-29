// Renders price-speed-cache.html to PNGs beside it, one per frame, dark.
// Run from the repository root:
//   node .todo/features/feature-model-price-speed-and-cache/assets/render.js
//
// Every frame at 1280px; the frames that change with width also at 880px
// (the rail is a strip and the header has stacked) and 520px.
// Add --sheets for one full-page sheet per width (sheet-*.png, not committed).
const path = require('path');
const { chromium } = require('playwright');

const FRAMES = {
  b1: 'b1-picker',
  b2: 'b2-bar-states',
  b3: 'b3-later-chips-and-filter',
  p1: 'p-header-chip',
  a1: 'a1-clock-running',
  a2: 'a2-cold-line',
  c1: 'c-usage-line'
};
const NARROW = ['b1', 'p1', 'a2', 'c1'];
const WIDTHS = [1280, 880, 520];

(async () => {
  const dir = __dirname;
  const file = `file://${path.join(dir, 'price-speed-cache.html')}`;
  const browser = await chromium.launch();
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(file);
    for (const [id, name] of Object.entries(FRAMES)) {
      if (width !== 1280 && !NARROW.includes(id)) {
        continue;
      }
      await page.locator(`#${id}`).screenshot({ path: path.join(dir, `${name}-${width}.png`) });
    }
    if (process.argv.includes('--sheets')) {
      await page.screenshot({ path: path.join(dir, `sheet-${width}.png`), fullPage: true });
    }
    await page.close();
  }
  await browser.close();
})();
