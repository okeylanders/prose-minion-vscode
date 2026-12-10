/*
 * 2.19 design patches: visual harness. Renders a built webview bundle in
 * Chromium, the sidebar with the reference VS Code palettes (dark, light) and
 * the Workshop full tab (pinned warm-dark), drives each item's state with
 * replayed host messages (made-up *Alice* text only) and captures it.
 *
 *   node harness.js <bundle.js> <outDir> <before|after> [item ...]
 *
 * Items: 1 (Assistant whole-file excerpt), 2 (Cadence source and buttons),
 * 3 (Save session sheet), 4 (loading states), 5 (Open conversation pill),
 * 6 (the notices box keeps one height), 7 (Conversation settings' Advanced tab).
 * Item 2 drives the real Cadence route through the cadence-sidebar harness's
 * fixture host. Every capture prints its layout facts as one JSON line.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const cadence = require('../cadence-sidebar/sidebar-harness');
const workshop = require('./workshop-scenes');
const loading = require('./loading-scenes');

const [bundleArg, outArg, label, ...only] = process.argv.slice(2);
if (!bundleArg || !outArg || !['before', 'after'].includes(label)) {
  console.error('usage: node harness.js <bundle.js> <outDir> <before|after> [item ...]');
  process.exit(2);
}
const bundle = path.resolve(bundleArg);
const outDir = path.resolve(outArg);
const items = only.length ? only.map(Number) : [1, 2, 3, 4, 5, 6, 7];
fs.mkdirSync(outDir, { recursive: true });
const errors = [];
const shot = (name) => path.join(outDir, `${name}-${label}.png`);
const log = (facts) => console.log(JSON.stringify(facts));

const blankPage = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-dp-sidebar-')), 'sidebar.html');
fs.writeFileSync(blankPage, '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,#root { height:100%; margin:0; }</style></head><body><div id="root"></div></body></html>');

/**
 * The sidebar as the host stamps it, with a reference VS Code palette and a
 * capturing API. The bundle loads by URL from a file page (webpack's automatic
 * publicPath needs the script's own src). `toHost` receives every posted message.
 */
async function openSidebar(browser, fixture, width, theme, { height = 900, toHost } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: theme });
  page.on('pageerror', (error) => errors.push(`${width}/${theme}: ${error.message}`));
  if (toHost) { await page.exposeFunction('pmToHost', (message) => toHost(message)); }
  await page.goto(`file://${blankPage}`);
  await page.evaluate(({ palette, themeName }) => {
    document.body.className = 'vscode-' + themeName;
    document.body.style.fontFamily = '-apple-system, "Segoe UI", system-ui, sans-serif';
    document.body.style.setProperty('--vscode-font-family', document.body.style.fontFamily);
    for (const [name, value] of Object.entries(palette)) { document.body.style.setProperty(name, value); }
    let saved;
    window.__pmPosted = [];
    window.__pmVsCodeApi = {
      postMessage: (message) => { window.__pmPosted.push(message); if (window.pmToHost) { void window.pmToHost(message); } },
      getState: () => saved, setState: (value) => { saved = value; }
    };
    window.acquireVsCodeApi = () => window.__pmVsCodeApi;
    window.proseMinionAssets = { loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {}, vhsLoadingGif: '' };
  }, { palette: fixture.themes[theme], themeName: theme });
  await page.addScriptTag({ url: `file://${bundle}` });
  return page;
}

const host = (type, payload) => ({ type, source: 'extension.harness', timestamp: 1, payload });
const lastPosted = (page, type) => page.evaluate((t) => window.__pmPosted.filter((m) => m.type === t).at(-1), type);
const post = (page, message) => page.evaluate((m) => window.postMessage(m, '*'), message);

// ---------------------------------------------------------------- item 1
const CHAPTER = 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do.\n' +
  'Once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it.\n' +
  '“And what is the use of a book,” thought Alice, “without pictures or conversations?”\n';
const CHAPTER_PATH = 'drafts/wonderland/part-one/down-the-rabbit-hole/chapter-01-the-riverbank.md';

async function item1(browser, fixture) {
  for (const theme of ['dark', 'light']) for (const width of [300, 440]) {
    const page = await openSidebar(browser, fixture, width, theme);
    await page.getByRole('button', { name: /^Choose (a )?file for the excerpt$/ }).click();
    const catalogAsk = await lastPosted(page, 'assistant_excerpt_file_request');
    await post(page, host('assistant_excerpt_file_reply', { requestId: catalogAsk.payload.requestId, kind: 'catalog', entries: [
      { group: 'chapters', path: CHAPTER_PATH, label: 'Chapter 1', sizeBytes: CHAPTER.length, fileKey: 'opaque-1' }
    ] }));
    await page.getByRole('button', { name: /Chapters & Scenes/ }).click();
    await page.getByRole('button', { name: new RegExp(CHAPTER_PATH.split('/').pop()) }).click();
    const pickAsk = await lastPosted(page, 'assistant_excerpt_file_request');
    await post(page, host('assistant_excerpt_file_reply', { requestId: pickAsk.payload.requestId, kind: 'file', text: CHAPTER,
      source: { uri: `file:///alice/${CHAPTER_PATH}`, displayPath: CHAPTER_PATH, startLine: 1, endLine: 4 } }));
    const box = page.locator('.input-container').first();
    await page.waitForTimeout(250);
    await box.screenshot({ path: shot(`item1-whole-file-${theme}-${width}`) });
    const facts = await page.evaluate(() => {
      const overlay = document.querySelector('.assistant-excerpt-file-pill');
      const area = document.querySelector('.input-container textarea');
      const rect = (node) => node && node.getBoundingClientRect();
      const a = rect(area); const o = rect(overlay);
      return {
        overlay: !!overlay, sourceLine: document.querySelector('.assistant-excerpt-source')?.textContent ?? null,
        centered: o ? { dx: Math.round((o.left + o.right) / 2 - (a.left + a.right) / 2), dy: Math.round((o.top + o.bottom) / 2 - (a.top + a.bottom) / 2) } : null,
        textColor: getComputedStyle(area).color, clear: document.querySelector('.assistant-excerpt-file-clear')?.getAttribute('aria-label') ?? null,
        choose: document.querySelector('.choose-excerpt-file')?.getAttribute('aria-label'),
        horizontalScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth
      };
    });
    log({ item: 1, label, theme, width, ...facts });
    // A pasted selection keeps its source line and an undimmed box.
    await page.getByRole('button', { name: 'Paste excerpt' }).click();
    const ask = await lastPosted(page, 'request_selection');
    await post(page, host('selection_data', { target: ask.payload.target, requestId: ask.payload.requestId, content: CHAPTER.split('\n')[0],
      sourceUri: 'file:///alice/drafts/alice.md', relativePath: 'drafts/alice.md', startLine: 12, endLine: 12 }));
    await page.waitForTimeout(200);
    await box.screenshot({ path: shot(`item1-selection-${theme}-${width}`) });
    await page.close();
  }
}

// ---------------------------------------------------------------- item 2
async function item2(browser) {
  const fixture = await cadence.readFixture();
  const createHost = await cadence.buildHost(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-dp-host-')));
  for (const theme of ['dark', 'light']) for (const width of (process.env.PM_WIDTHS ? process.env.PM_WIDTHS.split(',').map(Number) : [300, 375, 376, 380, 440, 480])) {
    let page;
    const resources = path.resolve(path.dirname(bundle), '../resources');
    const fallback = path.resolve(__dirname, '../../../../apps/vscode-extension/resources');
    const resourcesDir = fs.existsSync(path.join(resources, 'cadence')) ? resources : fallback;
    const cadenceHost = createHost.createHost(fixture.passage, path.join(resourcesDir, 'cadence/pronunciations.v2.tsv.gz'), async (message) => {
      if (page && !page.isClosed()) { await page.evaluate((m) => window.postMessage(m, '*'), message).catch(() => {}); }
    }, { scene: 3, fixture, resourcesDir });
    page = await openSidebar(browser, fixture, width, theme, { height: 1000, toHost: (message) => cadenceHost.dispatch(message).catch((e) => errors.push(e.message)) });
    await page.getByRole('tab', { name: 'Metrics', exact: true }).click();
    await page.getByRole('tab', { name: 'Cadence', exact: true }).click();
    await cadenceHost.sendModelData?.();
    await page.getByRole('tab', { name: 'Read the active file' }).click();
    await page.locator('.pm-cad-source-line').filter({ hasText: 'the whole file' }).first().waitFor();
    cadenceHost.releaseDictionary();
    await page.getByRole('button', { name: 'Measure', exact: true }).click();
    await page.getByRole('button', { name: 'Measure again', exact: true }).waitFor();
    await page.waitForTimeout(200);
    await page.locator('.pm-cad-source').screenshot({ path: shot(`item2-source-${theme}-${width}`) });
    const facts = await page.evaluate(() => {
      const actions = [...document.querySelectorAll('.pm-cad-source-actions > .btn')];
      const line = document.querySelector('.pm-cad-source-line');
      const well = document.querySelector('.pm-cad-source').getBoundingClientRect();
      const pill = line.querySelector('b').getBoundingClientRect();
      return {
        buttons: actions.map((b) => { const r = b.getBoundingClientRect(); return { label: b.textContent.trim(), top: Math.round(r.top), width: Math.round(r.width), lines: Math.round(r.height / parseFloat(getComputedStyle(b).lineHeight)) }; }),
        rows: actions.reduce((tops, b) => { const top = b.getBoundingClientRect().top; return tops.some((t) => Math.abs(t - top) < 4) ? tops : [...tops, top]; }, []).length,
        // Each button's own one-line width, and the row they share: the room three would need.
        natural: actions.map((b) => { const c = b.cloneNode(true); c.style.cssText = 'position:absolute;visibility:hidden;width:max-content;flex:none'; b.parentNode.appendChild(c); const w = c.getBoundingClientRect().width; c.remove(); return Math.ceil(w); }),
        rowWidth: Math.round(document.querySelector('.pm-cad-source-actions').getBoundingClientRect().width),
        containerWidth: Math.round(parseFloat(getComputedStyle(document.querySelector('.pm-cad-source')).width) - parseFloat(getComputedStyle(document.querySelector('.pm-cad-source')).paddingLeft) - parseFloat(getComputedStyle(document.querySelector('.pm-cad-source')).paddingRight)),
        fileCenterOffset: (() => { const r = document.createRange(); r.selectNodeContents(line); const box = [...r.getClientRects()]; const left = Math.min(...box.map((x) => x.left)); const right = Math.max(...box.map((x) => x.right)); return Math.round((left + right) / 2 - (well.left + well.right) / 2); })(),
        sourceText: line.textContent, horizontalScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth
      };
    });
    log({ item: 2, label, theme, width, ...facts });
    cadenceHost.dispose?.();
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    const fixture = await cadence.readFixture();
    if (items.includes(1)) { await item1(browser, fixture); }
    if (items.includes(2)) { await item2(browser); }
    if (items.includes(3)) { await workshop.item3(browser, { bundle, shot, log, label, errors }); }
    if (items.includes(5)) { await workshop.item5(browser, { bundle, shot, log, label, errors }); }
    if (items.includes(4)) { await loading.item4(browser, { bundle, shot, log, label, errors, openSidebar: (w, t, o) => openSidebar(browser, fixture, w, t, o) }); }
    if (items.includes(6)) { await loading.item6(browser, { bundle, shot, log, label, errors }); }
    if (items.includes(7)) { await loading.item7(browser, { bundle, shot, log, label, errors }); }
  } finally {
    await browser.close();
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
})();
