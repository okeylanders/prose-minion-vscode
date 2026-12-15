// Keeps design.html self-contained, and renders it to PNGs in screenshots/.
// Run from the repository root:
//   node .todo/features/feature-workshop-library-screen/render.js [--sync-css] [--sheet]
//
// --sync-css  Copies the webview's stylesheets into design.html's first
//             <style> block, so the frames are drawn by the product's rules.
//             Run it after those sheets change, then render again.
// --sheet     Also writes one full-page sheet per theme (sheet-*.png, not kept).
//
// One PNG per frame, at deviceScaleFactor 2, reduced to an 8-bit palette when
// ImageMagick's `convert` is on the PATH. Dark is VS Code's "follow" palette on
// a dark theme; light and hc are the same frames on a light and a
// high-contrast theme. Narrow captures use the browser's own rules at that
// viewport width.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const dir = __dirname;
const html = path.join(dir, 'design.html');
const styles = path.join(dir, '../../../packages/core/src/presentation/webview/styles');
const SHEETS = ['fulltab/tokens.css', 'fulltab/shell.css', 'fulltab/modal.css', 'fulltab/savedItems.css', 'fulltab/savedBrowser.css', 'workshop/tokens.css', 'workshop/savedScreens.css'];

if (process.argv.includes('--sync-css')) {
  const css = SHEETS.map((sheet) => `\n/* ===== ${sheet} ===== */\n${fs.readFileSync(path.join(styles, sheet), 'utf8')}`).join('\n');
  const source = fs.readFileSync(html, 'utf8');
  const next = source.replace(/<style id="product-css">[\s\S]*?<\/style>/, () => `<style id="product-css">${css}\n</style>`);
  fs.writeFileSync(html, next);
  console.log(`Copied ${SHEETS.length} stylesheets into design.html (${Math.round(css.length / 1024)} KB).`);
}

const NAMES = {
  f01: '01-sessions-menu-phase-1', f02: '02-a-reports-tab-by-file', f03: '03-a-by-date-all-versions', f04: '04-a-by-tool',
  f05: '05-a-search-and-coverage', f06: '06-a-file-moved', f07: '07-a-session-only', f08: '08-a-empty-and-loading',
  f09: '09-a-open-report', f10: '10-b-reports-full-tab', f11: '11-entry-points-phase-2', f12: '12-a-library-modal-file-page',
  f13: '13-b-library-overview', f14: '14-b-file-page', f15: '15-b-narrate-priced', f16: '16-b-narrate-running',
  f17: '17-b-narration-with-sources', f18: '18-b-section-dictionary'
};
// [theme, viewport width, frame ids, file-name prefix]
const RUNS = [
  ['dark', 1440, Object.keys(NAMES), ''],
  ['light', 1440, ['f02', 'f09', 'f12', 'f13', 'f15', 'f17'], 'light-'],
  ['hc', 1440, ['f02', 'f15', 'f17'], 'hc-'],
  ['warm', 1440, ['f02', 'f17'], 'warm-'],
  ['dark', 1240, ['f10', 'f14'], 'w1240-'],
  ['dark', 760, ['f02', 'f10', 'f12', 'f15', 'f17'], 'w760-'],
  ['light', 760, ['f02', 'f17'], 'w760-light-']
];

(async () => {
  const { chromium } = require('playwright');
  const out = path.join(dir, 'screenshots');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [theme, width, ids, prefix] of RUNS) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`file://${html}?theme=${theme}`);
    if (process.argv.includes('--sheet') && width === 1440) {
      await page.screenshot({ path: path.join(out, `sheet-${theme}.png`), fullPage: true });
    }
    for (const id of ids) {
      const file = path.join(out, `${prefix}${NAMES[id]}.png`);
      await page.locator(`#${id}`).screenshot({ path: file });
      spawnSync('convert', [file, '-colors', '256', `PNG8:${file}`]);
    }
    await page.close();
  }
  await browser.close();
  console.log(`Rendered to ${out}`);
})();
