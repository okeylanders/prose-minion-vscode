// Renders trailer-warning.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-helper-repairs-tool-calls/assets/render.js
//
// - One PNG per state, dark, at deviceScaleFactor 2, reduced to an 8-bit
//   palette when ImageMagick's `convert` is on the PATH. Frame 1 is the
//   full tab at 1240px; the rest are the thread's column.
// - narrow-01-…-760: the full tab at 760px, where the rail is a strip.
// - narrow-01-…-440: the warning in a 440px column.
// - light-01: frame 1 with the frame's tokens swapped for a light set, as
//   a check that the warning reads no color of its own.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  w1: '01-warning',
  w2: '02-what-it-says',
  w3: '03-try-again-pending',
  w4: '04-retry-landed-in-the-bubble',
  w5: '05-retry-with-prose',
  w6: '06-dropped-again',
  w7: '07-dismiss-only',
  w8: '08-dismissed',
  n1: 'narrow-01-warning-440'
};

(async () => {
  const dir = __dirname;
  const file = `file://${path.join(dir, 'trailer-warning.html')}`;
  const browser = await chromium.launch();
  const shoot = async (page, id, name) => {
    const out = path.join(dir, `${name}.png`);
    await page.locator(`#${id} .mk-shot`).first().screenshot({ path: out });
    spawnSync('convert', [out, '-colors', '128', `PNG8:${out}`]);
  };
  const open = async (width, query = '') => {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(file + query);
    return page;
  };

  const wide = await open(1240);
  if (process.argv.includes('--sheet')) {
    await wide.screenshot({ path: path.join(dir, 'sheet-all.png'), fullPage: true });
  }
  for (const [id, name] of Object.entries(STATES)) {
    await shoot(wide, id, name);
  }
  await shoot(await open(760), 'w1', 'narrow-01-warning-760');
  await shoot(await open(1240, '?theme=light'), 'w1', 'light-01-warning');
  await browser.close();
})();
