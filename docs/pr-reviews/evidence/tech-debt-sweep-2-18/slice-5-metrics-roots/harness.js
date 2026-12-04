/*
 * Visual harness for the 2.18 tech-debt sweep, slice 5: the sidebar Metrics
 * tab's prose statistics for a two-root workspace where each root holds
 * `ch01.md`. The reports are the real MetricsHandler's results, dumped from
 * MetricsTabMultiRoot.test.ts's layout on the epic before the slice and on
 * the slice: before, one chapter (11 words); after, both, each led by its
 * root. Rendered at 300 px and 440 px, in the pinned warm-dark theme and in
 * a VS Code light theme followed, at deviceScaleFactor 2.
 *
 *   node harness.js <webview.js> <report.json> <outDir> <prefix>
 *
 *   <prefix>metrics-<theme>-<width>.png
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, reportFile, outDir, prefix = ''] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const report = JSON.parse(fs.readFileSync(reportFile, 'utf8'));

const THEMES = {
  dark: { setting: 'warm-dark', body: 'vscode-dark', style: 'background: #1e1e1e;' },
  light: {
    setting: 'follow', body: 'vscode-light',
    style: 'background: #f8f8f8; --vscode-foreground: #3b3b3b; --vscode-sideBar-background: #f8f8f8; --vscode-editor-background: #ffffff; --vscode-descriptionForeground: #717171; --vscode-button-background: #005fb8; --vscode-button-foreground: #ffffff; --vscode-input-background: #ffffff; --vscode-panel-border: #e5e5e5;'
  }
};

const html = (theme) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { --vscode-font-family: sans-serif; ${THEMES[theme].style} } #root { height: 100%; }</style>
</head><body class="${THEMES[theme].body}">
<div id="root"></div>
<script>
  window.__pmVsCodeApi = { postMessage: () => {}, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;

const post = (page, message) => page.evaluate((sent) => window.postMessage(sent, '*'), { source: 'extension.harness', timestamp: 1, ...message });

async function capture(browser, theme, width, errors) {
  const pagePath = path.resolve(outDir, `${prefix}sidebar-${theme}.html`);
  fs.writeFileSync(pagePath, html(theme));
  const page = await browser.newPage({ viewport: { width, height: 2400 }, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`file://${pagePath}`);
  await page.waitForSelector('[role="tab"]');
  await post(page, { type: 'settings_data', payload: { settings: { 'ui.sidebarTheme': THEMES[theme].setting } } });
  await page.getByRole('tab', { name: 'Metrics', exact: true }).click();
  await post(page, { type: 'metrics_result', payload: { result: report, toolName: 'prose_stats' } });
  await page.waitForTimeout(400);
  // The sidebar scrolls inside its own container: bring the table's heading to its top, then clip in the viewport.
  const box = await page.getByText('Chapter-by-Chapter', { exact: false }).first().evaluate((heading) => {
    heading.scrollIntoView({ block: 'start' });
    return { y: heading.getBoundingClientRect().top };
  });
  await page.screenshot({
    path: path.resolve(outDir, `${prefix}metrics-${theme}-${width}.png`),
    clip: { x: 0, y: Math.max(0, box.y - 20), width, height: 640 }
  });
  await page.close();
  fs.unlinkSync(pagePath);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of Object.keys(THEMES)) {
    for (const width of [300, 440]) {
      await capture(browser, theme, width, errors);
    }
  }
  await browser.close();
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(`captured ${prefix}* in ${outDir}`);
})();
