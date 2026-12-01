// Renders dictionary-toggle.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-gesture-playground-dictionary-toggle/assets/render.js
//
// - One PNG per state, dark, cropped to the modal (600px wide): 1-on-before-run.png …
// - Two states again at a 380px tab, where the modal is 332px wide: narrow-*.png
// - With --sheet, one full-page sheet per width (sheet-*.png, ignored by git).
const path = require('path');
const { chromium } = require('playwright');

const STATES = {
  s1: '1-on-before-run',
  s2: '2-off-before-run',
  s3: '3-running-with-dictionary',
  s4: '4-running-alternatives-only',
  s5: '5-result-with-dictionary',
  s6: '6-result-alternatives-only',
  s7: '7-include-unavailable',
  s8: '8-toggle-back-on'
};
const NARROW = { s2: 'narrow-2-off-before-run', s6: 'narrow-6-result-alternatives-only' };
const WIDTHS = [900, 380];

(async () => {
  const dir = __dirname;
  const file = `file://${path.join(dir, 'dictionary-toggle.html')}`;
  const sheets = process.argv.includes('--sheet');
  const browser = await chromium.launch();
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(file);
    if (sheets) {
      await page.screenshot({ path: path.join(dir, `sheet-dark-${width}.png`), fullPage: true });
    }
    for (const [id, name] of Object.entries(width === 900 ? STATES : NARROW)) {
      await page.locator(`#${id}`).screenshot({ path: path.join(dir, `${name}.png`) });
    }
    await page.close();
  }
  await browser.close();
})();
