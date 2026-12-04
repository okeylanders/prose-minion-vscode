// Renders reactions-screen.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-workshop-reactions-screen/assets/render.js
//
// - One PNG per state, dark, cropped to the menu, the screen, the sheet or
//   the thread's column, at deviceScaleFactor 2, reduced to an 8-bit
//   palette when ImageMagick's `convert` is on the PATH.
// - narrow-02-…-760: the screen in a 760px tab, by the browser's own rules.
// - narrow-02-…-480: the screen as it sits in a 480px tab.
// - light-02: frame 2 with the frame's tokens swapped for a light set, as
//   a check that the tab reads no color of its own.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  r1: '01-sessions-menu',
  r2: '02-reactions-tab',
  r3: '03-filtered',
  r4: '04-by-session-and-row-kinds',
  r5: '05-search-and-coverage',
  r6: '06-nothing-to-show',
  r7: '07-preview',
  r8: '08-open-at-message-lands-on-the-part',
  n2: 'narrow-02-reactions-tab-480'
};

(async () => {
  const dir = __dirname;
  const file = `file://${path.join(dir, 'reactions-screen.html')}`;
  const browser = await chromium.launch();
  const shoot = async (page, id, name) => {
    const out = path.join(dir, `${name}.png`);
    await page.locator(`#${id} > *`).first().screenshot({ path: out });
    // 256 colors here: the reaction glyphs are full-color emoji.
    spawnSync('convert', [out, '-colors', '256', `PNG8:${out}`]);
  };
  const open = async (width, query = '') => {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(file + query);
    return page;
  };

  const wide = await open(1280);
  if (process.argv.includes('--sheet')) {
    await wide.screenshot({ path: path.join(dir, 'sheet-all.png'), fullPage: true });
  }
  for (const [id, name] of Object.entries(STATES)) {
    await shoot(wide, id, name);
  }
  await shoot(await open(760), 'r2', 'narrow-02-reactions-tab-760');
  await shoot(await open(1280, '?theme=light'), 'r2', 'light-02-reactions-tab');
  await browser.close();
})();
