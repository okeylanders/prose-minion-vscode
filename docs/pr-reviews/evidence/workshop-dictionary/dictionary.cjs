/** Run against the built sidebar. Only the VS Code bridge is simulated. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const bundle = path.resolve('apps/vscode-extension/dist/webview.js');
const out = path.resolve(process.argv[2] || __dirname);

function installFixture({ light, virtual }) {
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
  const entries = [
    { word: 'watch', contextPreview: 'The Hatter checked his watch between questions.', origin: 'workshop', mode: 'fast' },
    { word: 'riddle', contextPreview: 'A riddle without an answer.', relativePath: 'chapters/tea.md', mode: 'standard' },
    { word: 'hatter', contextPreview: 'The Hatter poured another cup.', origin: 'workshop', mode: 'standard' }
  ].map((entry, i) => ({ ...entry, id: 'lookup-' + i, modelIds: ['reader'], includeEncyclopedia: false,
    includePalettes: false, createdAt: new Date(Date.UTC(2026, 11, 15, 14, 45 - i * 3)).toISOString() }));
  const postMessage = message => {
    if (message.type !== 'request_dictionary_history') { return; }
    setTimeout(() => window.dispatchEvent(new MessageEvent('message', { data: {
      type: 'dictionary_history', source: 'extension.dictionary', timestamp: 1,
      payload: { entries, limit: 500, durability: virtual ? { kind: 'session', reason: 'provider' }
        : { kind: 'project', displayPath: 'prose-minion/history/dictionary.json' } }
    } })), 20);
  };
  let state = {};
  window.acquireVsCodeApi = () => ({ getState: () => state, setState: value => { state = value; }, postMessage });
}

async function capture(browser, width, mode, virtual = false) {
  const page = await browser.newPage({
    viewport: { width, height: 890 }, deviceScaleFactor: 1, timezoneId: 'America/Chicago', locale: 'en-US'
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<!DOCTYPE html><body class="vscode-' + mode + '"><div id="root"></div></body>');
  await page.evaluate(installFixture, { light: mode === 'light', virtual });
  const script = 'https://assistant.invalid/webview.js';
  await page.route('**/*', route => route.request().url() === script
    ? route.fulfill({ path: bundle, contentType: 'application/javascript' }) : route.abort());
  await page.addScriptTag({ url: script });
  await page.getByRole('tab', { name: 'Dictionary' }).click();
  await page.getByRole('button', { name: 'Lookup history' }).click();
  await page.locator('.pm-dictionary-history-badge').first().waitFor();
  const origins = page.getByRole('dialog').getByText('Workshop', { exact: true });
  assert.equal(await origins.count(), 2);
  assert.equal(await page.locator('.pm-dictionary-history-row').count(), 3);
  const label = await page.locator('.pm-dictionary-history-durability').innerText();
  if (virtual) {
    assert.equal(label.trim(), 'History for this virtual folder stays in this window.');
  } else {
    assert.match(label, /prose-minion\/history\/dictionary\.json/);
  }
  assert.deepEqual(errors, []);
  await page.screenshot({ path: path.join(out, 'dictionary-' + (virtual ? 'virtual-' : '') + mode + '-' + width + '.png'), animations: 'disabled' });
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
    await capture(browser, 300, 'dark', true);
    await capture(browser, 440, 'light', true);
  } finally { await browser.close(); }
})();
