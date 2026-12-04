// Renders todos-screen.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-workshop-todos-screen/assets/render.js
//
// - One PNG per state, dark (the Workshop has no light theme), cropped to
//   the menu or the screen, at deviceScaleFactor 2, reduced to an 8-bit
//   palette when ImageMagick's `convert` is on the PATH.
// - narrow-02: the screen as it sits in a 480px tab.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  t1: '01-sessions-menu',
  t2: '02-screen-open',
  t3: '03-row-details',
  t4: '04-completed',
  t5: '05-row-states',
  t6: '06-nothing-open',
  t7: '07-search-and-coverage',
  t8: '08-sketch-one-screen-three-tabs',
  n2: 'narrow-02-screen-480'
};

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`file://${path.join(dir, 'todos-screen.html')}`);
  if (process.argv.includes('--sheet')) {
    await page.screenshot({ path: path.join(dir, 'sheet-all.png'), fullPage: true });
  }
  for (const [id, name] of Object.entries(STATES)) {
    const file = path.join(dir, `${name}.png`);
    await page.locator(`#${id} > *`).first().screenshot({ path: file });
    spawnSync('convert', [file, '-colors', '128', `PNG8:${file}`]);
  }
  await browser.close();
})();
