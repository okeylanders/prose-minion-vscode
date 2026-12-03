// Renders read-aloud.html to PNGs beside it.
// Run from the repository root:
//   node .todo/features/feature-read-aloud-voice/assets/render.js
//
// - 01 … 08: the Cadence tool in the sidebar. Each PNG holds four frames:
//   300px and 440px wide, dark and light (the sidebar follows VS Code's theme).
// - 09 … 13: the persona's card in a Workshop thread, 380px and 680px wide,
//   dark only (the Workshop has no light theme).
// - deviceScaleFactor 2, reduced to an 8-bit palette when ImageMagick's
//   `convert` is on the PATH.
// - With --sheet, one full-page sheet (sheet-all.png, ignored by git).
const path = require('path');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const STATES = {
  s1: '01-priced',
  s2: '02-generating',
  s3: '03-player',
  s4: '04-rhythm-unavailable',
  s5: '05-over-the-limit',
  s6: '06-no-voice-model',
  s7: '07-audio-gone',
  s8: '08-failed',
  c1: '09-card-request',
  c2: '10-card-generating',
  c3: '11-card-player',
  c4: '12-card-audio-gone',
  c5: '13-card-cannot-read'
};

(async () => {
  const dir = __dirname;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 2 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`file://${path.join(dir, 'read-aloud.html')}`);
  if (process.argv.includes('--sheet')) {
    await page.screenshot({ path: path.join(dir, 'sheet-all.png'), fullPage: true });
  }
  for (const [id, name] of Object.entries(STATES)) {
    const file = path.join(dir, `${name}.png`);
    await page.locator(`#${id}`).screenshot({ path: file });
    spawnSync('convert', [file, '-colors', '128', `PNG8:${file}`]);
  }
  await browser.close();
})();
