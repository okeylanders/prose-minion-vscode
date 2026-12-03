// Renders memory-board.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-memory-board-tab/assets/render.js
//
// - One PNG per state, dark (full tabs have no light theme), cropped to the
//   tab or the sheet, at deviceScaleFactor 2, reduced to an 8-bit palette
//   when ImageMagick's `convert` is on the PATH.
// - 01 … 09 are a 1280px tab; narrow-* are 760px and 480px tabs.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  m1: '01-board',
  m2: '02-older-memories',
  m3: '03-memory-opened',
  m4: '04-older-memory-opened',
  m5: '05-empty',
  m6: '06-memory-off',
  m7: '07-no-folder',
  m8: '08-many-memories',
  m9: '09-search',
  m10: '10-ways-in',
  n1: 'narrow-01-board-760',
  n2: 'narrow-01-board-480',
  n3: 'narrow-03-memory-opened-480'
};

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`file://${path.join(dir, 'memory-board.html')}`);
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
