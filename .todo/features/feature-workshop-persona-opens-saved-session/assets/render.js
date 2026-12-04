// Renders open-session.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-workshop-persona-opens-saved-session/assets/render.js
//
// - One PNG per state, dark, at deviceScaleFactor 2, reduced to an 8-bit
//   palette when ImageMagick's `convert` is on the PATH. Frames 1, 5
//   and 6 are the full tab at 1240px; the rest are the thread's column.
// - narrow-01-…-760: the full tab at 760px, where the rail is a strip.
// - narrow-01-…-440: the control in a 440px column.
// - light-01: frame 1 with the frame's tokens swapped for a light set, as
//   a check that the control reads no color of its own.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  o1: '01-control',
  o2: '02-control-and-siblings',
  o3: '03-opening',
  o4: '04-after-the-press',
  o5: '05-new-tab-at-the-message',
  o6: '06-new-tab-message-gone',
  o7: '07-cannot-open',
  n1: 'narrow-01-control-440'
};

(async () => {
  const dir = __dirname;
  const file = `file://${path.join(dir, 'open-session.html')}`;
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
  await shoot(await open(760), 'o1', 'narrow-01-control-760');
  await shoot(await open(1240, '?theme=light'), 'o1', 'light-01-control');
  await browser.close();
})();
