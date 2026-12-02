// Run from the repository root after npm run build:
// node docs/pr-reviews/evidence/cadence-sidebar/cadence-measured-layout.js /tmp/cadence-layout
// Pass a built webview.js as the second argument to inspect packaged bytes.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright');
const { buildHost, defaultBundle, openSidebar, readFixture } = require('./sidebar-harness');

async function toolbarFacts(page, width) {
  const bar = page.getByRole('tablist', { name: 'Metrics tools' });
  const tabs = await bar.getByRole('tab').evaluateAll(nodes => nodes.map(node => {
    const { left, top, right } = node.getBoundingClientRect();
    return { name: node.textContent.trim(), left: Math.round(left), top: Math.round(top), right: Math.round(right) };
  }));
  assert.deepEqual(tabs.map(tab => tab.name), ['Prose Statistics', 'Style Flags', 'Word Frequency', 'Cadence']);
  const rows = [...new Set(tabs.map(tab => tab.top))];
  assert.deepEqual(rows.map(top => tabs.filter(tab => tab.top === top).length), width <= 380 ? [2, 2] : [4], 'Metrics toolbar row sizes');
  for (const tab of tabs) { assert.ok(tab.left >= 0 && tab.right <= width, tab.name + ' extends beyond the viewport'); }
  if (width <= 380) { assert.equal(tabs[0].left, tabs[2].left); assert.equal(tabs[1].left, tabs[3].left); }
  return tabs;
}

async function assertFit(page) {
  const boxes = await page.locator('html, body, .app-container, .app-main, .tab-content, .pm-cad-view, .pm-cad-s').evaluateAll(nodes =>
    nodes.filter(node => node.clientWidth > 0).map(node => ({
      name: node.className || node.tagName, width: node.clientWidth, content: node.scrollWidth
    })));
  for (const box of boxes) {
    assert.ok(box.content <= box.width + 1, box.name + ' overflows: ' + box.content + ' > ' + box.width);
  }
  return boxes;
}

async function checkDrawnWords(page, sentences) {
  const expected = sentences.flatMap(sentence => sentence.words.map((word, index) => ({
    id: sentence.id + '/' + (index + 1), spelling: word.spelling, stress: word.stress, decorative: true, below: true
  })));
  const actual = await page.locator('.pm-cad-list [data-cadence-word]').evaluateAll(nodes => nodes.map(word => {
    const marks = word.closest('.pm-cad-w').querySelector('.pm-cad-b');
    const stress = Array.from(marks.querySelectorAll('i'), mark => {
      if (mark.classList.contains('bq')) { return mark.textContent; }
      return mark.className.slice(1);
    }).join('');
    return {
      id: word.dataset.cadenceWord, spelling: word.textContent, stress,
      decorative: marks.getAttribute('aria-hidden') === 'true',
      below: marks.getBoundingClientRect().top >= word.getBoundingClientRect().bottom - 1
    };
  }));
  assert.deepEqual(actual, expected, 'Each frozen word keeps its own measured beats underneath it');
}

async function assertFocused(button) {
  await button.evaluate(node => {
    if (node !== document.activeElement) { throw new Error('Unexpected focus while navigating: ' + document.activeElement?.textContent); }
  });
}

async function inspect(browser, fixture, hostFactory, bundle, out, width, theme) {
  const { page, host, errors, close } = await openSidebar(browser, fixture, hostFactory, { bundle, width, theme });
  const label = width + '-' + theme;
  try {
    assert.equal(await page.locator('.app-container').getAttribute('data-pm-theme'), 'follow');
    const palette = await page.evaluate(() => ({
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      focus: getComputedStyle(document.body).getPropertyValue('--vscode-focusBorder').trim()
    }));
    assert.equal(palette.reduced, true);
    assert.equal(palette.focus, fixture.themes[theme]['--vscode-focusBorder']);

    const toolbar = await toolbarFacts(page, width);
    const source = page.getByRole('tablist', { name: 'What Cadence reads' });
    const file = source.getByRole('tab', { name: 'Read the active file' });
    const selection = source.getByRole('tab', { name: 'Read the selection' });
    await file.focus();
    await page.keyboard.press('Enter');
    await page.getByText(/the whole file/).waitFor();
    await selection.focus();
    await page.keyboard.press('Space');
    await page.getByText(/lines 41–47/).waitFor();
    const before = host.replies.filter(message => message.type === 'cadence_source').length;
    host.editorChanged();
    // Wait for the asynchronous host/editor subscription itself, including its production debounce.
    const limit = Date.now() + 5000;
    while (host.replies.filter(message => message.type === 'cadence_source').length <= before) {
      assert.ok(Date.now() < limit, 'Missing refreshed source preview');
      await delay(20);
    }
    assert.equal(host.requests.filter(message => message.type === 'cadence_measure').length, 0);
    assert.equal(host.dictionaryLoads, 0, 'source changes touched the dictionary before Measure');
    await assertFit(page);

    const measure = page.getByRole('button', { name: 'Measure', exact: true });
    await measure.focus();
    await page.keyboard.press('Enter');
    await page.getByText('Loading the pronunciation table…', { exact: true }).waitFor();
    const progress = page.getByRole('status').filter({ hasText: 'Loading the pronunciation table…' });
    assert.equal(await progress.evaluate(node => node.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length), 0);
    host.releaseDictionary();
    await page.getByRole('button', { name: 'Measure again', exact: true }).waitFor();
    const result = host.replies.find(message => message.type === 'cadence_measure_result')?.payload;
    assert.equal(result?.status, 'measured');
    const snapshot = result.snapshot;
    assert.deepEqual(snapshot.sentences.map(sentence => sentence.id), fixture.sentences.map(sentence => sentence.id));
    assert.equal(snapshot.sentences[3].syllables, 32);
    assert.equal(snapshot.sentences[0].stress, '01010101');
    assert.equal(host.dictionaryLoads, 1);
    assert.equal(host.requests.filter(message => message.type === 'cadence_measure').length, 1);

    await checkDrawnWords(page, snapshot.sentences);
    const buttons = snapshot.sentences.map(sentence => page.getByRole('button', { name: sentence.id.split(':')[1], exact: true }));
    const stops = await Promise.all(buttons.map(button => button.evaluate(node => node.tabIndex)));
    assert.deepEqual(stops, buttons.map((_, index) => index === 0 ? 0 : -1));
    const one = buttons[0];
    await one.focus();
    await page.keyboard.press('ArrowDown');
    await assertFocused(buttons[1]);
    await page.keyboard.press('End');
    await assertFocused(buttons.at(-1));
    await page.keyboard.press('Home');
    await assertFocused(one);
    await page.keyboard.press('Space');
    assert.equal(await one.getAttribute('aria-expanded'), 'true');
    await page.getByRole('button', { name: 'Show in editor' }).waitFor();
    await page.keyboard.press('Enter');
    assert.equal(await one.getAttribute('aria-expanded'), 'false');
    const focus = await one.evaluate(node => {
      const style = getComputedStyle(node);
      return { visible: node.matches(':focus-visible'), outline: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor };
    });
    assert.ok(focus.visible && focus.outline !== 'none' && parseFloat(focus.width) > 0, 'Missing visible keyboard focus');
    // From a sentence ID, Tab reaches its unknown word. Escape closes the
    // actual host-backed sheet and restores focus to the word that opened it.
    for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowDown'); }
    await assertFocused(buttons[3]);
    await page.keyboard.press('Tab');
    const unknown = page.getByRole('button', { name: 'Say how Quillaby’s is stressed', exact: true });
    await assertFocused(unknown);
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('group', { name: 'How Quillaby is stressed' });
    await sheet.waitFor();
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'hidden' });
    await assertFocused(unknown);
    await one.focus();

    const switches = ['Sags', 'Pileups', 'Breaths', 'Twins'];
    for (const name of switches) { assert.equal(await page.getByRole('checkbox', { name, exact: true }).isChecked(), true); }
    const sag = page.getByRole('checkbox', { name: 'Sags', exact: true });
    assert.ok(await page.locator('.pm-cad-list .in-sag').count() > 0);
    await sag.uncheck();
    assert.equal(await page.locator('.pm-cad-list .in-sag').count(), 0);
    await sag.check();
    await one.focus();
    const boxes = await assertFit(page);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, 'measured-' + label + '.png'), animations: 'disabled', caret: 'hide' });
    assert.deepEqual(errors, []);
    return { width, theme, toolbar, focus, boxes, dictionaryLoads: host.dictionaryLoads, measuredSentenceIds: snapshot.sentences.map(s => s.id) };
  } catch (error) {
    await page.screenshot({ path: path.join(out, 'failure-' + label + '.png') });
    const state = await page.locator('body').innerText();
    throw new Error(label + ': ' + error.message + '\nBrowser errors: ' + JSON.stringify(errors) + '\n' + state.slice(0, 1300));
  } finally {
    await close();
  }
}

async function main() {
  const [outArg, bundleArg = defaultBundle] = process.argv.slice(2);
  if (!outArg) { throw new Error('Usage: node cadence-measured-layout.js <output-directory> [webview.js]'); }
  const out = path.resolve(outArg);
  const bundle = path.resolve(bundleArg);
  await fs.mkdir(out, { recursive: true });
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'pm-cadence-evidence-'));
  let browser;
  try {
    const fixture = await readFixture();
    const { createHost } = await buildHost(temp);
    const executablePath = process.env.CHROMIUM_PATH || (require('node:fs').existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
    browser = await chromium.launch({ executablePath });
    const facts = [];
    for (const width of [300, 380, 381, 440]) {
      for (const theme of ['dark', 'light']) { facts.push(await inspect(browser, fixture, createHost, bundle, out, width, theme)); }
    }
    const sha256 = createHash('sha256').update(await fs.readFile(bundle)).digest('hex');
    await fs.writeFile(path.join(out, 'measured-layout.json'), JSON.stringify({ sha256, chromium: browser.version(), facts }, null, 2) + '\n');
    console.log('Passed all eight measured layouts and keyboard checks. Bundle SHA-256: ' + sha256);
  } finally {
    await browser?.close();
    await fs.rm(temp, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
