// Renders design.html to PNGs in screenshots/, beside it.
// Run from the repository root, on a checkout of release/v2.19.0 or later
// (the page links the webview's own stylesheets):
//   node .todo/features/feature-workshop-image-attachments/render.js
//
// - One PNG per frame, at deviceScaleFactor 2, at 1240px and at 760px, in
//   dark (the Workshop's warm-dark tokens) and light (the frame's tokens
//   swapped for a light set: a check that the new rules read no colour of
//   their own; the Workshop ships warm-dark only).
// - Names: <theme>-<width>-<frame>.png.
// - Reduced to an 8-bit palette when ImageMagick's `convert` is on the PATH.
// - With --sheet, one full-page sheet per theme at 1240px (sheet-*.png,
//   ignored by git).
// - It prints each frame's widest element against its frame, to show that
//   nothing scrolls sideways.
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const { chromium } = require('playwright');

const FRAMES = {
  f1: '01-staged-pill',
  f2: '02-ways-in',
  f3: '03-the-pill',
  f4: '04-refused-at-the-door',
  f5: '05-model-cannot-see-images',
  f6: '06-sent-bubble',
  f7: '07-viewer',
  f8: '08-image-missing',
  f9: '09-later-turns-text-only-model',
  n1: '10-narrow-440'
};

(async () => {
  const dir = __dirname;
  const out = path.join(dir, 'screenshots');
  fs.mkdirSync(out, { recursive: true });
  const file = `file://${path.join(dir, 'design.html')}`;
  const browser = await chromium.launch();

  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(file + (theme === 'light' ? '?theme=light' : ''));
      if (width === 1240 && process.argv.includes('--sheet')) {
        await page.screenshot({ path: path.join(out, `sheet-${theme}.png`), fullPage: true });
      }
      for (const [id, name] of Object.entries(FRAMES)) {
        const shot = page.locator(`#${id} .mk-shot`).first();
        const target = path.join(out, `${theme}-${width}-${name}.png`);
        await shot.screenshot({ path: target });
        spawnSync('convert', [target, '-colors', '96', `PNG8:${target}`]);
        if (theme === 'dark') {
          const overflow = await shot.evaluate((frame) => {
            const edge = frame.getBoundingClientRect().right;
            let worst = 0;
            for (const element of frame.querySelectorAll('*')) {
              const box = element.getBoundingClientRect();
              if (box.width > 0 && !element.closest('.pm-ws-visually-hidden')) {
                worst = Math.max(worst, Math.round(box.right - edge));
              }
            }
            return worst;
          });
          console.log(`${width}px ${name}: ${overflow > 0 ? `${overflow}px past its frame` : 'within its frame'}`);
        }
      }
      await page.close();
    }
  }
  await browser.close();
})();
