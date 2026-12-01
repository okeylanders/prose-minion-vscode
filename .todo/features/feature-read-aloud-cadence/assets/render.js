// Renders cadence.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-read-aloud-cadence/assets/render.js
//
// - One PNG per state: 01-empty.png … 14-too-long-for-listen.png. Each holds
//   four frames of the sidebar: 300px and 440px wide, dark and light,
//   at deviceScaleFactor 2, reduced to an 8-bit palette when ImageMagick's
//   `convert` is on the PATH.
// - With --sheet, one full-page sheet of every state (sheet-all.png, ignored
//   by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  s1: '01-empty',
  s2: '02-measuring',
  s3: '03-measured',
  s4: '04-pronunciation-sheet',
  s5: '05-pronunciation-saved',
  s6: '06-over-the-limit',
  s7: '07-listen-priced',
  s8: '08-listening',
  s9: '09-reading',
  s10: '10-no-claims',
  s11: '11-most-claims',
  s12: '12-failed',
  s13: '13-cut-off',
  s14: '14-too-long-for-listen'
};

(async () => {
  const dir = __dirname;
  const file = `file://${path.join(dir, 'cadence.html')}`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 });
  // Motion off, so a progress bar is drawn the same way every run.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(file);
  if (process.argv.includes('--sheet')) {
    await page.screenshot({ path: path.join(dir, 'sheet-all.png'), fullPage: true });
  }
  for (const [id, name] of Object.entries(STATES)) {
    const png = path.join(dir, `${name}.png`);
    await page.locator(`#${id}`).screenshot({ path: png });
    // Flat UI needs few colours: an 8-bit palette is about a third of the size.
    // Skipped when ImageMagick is not installed.
    spawnSync('convert', [png, '-dither', 'None', '-colors', '256', `png8:${png}`]);
  }
  await browser.close();
})();
