// Renders memory-review.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-workshop-memory-maintenance/assets/render.js
//
// - 01 … 11: the review in the Workshop's Memory modal.
// - 12, 13: the review on the Memory board (#63), a 1280px tab.
// - narrow-*: the modal in a 480px tab and the board in a 760px tab.
// - Dark only (full tabs have no light theme), deviceScaleFactor 2, reduced
//   to an 8-bit palette when ImageMagick's `convert` is on the PATH.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  r1: '01-review-button',
  r2: '02-running',
  r3: '03-proposals',
  r4: '04-applied-and-dismissed',
  r5: '05-nothing-to-propose',
  r6: '06-by-kind-running',
  r7: '07-by-kind-result',
  r8: '08-failed',
  r9: '09-some-kinds-failed',
  r10: '10-changed-since-and-left-out',
  r11: '11-nothing-to-review-yet',
  b1: '12-board-review',
  b2: '13-board-button',
  n3: 'narrow-03-proposals-480',
  n12: 'narrow-12-board-review-760'
};

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`file://${path.join(dir, 'memory-review.html')}`);
  if (process.argv.includes('--sheet')) {
    await page.screenshot({ path: path.join(dir, 'sheet-all.png'), fullPage: true });
  }
  for (const [id, name] of Object.entries(STATES)) {
    const file = path.join(dir, `${name}.png`);
    await page.locator(`#${id} > *`).first().screenshot({ path: file });
    spawnSync('convert', [file, '-colors', '160', `PNG8:${file}`]);
  }
  await browser.close();
})();
