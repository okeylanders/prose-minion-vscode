/** Run against the built sidebar. Only the VS Code bridge is simulated. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const bundle = path.resolve(process.env.WEBVIEW_BUNDLE || 'apps/vscode-extension/dist/webview.js');
const out = path.resolve(process.argv[2] || __dirname);

function installFixture({ light, saved }) {
  const palette = {
    'editor-background': light ? '#fafafa' : '#1f1f1f', foreground: light ? '#343434' : '#e2e2e2',
    'font-family': '"Liberation Sans",sans-serif', 'editor-font-family': 'monospace', 'font-size': '13px',
    focusBorder: '#167ab8', 'button-background': '#0476b8', 'button-foreground': '#fff',
    'input-background': light ? '#fff' : '#313131', 'input-foreground': 'var(--vscode-foreground)',
    descriptionForeground: light ? '#555' : '#ccc', 'textLink-foreground': light ? '#02518d' : '#69b7ef'
  };
  for (const [key, value] of Object.entries(palette)) {
    document.body.style.setProperty('--vscode-' + key, value);
  }
  const excerpt = 'Alice counted the spoons. Three guests, four spoons. Before she could ask about the fourth, the Hatter folded his napkin into a watch.';
  const displayPath = 'chapters/tea.md';
  const source = { reportSourceRef: 'issued', uri: 'file:///novel/' + displayPath, displayPath };
  let state = saved || {
    selectedText: excerpt, sourceFound: true,
    excerptSource: { ...source, startLine: 41, endLine: 42, lineLayoutVerified: true }
  };
  const sourceKey = 'bound';
  // A report shaped as Fresh writes one: headings, bold leads, lists, a rule, a quotation, code and a table.
  const fresh = [
    '### 1. Sequential Context Assessment', '',
    '*Read on its own, from the passage alone (`chapters/tea.md`).*', '',
    '**This passage:**',
    '- **Apparent function:** Settles Alice at the table and plants the fourth spoon.',
    '- **Tension level:** Medium, rising with each unanswered question.', '',
    '> Three guests, four spoons.', '',
    '---', '',
    '### 2. Quick Diagnostic', '',
    'The extra chair drew my eye before Alice sat down. I kept waiting for its guest. **Overall: Strong.**', '',
    '| Beat | What it does | Pull |', '| --- | --- | --- |',
    '| Counting the spoons | Asks a question without a speaker | High |',
    '| Folding the napkin | Answers a different one | Medium |', '',
    '### 3. Character Engagement Audit', '',
    '**Character:** Alice',
    '1. **Investment:** High. She notices what no one explains.',
    '2. **Agency:** Reactive until she reaches for the pot.', '',
    'See [the note on tea](https://example.com/tea).'
  ].join('\n');
  let rows = [
    ['stock-and-signature', '2026-12-15T14:08:00Z', 'workshop', 0.04, 'Alice holds her breath at each unanswered question.'],
    ['fresh', '2026-12-15T14:06:00Z', 'assistant', 0.05, fresh],
    ['fresh', '2026-12-14T09:42:00Z', 'assistant', 0.02, 'The Hatter folds his napkin between questions.']
  ].map(([toolId, createdAt, origin, costUsd, markdown], index) => ({
    id: 'id-' + index, revision: 'rev-' + index, toolId, createdAt, origin, costUsd, markdown, model: 'Claude Sonnet 5',
    standing: index === 2 ? 'earlier' : 'current', ...(index === 2 && { selection: { startLine: 41, endLine: 58 } })
  }));
  window.reportRequests = [];
  window.reportExports = [];
  function postMessage(message) {
    const send = (type, result) => setTimeout(() => window.postMessage({
      type, source: 'extension.analysis', timestamp: Date.now(), payload: { requestId: message.payload.requestId, ...result }
    }, '*'), 15);
    if (message.type === 'assistant_excerpt_file_request') {
      send('assistant_excerpt_file_reply', message.payload.action === 'catalog'
        ? { kind: 'catalog', entries: [] }
        : { kind: 'file', text: 'The tea party\n\n' + excerpt + '\n\n“Time for one more,” he said.',
          source: { ...source, reportSourceRef: 'chosen', startLine: 1, endLine: 5, wholeFile: true } });
    }
    if (message.type === 'copy_result' || message.type === 'save_result') {
      window.reportExports.push(message);
      const saving = message.type === 'save_result';
      send(message.type + '_success', { toolName: message.payload.toolName, ...(saving && { filePath: 'prose-minion/assistant/fresh-3.md' }) });
    }
    if (message.type !== 'saved_reports_request') { return; }
    window.reportRequests.push(message.payload);
    const { action, id, all } = message.payload;
    const reply = result => send('saved_reports_reply', result);
    const meta = { sourceKey, displayPath, total: rows.length, durability: 'project', savesAutomatically: !window.savingOffFixture };
    if (window.sessionFixture) {
      meta.durability = 'session';
      meta.sessionReason = 'remote';
      rows[0].standing = 'unsaved';
    }
    if (action === 'source') { reply({ ...meta, kind: 'source' }); }
    if (action === 'list') {
      const filtered = rows.filter((row, i) => all || rows.findIndex(item => item.toolId === row.toolId) === i);
      const entries = filtered.map(({ markdown, ...metadata }) => metadata);
      reply({ ...meta, kind: 'list', all, entries, matching: entries.length, page: 1, pages: 1, unreadable: 0, recoveryNeeded: 0 });
    }
    if (action === 'open') {
      const { markdown, ...entry } = rows.find(item => item.id === id);
      reply({ kind: 'open', sourceKey, entry, markdown });
    }
    if (action === 'delete') {
      rows = rows.filter(item => item.id !== id);
      reply({ kind: 'deleted', sourceKey });
    }
  }
  window.acquireVsCodeApi = () => ({ getState: () => state, setState: value => { state = value; window.viewState = value; }, postMessage });
}

async function openSidebar(browser, width, mode, saved) {
  const page = await browser.newPage({
    viewport: { width, height: 890 }, deviceScaleFactor: 1, timezoneId: 'America/Chicago', locale: 'en-US'
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<!DOCTYPE html><body class="vscode-' + mode + '"><div id="root"></div></body>');
  await page.evaluate(installFixture, { light: mode === 'light', saved });
  const script = 'https://assistant.invalid/webview.js';
  await page.route('**/*', route => route.request().url() === script
    ? route.fulfill({ path: bundle, contentType: 'application/javascript' }) : route.abort());
  await page.addScriptTag({ url: script });
  return { page, errors };
}

async function capture(browser, width, mode) {
  const { page, errors } = await openSidebar(browser, width, mode);
  const button = name => page.getByRole('button', { name });
  const key = value => page.keyboard.press(value);
  async function focus(name) {
    assert.equal(await button(name).evaluate(element => element === document.activeElement), true, String(name));
  }
  async function loop(turns) {
    for (const direction of ['Shift+Tab', 'Tab']) {
      for (let i = 0; i < turns; i++) {
        await key(direction);
        assert.ok(await page.evaluate(() => document.activeElement.closest('[role=dialog]') !== null));
      }
    }
  }
  async function shot(label) {
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    assert.ok(await page.evaluate(() => Array.from(document.querySelectorAll('[role=dialog]'))
      .every(dialog => dialog.scrollWidth <= dialog.offsetWidth)));
    await page.screenshot({ path: path.join(out, [label, mode, width].join('-') + '.png'), animations: 'disabled' });
  }
  const opener = button('Saved reports (3)');
  await opener.waitFor();
  await shot('entry');
  await button('Clear excerpt source').click();
  await page.getByText(/Active file/).waitFor();
  await shot('active');
  await button('Choose file for the excerpt').click();
  await button(/Explore project folders/).click();
  await page.locator('.assistant-excerpt-file-overlay').waitFor();
  await opener.waitFor();
  await shot('whole');
  // A restart draws the same whole file from what the sidebar persisted (D5a).
  const restarted = await openSidebar(browser, width, mode, await page.evaluate(() => window.viewState));
  await restarted.page.locator('.assistant-excerpt-file-overlay').waitFor();
  await restarted.page.getByRole('button', { name: 'Saved reports (3)' }).waitFor();
  await restarted.page.screenshot({ path: path.join(out, ['whole-restarted', mode, width].join('-') + '.png'), animations: 'disabled' });
  assert.deepEqual(restarted.errors, []);
  await restarted.page.close();
  await opener.click();
  await page.getByText('Showing 2 of 3').waitFor();
  await focus('Close saved reports');
  await shot('latest');
  await key('Shift+Tab');
  await focus(/Delete Fresh/);
  await key('Tab');
  await focus('Close saved reports');
  await loop(12);
  await button('All versions').click();
  await page.getByText('Showing 3 of 3').waitFor();
  await focus('All versions');
  await shot('all');
  await button('Newest per tool').click();
  await page.getByText('Showing 2 of 3').waitFor();
  await button(/Open Fresh/).click();
  await button('Back to list').waitFor();
  // The Markdown is drawn, and the two buttons stay put while the report scrolls (D5c).
  await page.getByRole('heading', { name: '2. Quick Diagnostic' }).waitFor();
  assert.doesNotMatch(await page.getByRole('dialog').innerText(), /###|\*\*|\| ---/);
  await shot('open');
  const report = page.getByRole('region', { name: 'Fresh report' });
  const corner = await button('Copy report').boundingBox();
  await report.evaluate(element => { element.scrollTop = element.scrollHeight; });
  assert.deepEqual(await button('Copy report').boundingBox(), corner);
  await button('Copy report').click();
  await page.getByText('Copied.').waitFor();
  await button('Save a copy').click();
  await page.getByText(/Saved a copy to/).waitFor();
  await shot('open-saved');
  const [copied, saved] = await page.evaluate(() => window.reportExports.map(message => message.payload));
  assert.match(copied.content, /^### 1\. Sequential/);
  assert.equal(saved.content, copied.content);
  assert.match(saved.metadata.excerpt, /^Whole file, as read on Dec 15, 2026/);
  await loop(8);
  await key('Escape');
  await focus(/Open Fresh/);
  await button(/Delete Fresh/).click();
  await focus('Cancel');
  await shot('delete');
  await key('Shift+Tab');
  await focus('Delete report');
  await key('Tab');
  await focus('Cancel');
  await key('Escape');
  await button(/Delete Fresh/).click();
  await button('Cancel').click();
  assert.equal(await page.evaluate(() => window.reportRequests.some(item => item.action === 'delete')), false);
  await button(/Delete Fresh/).click();
  await button('Delete report').click();
  await page.getByText('Showing 2 of 2').waitFor();
  await key('Escape');
  await focus('Saved reports (2)');
  const requests = await page.evaluate(() => window.reportRequests);
  assert.deepEqual(requests.filter(item => item.action === 'source').map(item => item.excerptRef), ['issued', undefined, 'chosen']);
  // Only a `source` request names the remembered excerpt's own file (ADR 2026-12-15 D5a).
  assert.doesNotMatch(JSON.stringify(requests.map(({ excerptUri, ...rest }) => rest)), /file:|novel|sourceUri/);
  assert.ok(requests.every(item => !('excerptUri' in item) || (item.action === 'source' && item.excerptRef !== undefined)));
  await page.evaluate(() => { window.sessionFixture = true; });
  await button('Saved reports (2)').click();
  await page.getByText(/Session only. Remote workspaces/).waitFor();
  await page.getByText('From unsaved text', { exact: true }).waitFor();
  await shot('session');
  await key('Escape');
  await focus('Saved reports (2)');
  // Automatic saving off, over the whole file and then beside the active file (D4a).
  const saving = savesAutomatically => page.evaluate(value => window.postMessage({
    type: 'saved_reports_reply', source: 'extension.analysis', timestamp: Date.now(),
    payload: { kind: 'saving', savesAutomatically: value }
  }, '*'), savesAutomatically);
  await page.evaluate(() => { window.savingOffFixture = true; });
  await saving(false);
  await page.getByText(/Automatic saving is off/).waitFor();
  await shot('saving-off-whole');
  await button('Open setting').click();
  assert.equal(await page.evaluate(() => window.reportRequests.at(-1).action), 'open-setting');
  await page.locator('.assistant-excerpt-file-clear').click();
  await page.getByText(/Active file/).waitFor();
  await shot('saving-off-active');
  await saving(true);
  await page.getByText(/Automatic saving is off/).waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  console.log(mode, width, 'passed');
  await page.close();
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  try {
    for (const width of [300, 440]) {
      for (const mode of ['dark', 'light']) { await capture(browser, width, mode); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
