/* From the repo root: node docs/pr-reviews/evidence/conveniences-r3/09-recall.js [webview.js] before|after
 * For before, point RECALL_SOURCE_ROOT at the extracted slice-base tree (2aec912cf) and include
 * this repository’s node_modules on NODE_PATH. Both runs use the same released session fixture. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { launch, openWorkshop, post, room } = require('./workshop');
const { loadHost, readHelp, capabilityTurn } = require('./host');
const root = process.env.RECALL_SOURCE_ROOT || process.cwd();
loadHost(root);
const { MemoryFileSystem } = require('@/__tests__/mocks/MemoryFileSystem');
const { WorkshopSessionStore, WORKSHOP_SESSION_STORE_LIMITS } = require('@/infrastructure/storage/WorkshopSessionStore');
const { buildWorkshopSessionSearchIndexV1, workshopSessionSearchIndexFileName } = require('@/infrastructure/storage/WorkshopSessionSearchIndexV1');
const { WorkshopTranscriptRecallService } = require('@/application/services/workshop/recall/WorkshopTranscriptRecallService');
const { runWorkshopRecallTodos } = require('@/application/services/workshop/recall/WorkshopRecallTodosOperation');
const { runWorkshopRecallCatalog } = require('@/application/services/workshop/recall/WorkshopRecallCatalogOperation');
const output = path.join(__dirname, '09-recall');
const revision = process.argv[3];
assert.ok(['before', 'after'].includes(revision));
const before = revision === 'before';
const count = before ? 50 : 200;
const now = () => Date.UTC(2026, 11, 3, 12);
const context = { turn: { signal: new AbortController().signal }, now, log() {} };

async function corpus(padded = false, legacyOverflow = false) {
  const files = new MemoryFileSystem();
  const workspace = { workspaceFolders: () => [{ name: 'Book', path: '/book' }], asRelativePath: value => value };
  const log = { appendLine() {} };
  const store = new WorkshopSessionStore(files, workspace, log, undefined, legacyOverflow ? { ...WORKSHOP_SESSION_STORE_LIMITS, maximumFiles: 200 } : undefined);
  const fixture = JSON.parse(await fs.readFile(path.join(root, 'packages/core/src/__tests__/fixtures/workshop-session-v2-before-todo-status.json'), 'utf8'));
  const padding = padded ? ' '.repeat(1024 * 1024) : '';
  for (let i = 1; i <= 200; i++) {
    const id = 'room-' + String(i).padStart(3, '0');
    const time = new Date(now() - i * 86400000).toISOString();
    const doc = { ...fixture, sessionId: id, title: 'Draft ' + i, savedAt: time, updatedAt: time,
      workshop: { ...fixture.workshop, todos: i === 200 ? fixture.workshop.todos : [] } };
    const fileName = id + '.json';
    const directory = '/book/prose-minion/sessions/';
    files.files.set(directory + fileName, Buffer.from(JSON.stringify(doc) + padding));
    files.files.set(directory + workshopSessionSearchIndexFileName(fileName),
      Buffer.from(JSON.stringify(buildWorkshopSessionSearchIndexV1(doc, fileName))));
  }
  if (legacyOverflow) {
    const budget = require('@shared/constants/promptBudgets').PROMPT_BUDGETS.workshopTranscriptRecall;
    const old = JSON.stringify({ ...fixture, sessionId: 'legacy' }) + ' '.repeat(budget.todoIdentityFileBytes);
    files.files.set('/book/prose-minion/sessions/earliest.json', Buffer.from(old));
  }
  return new WorkshopTranscriptRecallService(store, { recallScope: () => ({ available: true, liveSessionId: 'current-room' }) }, log, { now });
}
async function results() {
  const service = await corpus();
  const todoRequest = { capability: 'transcript.todos', status: 'open' };
  const catalogRequest = { capability: 'transcript.catalog' };
  const todos = (await runWorkshopRecallTodos(service, context, todoRequest)).result;
  const catalog = await runWorkshopRecallCatalog(service, context, catalogRequest);
  assert.equal(catalog.metadata.sessionCount, count);
  assert.equal(todos.metadata.sessionCount, count);
  const states = [
    { name: 'todos', result: todos, text: new RegExp('Scanned ' + count + ' of 200 saved sessions') },
    { name: 'catalog', result: catalog, text: before ? /Showing 50 of 200 sessions/ : /Draft 200.*room-200/ }
  ];
  if (!before) {
    const shortened = (await runWorkshopRecallTodos(await corpus(true), context, todoRequest)).result;
    const scanned = shortened.metadata.sessionCount;
    assert.ok(scanned > 0 && scanned < 200);
    states.push({ name: 'todos-byte-limit', result: shortened, text: new RegExp('Scanned ' + scanned + ' of 200 saved sessions') });
    const uncertain = (await runWorkshopRecallTodos(await corpus(false, true), context, todoRequest)).result;
    assert.equal(uncertain.metadata.uncheckedOverflowFiles, 1);
    states.push({ name: 'todos-legacy-identity', result: uncertain, text: /older file could not be checked for duplicate session IDs/ });
    const fitted = await runWorkshopRecallCatalog(service, context, catalogRequest, { freeInputTokens: 2400 });
    assert.ok(fitted.metadata.sessionCount > 0 && fitted.metadata.omittedSessions > 0);
    states.push({ name: 'catalog-room-limit', result: fitted, text: new RegExp('Showing ' + fitted.metadata.sessionCount + ' of 200 sessions') });
    const help = await readHelp(root, 'workshop#earlier-turns-and-saved-sessions');
    states.push({ name: 'help', result: help, text: /Session search, the session catalog and open to-do lookups each consider the newest 200/ });
  }
  return states;
}

(async () => {
  await fs.mkdir(output, { recursive: true });
  const states = await results();
  const browser = await launch();
  try {
    for (const width of [300, 440]) for (const theme of ['dark', 'light']) {
      for (const { name, result, text } of states) {
        const { page, errors } = await openWorkshop(browser, { width, theme, height: 1900 });
        try {
          const turn = capabilityTurn(result);
          await post(page, 'workshop_session_state', room({ turns: [turn], totalTurns: 1 }));
          const details = page.locator('details').filter({ has: page.locator('.pm-ws-capability-status') });
          await details.locator('summary').click();
          const target = details.getByText(text).last();
          await target.waitFor();
          await target.evaluate(el => el.scrollIntoView({ block: 'center' }));
          const box = await target.boundingBox();
          // Crop to the actual visible row(s) of the expanded receipt, preserving the card’s margins.
          const card = await details.boundingBox();
          const clip = { x: card.x, y: box.y - 8, width: card.width, height: Math.min(box.height + 16, 1200) };
          await page.screenshot({ path: path.join(output, [name, revision, theme, width].join('-') + '.png'), clip });
          assert.deepEqual(errors, []);
        } finally { await page.close(); }
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
