/*
 * 2.21.1 cost lines: a reply's call table and the Reports tab's rows, drawn by
 * the built webview bundle in Chromium under VS Code's Dark Modern, Light
 * Modern and High Contrast themes, and measured.
 *
 *   node harness.js <webview.js> <outDir> <before|after>
 *
 * Popover (500, 900, 1240 px): the README plate's mixed reply, and a harder
 * one with six- and seven-digit counts and the longest call name.
 * Reports tab (480, 760, 1240 px): own-key, mixed and unavailable costs,
 * grouped by file and by date.
 *
 * Measured, never judged by eye: a word is broken when one run of characters
 * with no space or hyphen sits on two lines; a cost is whole when every box of
 * its text is inside the row's line and the dialog. facts-<label>.json holds
 * the numbers. With "after", any fault exits 1. Made-up Alice text.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir, label] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const NOW = Date.UTC(2026, 11, 23, 15);
const VSCODE = {
  dark: ['vscode-dark', { 'editor-background': '#1f1f1f', foreground: '#cccccc', descriptionForeground: '#9d9d9d',
    'button-background': '#0078d4', 'button-foreground': '#ffffff', focusBorder: '#0078d4' }],
  light: ['vscode-light', { 'editor-background': '#ffffff', foreground: '#3b3b3b', descriptionForeground: '#3b3b3b',
    'button-background': '#005fb8', 'button-foreground': '#ffffff', focusBorder: '#005fb8' }],
  hc: ['vscode-high-contrast', { 'editor-background': '#000000', foreground: '#ffffff', descriptionForeground: '#ffffff',
    'button-background': '#000000', 'button-foreground': '#ffffff', contrastBorder: '#6fc3df',
    contrastActiveBorder: '#f38518', focusBorder: '#f38518' }]
};

const view = (text, figure, payer, byok = true) => ({
  text, figure, payer, complete: true, approximate: text.startsWith('≈'), byok, parts: [], estimatedCalls: 0, unavailableCalls: 0
});
const call = (purpose, promptTokens, cachedPromptTokens, outputTokens, extra = {}) => ({
  purpose, requestedModelId: 'anthropic/claude-sonnet-5.6', calledServiceTier: 'standard', promptTokens, cachedPromptTokens, outputTokens, ...extra
});
const PLATE = '≈ $0.0426: ≈ $0.0264 estimated, billed to your Anthropic key; $0.006 billed to your OpenAI key; $0.0102 billed by OpenRouter';
const HARD = '≈ $1.8426: ≈ $1.8264 estimated, billed to your Anthropic and OpenAI keys; $0.0162 billed by OpenRouter';
const REPLIES = {
  plate: {
    calls: [call('reply', 6900, 6100, 1480), call('reply', 2400, 0, 310), call('reply', 2900, 0, 420, { reasoningTokens: 0 })],
    cost: { total: view(PLATE, '≈ $0.0426', 'your keys + OpenRouter'), calls: [
      view('≈ $0.0264, estimated, billed to your Anthropic key', '≈ $0.0264', 'your Anthropic key'),
      view('$0.006, billed to your OpenAI key', '$0.006', 'your OpenAI key'), view('$0.0102', '$0.0102', 'OpenRouter', false)] }
  },
  hard: {
    calls: [call('reply', 1284400, 1061200, 11480, { reasoningTokens: 10240 }), call('capability-follow-up', 412400, 0, 9310),
      call('correction', 422900, 402100, 10420, { reasoningTokens: 8192 })],
    cost: { total: view(HARD, '≈ $1.8426', 'your keys + OpenRouter'), calls: [
      view('≈ $1.4264, estimated, billed to your Anthropic key', '≈ $1.4264', 'your Anthropic key'),
      view('≈ $0.4000, estimated, billed to your OpenAI key', '≈ $0.4000', 'your OpenAI key'), view('$0.0162', '$0.0162', 'OpenRouter', false)] }
  }
};
const turnsOf = ({ calls, cost }) => [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'Check the chapter for the cups.', timestamp: NOW, excerptVersion: 0 },
  { id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill',
    content: 'Seven cups, one of them chipped, and the Dormouse asleep in the teapot.', timestamp: NOW, excerptVersion: 0, inferenceCalls: calls, costView: cost }
];
const snapshot = (turns) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1, payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1, contextRevision: 0,
      contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [], standingDirectives: [], todos: [], bookmarks: [], reactions: [],
      turns, turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
  }
});

let ids = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`;
const TEA = 'chapters/book-1/07-a-mad-tea-party.md';
const KEY = uuid();
const row = (toolId, at, origin, standing, cost, extra = {}) => ({
  id: uuid(), revision: 'a'.repeat(64), fileKey: KEY, toolId, origin, createdAt: at, model: 'anthropic/claude-sonnet-5.6', standing, ...(cost && { cost }), ...extra
});
const ownKey = view('$0.06, billed to your Anthropic key', '$0.06', 'your Anthropic key');
const mixed = view(PLATE, '≈ $0.0426', 'your keys + OpenRouter');
const REPORTS = {
  kind: 'page', walkKey: '11111111-1111-4111-8111-111111111111', durability: 'project',
  coverage: { filesRead: 1, filesListed: 1, listingCut: false, unreadable: 0, recoveryNeeded: 0, done: true },
  files: [{ fileKey: KEY, displayPath: TEA, rows: [
    row('restraint-and-resonance', '2026-12-23T14:08:00.000Z', 'assistant', 'current', ownKey, { costUsd: 0 }),
    row('restraint-and-resonance', '2026-12-20T09:12:00.000Z', 'workshop', 'earlier', ownKey, { costUsd: 0, selection: { startLine: 1141, endLine: 1158 } }),
    row('fresh', '2026-12-22T10:17:00.000Z', 'batch', 'current', mixed, { costUsd: 0.0102 }),
    row('dialogue', '2026-12-21T09:42:00.000Z', 'assistant', 'earlier', undefined, { selection: { startLine: 41, endLine: 58 } })
  ] }]
};

const html = (theme) => {
  const [body, colours] = VSCODE[theme];
  const vars = Object.entries(colours).map(([k, v]) => `--vscode-${k}: ${v};`).join(' ');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { ${vars} --vscode-font-family: sans-serif; --vscode-font-size: 13px;
background-color: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style></head>
<body class="${body}"><div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div><script>
  Date.now = () => ${NOW};
  window.__pmVsCodeApi = { getState: () => undefined, setState: () => {}, postMessage: (m) => {
    if (m.type === 'workshop_report_browser_request' && m.payload.action === 'page') {
      setTimeout(() => window.postMessage({ type: 'workshop_report_browser_reply', source: 'extension.workshop', timestamp: 1,
        payload: { ...${JSON.stringify(REPORTS)}, requestId: m.payload.requestId } }, '*'), 0);
    } } };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script><script src="file://${path.resolve(bundle)}"></script></body></html>`;
};

/** In the page: words split over two lines inside `root`. */
const brokenWords = (root) => {
  const found = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement.getClientRects().length || node.parentElement.closest('.pm-ws-visually-hidden')) { continue; }
    for (const match of node.data.matchAll(/[^\s-]+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      if (new Set([...range.getClientRects()].map(box => Math.round(box.top))).size > 1) { found.push(match[0]); }
    }
  }
  return found;
};

async function popover(tab, name) {
  await tab.evaluate(m => window.postMessage(m, '*'), snapshot(turnsOf(REPLIES[name])));
  await tab.locator('.pm-ws-turn-usage-line').focus();
  const tip = tab.locator('.pm-ws-usage-tip:not([hidden])');
  await tip.waitFor();
  await tab.waitForTimeout(150);
  const facts = await tip.evaluate((node, source) => {
    const scroller = node.querySelector('.pm-ws-usage-table-scroll');
    const box = node.getBoundingClientRect();
    return {
      broken: eval(source)(node), popoverWidth: Math.round(box.width),
      sideways: Math.max(scroller.scrollWidth - scroller.clientWidth, node.scrollWidth - node.clientWidth),
      inside: box.left >= 0 && box.right <= window.innerWidth, total: node.querySelector('tfoot td:last-child').textContent
    };
  }, `(${brokenWords})`);
  return { facts, clip: await tip.boundingBox(), fault: facts.broken.length > 0 || facts.sideways > 0 || !facts.inside };
}

async function reports(tab, name) {
  await tab.evaluate(m => window.postMessage(m, '*'), snapshot([]));
  await tab.getByRole('button', { name: 'Sessions' }).click();
  await tab.getByText('Saved reports…').click();
  await tab.locator('.pm-ws-reports-modal .pm-ws-session-browser-row').first().waitFor();
  if (name === 'by-file') { await tab.getByRole('button', { name: '1 earlier version' }).click(); }
  else {
    await tab.getByRole('radio', { name: /^All versions/ }).click();
    await tab.locator('.pm-ws-sessions-group-control button', { hasText: 'Date' }).click();
  }
  await tab.waitForTimeout(200);
  const facts = await tab.locator('.pm-ws-reports-modal').evaluate((node, source) => ({
    rows: [...node.querySelectorAll('.pm-ws-session-row-meta')].map((line) => {
      const cost = line.lastElementChild;
      const range = document.createRange();
      range.selectNodeContents(cost);
      const outer = line.getBoundingClientRect();
      const hidden = [...range.getClientRects()].some(box => box.right > outer.right + 0.5 || box.left < outer.left - 0.5 || box.bottom > outer.bottom + 1);
      return { cost: cost.textContent, whole: !hidden, broken: eval(source)(line) };
    }),
    sideways: document.documentElement.scrollWidth > window.innerWidth
      || [...node.querySelectorAll('*')].some(el => /auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth)
  }), `(${brokenWords})`);
  return { facts, clip: await tab.locator('.pm-ws-reports-modal').boundingBox(),
    fault: facts.sideways || facts.rows.some(r => !r.whole || r.broken.length > 0) };
}

const JOBS = [
  ...[500, 900, 1240].flatMap(width => ['plate', 'hard'].map(name => ({ kind: 'popover', width, name, run: popover }))),
  ...[480, 760, 1240].flatMap(width => ['by-file', 'by-date'].map(name => ({ kind: 'reports', width, name, run: reports })))
];

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const faults = [];
  await Promise.all(Object.keys(VSCODE).map(async (theme) => {
    const file = path.resolve(outDir, `page-${label}-${theme}.html`);
    fs.writeFileSync(file, html(theme));
    for (const { kind, width, name, run } of JOBS) {
      const key = `${kind}-${name}-${theme}-${width}`;
      const tab = await browser.newPage({ viewport: { width, height: 1500 }, deviceScaleFactor: 2, locale: 'en-US', timezoneId: 'UTC' });
      tab.on('pageerror', error => faults.push(`${key}: ${error.message}`));
      await tab.goto(`file://${file}`);
      await tab.waitForTimeout(250);
      await tab.evaluate(() => window.postMessage({ type: 'settings_data', source: 'extension.test', timestamp: 1, payload: { settings: { 'ui.theme': 'follow-vscode' } } }, '*'));
      const result = await run(tab, name);
      facts[key] = result.facts;
      if (result.fault) { faults.push(`${key}: ${JSON.stringify(result.facts)}`); }
      await tab.screenshot({ path: path.join(outDir, `${key}-${label}.png`), clip: result.clip });
      await tab.close();
    }
    fs.unlinkSync(file);
  }));
  await browser.close();
  const sorted = Object.fromEntries(Object.keys(facts).sort().map(key => [key, facts[key]]));
  fs.writeFileSync(path.join(outDir, `facts-${label}.json`), JSON.stringify(sorted, null, 1) + '\n');
  console.log(`${label}: ${Object.keys(facts).length} states, ${faults.length} with a fault`);
  if (label === 'after' && faults.length) { console.error(faults.join('\n')); process.exit(1); }
})();
