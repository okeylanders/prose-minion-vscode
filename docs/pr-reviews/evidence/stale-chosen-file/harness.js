/*
 * A chosen file reloaded at each run, and a report that wasn't saved (ADR 2026-12-15 D4b).
 *
 *   node harness.js <webview.js> <outDir>
 *
 * Renders the built bundle under Dark Modern, Light Modern and High Contrast:
 *   sidebar (300 and 440 px): the reloaded result with its not-saved line, a reload that takes a while, and a refused one
 *   workshop (760 and 1240 px): the writer's report and a persona's, each with its line
 * Writes <shot>.png and facts.json (each line's words and contrast, and any sideways scroll). Made-up Alice text only.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const colors = (bg, fg, muted, button, border) => ({
  'editor-background': bg, 'sideBar-background': bg, foreground: fg, descriptionForeground: muted, 'button-background': button,
  'button-foreground': '#ffffff', 'input-background': bg, 'input-foreground': fg, focusBorder: border
});
const THEMES = {
  dark: ['vscode-dark', colors('#1f1f1f', '#cccccc', '#9d9d9d', '#0078d4', '#0078d4')],
  light: ['vscode-light', colors('#ffffff', '#3b3b3b', '#3b3b3b', '#005fb8', '#005fb8')],
  hc: ['vscode-high-contrast', { ...colors('#000000', '#ffffff', '#ffffff', '#000000', '#f38518'), contrastBorder: '#6fc3df', contrastActiveBorder: '#f38518' }]
};
const source = { uri: 'file:///novel/chapters/alice-ch3.md', displayPath: 'chapters/alice-ch3.md', wholeFile: true, startLine: 1, endLine: 3 };
const STATE = { selectedText: 'Alice waited by the door.', excerptSource: source };
const html = (theme, attrs) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { ${Object.entries(THEMES[theme][1]).map(([key, value]) => `--vscode-${key}: ${value};`).join(' ')}
--vscode-font-family: sans-serif; --vscode-font-size: 13px; background: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style>
</head><body class="${THEMES[theme][0]}"><div id="root" ${attrs}></div><script>
  window.__posted = [];
  window.__pmVsCodeApi = { postMessage: (m) => window.__posted.push(m), getState: () => (${JSON.stringify(STATE)}), setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script><script src="file://${path.resolve(bundle)}"></script></body></html>`;
const post = (page, type, payload) => page.evaluate((m) => window.postMessage(m, '*'), { type, source: 'extension.harness', timestamp: 1, payload });

const REPORT = '### The door\n\nThe pause before she opens it does its work. Let the garden arrive a beat later.';
const report = (id, extra) => ({ id, role: 'assistant', kind: 'tool_run', participant: 'tool', artifact: 'tool_report', toolId: 'prose', toolLabel: 'Prose',
  reportTurnId: id, content: REPORT, timestamp: 2, excerptVersion: 1, reportNotSaved: 'text-mismatch', ...extra });
const TURNS = [report('turn-1'), report('turn-2', { toolId: 'fresh', toolLabel: 'Fresh', reportNotSaved: 'result-incomplete', capability: {
  operation: 'analysis.run', status: 'success', requestSummary: 'Fresh', requestedByPersonaId: 'jill', invokedBy: { kind: 'host' } } })];
const SESSION = {
  session: {
    scope: 'open', participantSubjectReady: true, excerptVersion: 1, replacementCount: 0, roomRevision: 1, contextRevision: 0, contextAttachments: [],
    pendingMessageAttachments: [], widgetConfigs: [], standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns: TURNS,
    turnRewindability: {}, totalTurns: TURNS.length, truncatedTurns: 0, roomHasMemory: true,
    participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
    conversationBehavior: { mode: 'workshop' }
  },
  writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
};

const press = async (page) => {
  const asked = await page.evaluate(() => window.__posted.find((m) => m.type === 'saved_reports_request')?.payload.requestId);
  await post(page, 'saved_reports_reply', { requestId: asked, kind: 'source', sourceKey: 'k', displayPath: source.displayPath, total: 2, durability: 'project', savesAutomatically: true });
  await page.getByRole('button', { name: 'Prose', exact: true }).click();
  return page.evaluate(() => window.__posted.filter((m) => m.payload?.action === 'reload').pop().payload.requestId);
};
const DRIVERS = {
  async 'sidebar-result'(page) {
    const requestId = await press(page);
    await post(page, 'assistant_excerpt_file_reply', { requestId, kind: 'file', text: 'Alice opened the door.\nThe garden was empty.', source, unsaved: true });
    await post(page, 'stream_started', { requestId: 'run', domain: 'analysis' });
    await post(page, 'stream_complete', { requestId: 'run', domain: 'analysis', content: REPORT, cancelled: false });
    await post(page, 'analysis_result', { result: REPORT, toolName: 'prose_analysis' });
    await post(page, 'analysis_report_not_saved', { requestId: 'run', reason: 'text-mismatch' });
  },
  async 'sidebar-slow'(page) { await press(page); await page.waitForTimeout(400); },
  async 'sidebar-refused'(page) {
    const requestId = await press(page);
    await post(page, 'assistant_excerpt_file_reply', { requestId, kind: 'refused',
      message: 'Couldn’t reload alice-ch3.md, so nothing was sent. It may have been moved, renamed or deleted. To run on the text shown here, clear the file with ×.' });
  },
  async workshop(page) { await post(page, 'workshop_session_state', SESSION); }
};
const LINES = '[role="status"], .report-not-saved, .pm-ws-turn-fallback';
/** One line's words, with its text colour against the commonest colour in its own picture: what is really painted behind it. */
const measure = async (element) => {
  const picture = (await element.screenshot()).toString('base64');
  return element.evaluate(async (node, data) => {
    const canvas = document.createElement('canvas');
    const paint = canvas.getContext('2d', { willReadFrequently: true });
    const light = (rgb) => rgb.map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    paint.fillStyle = getComputedStyle(node).color;
    paint.fillRect(0, 0, 1, 1);
    const ink = [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3);
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    canvas.width = image.width; canvas.height = image.height;
    paint.drawImage(image, 0, 0);
    const pixels = paint.getImageData(0, 0, image.width, image.height).data;
    const seen = new Map();
    for (let at = 0; at < pixels.length; at += 4) { const key = pixels.slice(at, at + 3).join(); seen.set(key, (seen.get(key) || 0) + 1); }
    const behind = [...seen].sort((x, y) => y[1] - x[1])[0][0].split(',').map(Number);
    const [a, b] = [light(ink), light(behind)].sort((x, y) => y - x);
    return { text: node.textContent.trim(), contrast: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100 };
  }, picture);
};

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const failures = [];
  for (const theme of Object.keys(THEMES)) {
    for (const shot of Object.keys(DRIVERS)) {
      const workshop = shot === 'workshop';
      for (const width of workshop ? [760, 1240] : [300, 440]) {
        const name = `${shot}-${theme}-${width}`;
        const file = path.resolve(outDir, `.${name}.html`);
        fs.writeFileSync(file, html(theme, workshop ? 'data-pm-surface="workshop" data-pm-frame="fulltab"' : 'style="padding:8px"'));
        const page = await browser.newPage({ viewport: { width, height: workshop ? 1150 : shot === 'sidebar-result' ? 1750 : 1150 }, deviceScaleFactor: 2 });
        page.setDefaultTimeout(5000);
        page.on('pageerror', (error) => failures.push(`${name}: ${error}`));
        await page.goto(`file://${file}`);
        await page.waitForTimeout(300);
        await post(page, 'settings_data', { settings: { 'ui.theme': 'follow-vscode' } });
        await DRIVERS[shot](page);
        await page.waitForTimeout(300);
        await page.screenshot({ path: path.join(outDir, `${name}.png`) });
        const said = [];
        for (const line of await page.locator(LINES).filter({ hasText: /reload|Report not saved/i }).all()) { said.push(await measure(line)); }
        facts[name] = { lines: said, sideways: await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth) };
        if (facts[name].sideways || !facts[name].lines.length || facts[name].lines.some((line) => line.contrast < 4.5)) { failures.push(name); }
        await page.close();
        fs.unlinkSync(file);
      }
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
  console.log(Object.entries(facts).map(([name, { lines, sideways }]) => `${name} ${lines.map((line) => line.contrast)} ${sideways ? 'SIDEWAYS' : ''}`).join('\n'));
  if (failures.length) { console.error('FAILED', failures.join('\n')); process.exit(1); }
})();
