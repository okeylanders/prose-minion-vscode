// Renders session-name-and-summary.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-workshop-session-summary/assets/render.js
//
// - One PNG per state, dark (the Workshop has no light theme), cropped to
//   the sheet or the browser, at deviceScaleFactor 2, reduced to an 8-bit
//   palette when ImageMagick's `convert` is on the PATH.
// - Two states again as they sit in a 480px tab: narrow-*.png.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  s1: '01-save-drafting',
  s2: '02-save-drafted',
  s3: '03-save-writer-typed-a-name',
  s4: '04-save-draft-failed',
  s5: '05-save-writer-topics-and-a-draft',
  s6: '06-save-topics-over-the-limit',
  s7: '07-save-named-room',
  s8: '08-save-nothing-to-draft-from',
  b1: '09-browser-rows',
  b2: '10-browser-search-match',
  b3: '11-browser-edit-summary',
  e1: '12-export-drafting',
  e2: '13-export-drafted',
  n2: 'narrow-02-save-drafted',
  n9: 'narrow-09-browser-rows'
};

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`file://${path.join(dir, 'session-name-and-summary.html')}`);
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
