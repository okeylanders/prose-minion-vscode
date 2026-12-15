/**
 * The Assistant's whole-file excerpt overlay and its scrim (2.20). Renders the
 * built sidebar in Chromium with only the VS Code bridge simulated, chooses a
 * whole file (made-up *Alice* text, a long file name) so the pill and Saved
 * reports (3) sit over the box, and captures it in dark, light and High
 * Contrast at the sidebar's 300px and 440px.
 *
 *   node docs/pr-reviews/evidence/assistant-excerpt-overlay-scrim/harness.cjs [outDir] [label]
 *
 * It also checks S3: a click on the box beside the pill reaches the textarea,
 * typing ends the whole-file state, and × clears the file.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const bundle = path.resolve('apps/vscode-extension/dist/webview.js');
const out = path.resolve(process.argv[2] || __dirname);
const label = process.argv[3] || 'after';

const PALETTES = {
  dark: {
    'editor-background': '#1f1f1f', foreground: '#e2e2e2', 'input-background': '#313131',
    descriptionForeground: '#ccc', 'textLink-foreground': '#69b7ef'
  },
  light: {
    'editor-background': '#fafafa', foreground: '#343434', 'input-background': '#fff',
    descriptionForeground: '#555', 'textLink-foreground': '#02518d'
  },
  'high-contrast': {
    'editor-background': '#000000', foreground: '#ffffff', 'input-background': '#000000',
    descriptionForeground: '#ffffff', 'textLink-foreground': '#21a6ff', contrastBorder: '#6fc3df',
    contrastActiveBorder: '#f38518'
  }
};

function installFixture(palette) {
  const common = {
    'font-family': '"Liberation Sans",sans-serif', 'editor-font-family': 'monospace', 'font-size': '13px',
    focusBorder: '#167ab8', 'button-background': '#0476b8', 'button-foreground': '#fff',
    'input-foreground': 'var(--vscode-foreground)'
  };
  for (const [key, value] of Object.entries({ ...common, ...palette })) {
    document.body.style.setProperty('--vscode-' + key, value);
  }
  const chapter = [
    'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do:',
    'once or twice she had peeped into the book her sister was reading, but it had no pictures or conversations in it,',
    '“and what is the use of a book,” thought Alice, “without pictures or conversations?”',
    '',
    'So she was considering in her own mind (as well as she could, for the hot day made her feel very sleepy and stupid),',
    'whether the pleasure of making a daisy-chain would be worth the trouble of getting up and picking the daisies,',
    'when suddenly a White Rabbit with pink eyes ran close by her.'
  ].join('\n');
  const displayPath = 'drafts/wonderland/part-one/down-the-rabbit-hole/chapter-01-the-riverbank-and-the-white-rabbit.md';
  const source = { reportSourceRef: 'chosen', uri: 'file:///alice/' + displayPath, displayPath, startLine: 1, endLine: 7, wholeFile: true };
  let state = {};
  window.reportRequests = [];
  function postMessage(message) {
    const send = (type, result) => setTimeout(() => window.postMessage({
      type, source: 'extension.analysis', timestamp: Date.now(), payload: { requestId: message.payload.requestId, ...result }
    }, '*'), 15);
    if (message.type === 'assistant_excerpt_file_request') {
      send('assistant_excerpt_file_reply', message.payload.action === 'catalog'
        ? { kind: 'catalog', entries: [] }
        : { kind: 'file', text: chapter, source });
    }
    if (message.type !== 'saved_reports_request') { return; }
    const meta = { sourceKey: 'bound', displayPath, total: 3, durability: 'project' };
    if (message.payload.action === 'source') { send('saved_reports_reply', { ...meta, kind: 'source' }); }
  }
  window.acquireVsCodeApi = () => ({ getState: () => state, setState: value => { state = value; }, postMessage });
}

async function capture(browser, width, mode) {
  const page = await browser.newPage({ viewport: { width, height: 700 }, deviceScaleFactor: 2, locale: 'en-US' });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent('<!DOCTYPE html><body class="vscode-' + mode + '"><div id="root"></div></body>');
  await page.evaluate(installFixture, PALETTES[mode]);
  const script = 'https://assistant.invalid/webview.js';
  await page.route('**/*', route => route.request().url() === script
    ? route.fulfill({ path: bundle, contentType: 'application/javascript' }) : route.abort());
  await page.addScriptTag({ url: script });
  const button = name => page.getByRole('button', { name });

  await button('Choose file for the excerpt').click();
  await button(/Explore project folders/).click();
  const overlay = page.locator('.assistant-excerpt-file-overlay');
  await overlay.waitFor();
  await button('Saved reports (3)').waitFor();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
  const card = page.locator('.input-container').first();
  await card.screenshot({ path: path.join(out, ['whole', mode, width, label].join('-') + '.png'), animations: 'disabled' });

  const facts = await page.evaluate(() => {
    const area = document.querySelector('.assistant-excerpt-box textarea');
    const scrim = document.querySelector('.assistant-excerpt-file-overlay');
    const style = getComputedStyle(scrim);
    const a = area.getBoundingClientRect();
    const s = scrim.getBoundingClientRect();
    // A point on the box beside the pill and the button: the scrim must let it through.
    const hit = document.elementFromPoint(a.left + 8, a.top + 8);
    return {
      background: style.backgroundColor, backdrop: style.backdropFilter, pointerEvents: style.pointerEvents,
      scrimInsideBorder: s.left > a.left && s.right < a.right && s.top > a.top && s.bottom <= a.bottom,
      hitIsTextarea: hit === area
    };
  });
  console.log(JSON.stringify({ label, mode, width, ...facts }));
  if (label === 'after') {
    assert.equal(facts.pointerEvents, 'none');
    assert.equal(facts.hitIsTextarea, true);
    assert.equal(facts.scrimInsideBorder, true);
    assert.equal(facts.backdrop, mode === 'high-contrast' ? 'none' : 'blur(3px)');
    // S3: × clears the file.
    await button(/^Clear drafts\//).click();
    await overlay.waitFor({ state: 'detached' });
    // S3: typing in the box ends the whole-file state.
    await button('Choose file for the excerpt').click();
    await button(/Explore project folders/).click();
    await overlay.waitFor();
    const area = page.locator('.assistant-excerpt-box textarea');
    await area.click({ position: { x: 8, y: 8 } });
    await page.keyboard.type('!');
    await overlay.waitFor({ state: 'detached' });
  }
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN });
  try {
    for (const mode of ['dark', 'light', 'high-contrast']) {
      for (const width of [300, 440]) { await capture(browser, width, mode); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
