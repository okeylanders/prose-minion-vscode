/* Production Cadence dictionary, Scansion reports, Assistant tool service and compiled sidebar.
 * Only the model's answer is scripted. Run from the repository root with dist built. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { launch, openSidebar, post } = require('./workshop');
const { loadHost } = require('./host');
const { captureHelp } = require('./helpEvidence');
loadHost();
const { CadenceService } = require('@services/measurement/CadenceService');
const { ScansionReports } = require('@services/analysis/scansion/ScansionReports');
const { AssistantToolService } = require('@services/analysis/AssistantToolService');
const output = path.join(__dirname, '14-scansion');
const text = 'Alice turned\nthe page.\nThe hare was gone.\nShe sat down.';
const source = { uri: 'file:///garden/chapters/alice.md', displayPath: 'chapters/alice.md', startLine: 40, endLine: 43 };
async function analyze(kind) {
  const known = kind !== 'unlocated';
  const cite = known ? 'S2 (line 42)' : 'S2';
  const stopped = kind === 'stopped';
  const model = '## Quick Diagnostic\n\n' + cite + ' gives the absence its own beat.' +
    '\n\n## Sample revision\n\n' + (stopped ? '```text\nThe hare had' : 'The line has four syllables.\n\n```text\nThe chair stood empty.\n```');
  const abort = new AbortController();
  const engine = { runInitial: async ({ options }) => {
    options?.onToken?.(model);
    if (stopped) abort.abort();
    return { content: model, usedGuides: [], requestedResources: [], artifacts: [], finishReason: stopped ? 'length' : 'stop', cancelled: stopped,
      conversationId: 'garden', usage: { promptTokens: 40, completionTokens: 20, totalTokens: 60 } };
  } };
  const manager = { ensureInitialized: async () => {}, getEngine: () => engine, createGuideCapability: () => ({}),
    createWorkshopToolContextCapability: () => ({}), setStatusCallback() {} };
  const service = new AssistantToolService(manager, { getPromptLoader: () => ({ loadSharedPrompts: async () => '', loadPrompts: async () => '' }) },
    { getOptions: () => ({ includeCraftGuides: false, temperature: 0.7, maxTokens: 1000 }) }, '', { appendLine() {} });
  const cadence = new CadenceService(() => fs.readFile('apps/vscode-extension/resources/cadence/pronunciations.v2.tsv.gz'), () => ({}));
  service.setScansionReports(new ScansionReports(cadence));
  await new Promise(resolve => setImmediate(resolve));
  const result = await service.analyzeWritingTools(text, '', known ? source : undefined, 'scansion', { signal: abort.signal, onToken() {} });
  assert.ok(result.content.startsWith('## Quick Diagnostic'), result.content.slice(0, 140));
  return { ...result, model };
}
async function cancel(view, send, result) {
  const request = { domain: 'analysis', requestId: 'garden-scansion' };
  await send('stream_started', request);
  await send('stream_chunk', { ...request, token: result.model });
  await view.getByTitle('Cancel', { exact: true }).click();
  await view.getByRole('heading', { name: 'Quick Diagnostic' }).waitFor();
  assert.equal(await view.getByRole('heading', { name: /Measured$/ }).count(), 0);
  await send('stream_complete', { ...request, content: result.content, cancelled: true, finalizedScansion: true });
  await view.getByRole('heading', { name: /Measured$/ }).waitFor();
}
async function nativeCancel(result) {
  const { withNativeWorkshop } = require('./nativeWorkshop');
  await withNativeWorkshop({ width: 440, theme: 'light', prepare: async () => {}, sidebarSuite: require.resolve('./nativeWorkshop') },
    async ({ sidebar, page }) => {
      const frame = await (await sidebar.locator('body').elementHandle()).ownerFrame();
      await cancel(sidebar, (type, payload) => post(frame, type, payload), result);
      const measured = sidebar.getByRole('table').last();
      assert.deepEqual(await measured.locator('tbody tr td:nth-child(2)').allTextContents(), ['40', '42', '43']);
      const heading = sidebar.getByRole('heading', { name: /Measured$/ });
      await heading.evaluate(el => el.scrollIntoView({ block: 'start' }));
      const a = await heading.boundingBox(), b = await measured.boundingBox();
      const box = await (await frame.frameElement()).boundingBox();
      await page.screenshot({ path: path.join(output, 'native-cancel-measured-light-440.png'),
        clip: { x: box.x, y: a.y, width: box.width, height: Math.min(b.y + b.height, box.y + box.height) - a.y } });
    });
}
async function capture(browser, result, kind, width, theme) {
  const { page, errors } = await openSidebar(browser, { width, theme, height: 2200 });
  const shot = label => path.join(output, [kind, label, theme, width].join('-') + '.png');
  try {
    await post(page, 'settings_data', { settings: { 'ui.sidebarTheme': theme === 'light' ? 'follow-vscode' : 'warm-dark' } });
    if (kind === 'stopped') {
      await cancel(page, (type, payload) => post(page, type, payload), result);
      assert.equal(await page.evaluate(() => window.posted.some(m => m.type === 'cancel_analysis_request' && m.payload.requestId === 'garden-scansion')), true);
    } else await post(page, 'analysis_result', { result: result.content, toolName: result.toolName });
    const diagnostic = page.getByRole('heading', { name: 'Quick Diagnostic' });
    await diagnostic.waitFor();
    const doc = diagnostic.locator('..');
    const headings = await doc.getByRole('heading').allTextContents();
    assert.match(headings[0], /Quick Diagnostic/);
    assert.match(headings.at(-1), /Measured$/);
    const revisions = doc.getByRole('heading', { name: /Measured revisions$/i });
    if (kind === 'stopped') assert.equal(await revisions.count(), 0);
    else {
      await revisions.waitFor();
      assert.ok(headings.indexOf(await revisions.textContent()) < headings.length - 1);
    }
    const bottom = doc.getByRole('table').last();
    const line = bottom.getByRole('columnheader', { name: 'Line', exact: true });
    assert.equal(await line.count(), kind === 'unlocated' ? 0 : 1);
    if (kind !== 'unlocated') {
      assert.deepEqual(await bottom.locator('tbody tr td:nth-child(2)').allTextContents(), ['40', '42', '43']);
    }
    const view = async (first, last, name) => {
      await first.evaluate(el => el.scrollIntoView({ block: 'start' }));
      const a = await first.boundingBox(), b = await last.boundingBox();
      const y = Math.max(0, a.y - 3);
      const height = Math.min(page.viewportSize().height, Math.round(b.y + b.height + 3)) - y;
      await page.screenshot({ path: shot(name), clip: { x: 0, y, width, height } });
    };
    if (kind === 'known') {
      const note = doc.locator('blockquote').filter({ hasText: /A note from Prose Minion/ });
      assert.equal(await note.count(), 1);
      assert.ok(await note.evaluate(el => !!(el.compareDocumentPosition([...el.parentElement.querySelectorAll('h2')].find(h => h.textContent.includes('Measured revisions'))) & Node.DOCUMENT_POSITION_FOLLOWING)));
      await view(note, revisions, 'check-and-revisions');
    }
    await view(diagnostic, diagnostic.locator('+ p'), 'opening');
    await view(doc.getByRole('heading').last(), bottom.locator('tbody tr').last(), 'measured');
    if (kind === 'stopped') {
      const status = doc.locator('pre').filter({ hasText: 'The hare had' });
      await status.waitFor();
      await view(status, doc.getByRole('heading').last(), 'partial-revision');
    }
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}
(async () => {
  await fs.mkdir(output, { recursive: true });
  const kinds = ['known', 'unlocated', 'stopped'];
  const reports = await Promise.all(kinds.map(analyze));
  await nativeCancel(reports[2]);
  const browser = await launch();
  try {
    for (const theme of ['dark', 'light']) for (const width of [300, 440]) {
      for (const [i, kind] of kinds.entries()) await capture(browser, reports[i], kind, width, theme);
      await captureHelp(browser, { width, theme, section: 'sidebar-tools#scansion', first: /The report (starts|opens)|Before a model call|Prose Minion measures the passage/i, last: /A Scansion report reads/,
        path: path.join(output, ['help', theme, width].join('-') + '.png') });
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
