/* From the repository root with production dist built. Run
 * CHROMIUM_PATH=/usr/bin/chromium node docs/pr-reviews/evidence/conveniences-r3/12-room-search.js
 * Playwright drives the actual webview. The model reply and its delivery timing are controlled fixtures. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { launch, openWorkshop, post, room } = require('./workshop');
const { loadHost, capabilityTurn } = require('./host');
const { captureHelp } = require('./helpEvidence');
loadHost();
const fixture = require('../../../../packages/core/src/__tests__/fixtures/workshop-session-v2-before-pin-preferences.json');
const output = path.join(__dirname, '12-room-search');
const liveId = 'garden-notebook';
const now = () => Date.UTC(2026, 11, 3, 12);
function turn(number, content, speaker) {
  const template = fixture.workshop.turns[speaker === 'writer' ? 1 : 2];
  return { ...template, id: 'turn-' + number + '-' + template.role + '-' + (now() + number),
    excerptVersion: 0, timestamp: now() + number, content };
}
const past = turn(1, 'The feather in the ledger belonged to a heron.', 'writer');
const live = turn(3, 'The blue feather falls out when Mara opens the book.', 'jill');
const turns = [past, turn(2, 'Where did she leave the ledger?', 'writer'), live];
for (let i = 4; i < 20; i++) {
  turns.push(turn(i, 'Mara turned to page ' + i + ' of the garden notebook.', i % 2 ? 'writer' : 'jill'));
}
function snapshot(drawn, withheld = 0) {
  return room({ liveSessionId: liveId, turns: drawn, totalTurns: drawn.length + withheld, truncatedTurns: withheld });
}
async function waitFocused(page, id) {
  await page.waitForFunction(id => document.activeElement?.closest('[data-turn-id]')?.dataset.turnId === id, id);
}
async function waitVisibleTurn(page, id) {
  await page.waitForFunction(id => {
    const bubble = document.querySelector('[data-turn-id="' + id + '"]');
    const thread = bubble?.closest('.pm-ws-thread');
    if (!thread) return false;
    const b = bubble.getBoundingClientRect(), t = thread.getBoundingClientRect();
    return Math.min(b.bottom, t.bottom) - Math.max(b.top, t.top) > Math.min(32, b.height);
  }, id);
}
async function capture(browser, receipts, width, theme) {
  const shot = state => path.join(output, [state, theme, width].join('-') + '.png');
  for (const [scope, result] of receipts) {
    const { page, errors } = await openWorkshop(browser, { width, theme, height: 1750 });
    try {
      const card = capabilityTurn(result);
      const drawn = [...turns.slice(1), card];
      await post(page, 'workshop_session_state', snapshot(drawn, 1));
      const detail = page.locator('details.pm-ws-capability-artifact');
      await detail.locator('summary').click();
      const rows = detail.getByRole('list', { name: 'Open room search results' });
      await rows.waitFor();
      assert.equal(await rows.getByRole('button').count(), 2);
      await rows.getByRole('button', { name: /blue feather/i }).waitFor();
      const timeFits = await rows.locator('time').evaluateAll(times => times.every(time => {
        const text = document.createRange();
        text.selectNodeContents(time);
        const button = time.closest('button').getBoundingClientRect();
        return [...text.getClientRects()].every(rect => rect.left >= button.left && rect.right <= button.right);
      }));
      assert.ok(timeFits, 'Each result must show its complete timestamp inside its button');
      await rows.screenshot({ path: shot('rows-' + scope) });
      if (scope === 'all') {
        const saved = detail.getByText(/The attic notebook/).first();
        await saved.waitFor();
        await saved.screenshot({ path: shot('all-saved-hit') });
      }
      await rows.getByRole('button', { name: /feather in the ledger/i }).click();
      await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_request_earlier_turns'));
      const request = await page.evaluate(() => window.posted.findLast(m => m.type === 'workshop_request_earlier_turns').payload);
      assert.equal(request.targetTurnId, past.id);
      assert.equal(request.beforeTurnId, drawn[0].id);
      await post(page, 'workshop_earlier_turns', { ...request, page: {
        turns: [past], reactions: [], widgetConfigs: [], turnRewindability: {}, remainingBefore: 0
      } });
      await waitFocused(page, past.id);
      await waitVisibleTurn(page, past.id);
      if (scope === 'current') {
        await page.locator('[data-turn-id="' + past.id + '"]').screenshot({ path: shot('row-jump-earlier') });
        const restored = snapshot([card]);
        restored.session.liveSessionId = 'another-notebook';
        restored.session.roomRevision = 2;
        await post(page, 'workshop_session_state', restored);
        await page.waitForFunction(() => [...document.querySelectorAll('.pm-ws-room-search-rows button')].every(b => b.disabled));
        if (await detail.getAttribute('open') === null) await detail.locator('summary').click();
        assert.equal(await rows.getByRole('button', { disabled: true }).count(), 2);
        await rows.screenshot({ path: shot('rows-stale-ref') });
      }
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  }
}

async function searchReceipts() {
  const { WorkshopLiveRoomSearchReader } = require('@/application/services/workshop/WorkshopLiveRoomSearchReader');
  const { WorkshopTranscriptRecallService } = require('@/application/services/workshop/recall/WorkshopTranscriptRecallService');
  const { runWorkshopRecallSearch } = require('@/application/services/workshop/recall/WorkshopRecallSearchOperation');
  const { MemoryFileSystem } = require('@/__tests__/mocks/MemoryFileSystem');
  const { WorkshopSessionStore } = require('@/infrastructure/storage/WorkshopSessionStore');
  const { buildWorkshopSessionSearchIndexV1, workshopSessionSearchIndexFileName } = require('@/infrastructure/storage/WorkshopSessionSearchIndexV1');
  const files = new MemoryFileSystem();
  const workspace = { workspaceFolders: () => [{ name: 'Book', path: '/book' }], asRelativePath: value => value };
  const log = { appendLine() {} };
  const store = new WorkshopSessionStore(files, workspace, log);
  const saved = { ...fixture, title: 'The attic notebook', sessionId: 'attic-notebook',
    workshop: { ...fixture.workshop, turns: [fixture.workshop.turns[0], turn(2, 'Was the feather tucked inside the atlas?', 'writer')] } };
  const directory = '/book/prose-minion/sessions/';
  files.files.set(directory + 'attic.json', Buffer.from(JSON.stringify(saved)));
  files.files.set(directory + workshopSessionSearchIndexFileName('attic.json'),
    Buffer.from(JSON.stringify(buildWorkshopSessionSearchIndexV1(saved, 'attic.json'))));
  const liveSearch = new WorkshopLiveRoomSearchReader({ readRoomLedger: () => turns, readRoomRevision: () => 1 }, () => liveId);
  const service = new WorkshopTranscriptRecallService(store, { recallScope: () => ({ available: true, liveSessionId: liveId }) },
    log, { now, liveSearch });
  const context = { turn: { owner: { kind: 'host' }, signal: new AbortController().signal }, now, log() {} };
  const results = new Map();
  for (const scope of ['current', 'all']) {
    const result = await runWorkshopRecallSearch(service, context, { capability: 'transcript.search', query: 'feather', scope });
    assert.equal(result.status, 'success');
    assert.deepEqual(result.metadata.liveSearchHits.map(hit => hit.ref), [past, live].map(t => 'current@' + liveId + '/' + t.id));
    assert.equal(result.content.includes('The attic notebook'), scope === 'all');
    results.set(scope, result);
  }
  return results;
}

async function replyNavigation(browser, width, theme, writerMoved, reply) {
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 1500 });
  const shot = name => path.join(output, [name, theme, width].join('-') + '.png');
  try {
    await post(page, 'workshop_session_state', snapshot(turns));
    const composer = page.locator('.pm-ws-comp-input');
    await composer.fill('Take me to the note about the blue feather.');
    await composer.press('Enter');
    await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_send_message'));
    const sent = await page.evaluate(() => window.posted.findLast(m => m.type === 'workshop_send_message').payload);
    const writerSubmission = { submissionId: sent.submissionId, roomRevision: sent.roomRevision };
    const thread = page.locator('.pm-ws-thread');
    await post(page, 'workshop_send_acknowledged', { ...writerSubmission, accepted: true });
    let place;
    if (writerMoved) {
      const before = await thread.evaluate(el => el.scrollTop);
      await thread.hover();
      await page.mouse.wheel(0, -550);
      await page.waitForFunction(before => document.querySelector('.pm-ws-thread').scrollTop < before - 100, before);
      place = await thread.evaluate(el => el.scrollTop);
    }
    await post(page, 'workshop_turn', { turn: reply, writerSubmission });
    const chip = page.getByRole('button', { name: 'Go to message', exact: true });
    await chip.waitFor();
    if (writerMoved) {
      // Observe the scroll after the reply commit and browser paint, without scrolling the chip into view.
      await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 600)));
      assert.equal(await thread.evaluate(el => el.scrollTop), place);
      assert.notEqual(await page.evaluate(() => document.activeElement?.closest('[data-turn-id]')?.dataset.turnId), live.id);
      await thread.screenshot({ path: shot('writer-place-preserved') });
    } else {
      await waitFocused(page, live.id);
      await waitVisibleTurn(page, live.id);
      await page.locator('[data-turn-id="' + live.id + '"]').screenshot({ path: shot('automatic-jump') });
      await chip.screenshot({ path: shot('go-to-chip') });
    }
    await chip.click();
    await waitFocused(page, live.id);
    await waitVisibleTurn(page, live.id);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  await fs.mkdir(output, { recursive: true });
  const results = await searchReceipts();
  const current = results.get('current');
  const { deliveredLiveSearchRefs } = require('@/application/services/workshop/recall/WorkshopTranscriptRecallCapability');
  const { extractWorkshopReplyControls } = require('@/utils/workshopReplyControls');
  const { settleWorkshopReplyGoTo } = require('@/application/services/workshop/WorkshopReplyGoTo');
  const refs = deliveredLiveSearchRefs(current);
  const text = 'Here is the message about Mara and the ledger.';
  const control = extractWorkshopReplyControls(text + '\n<prose-minion-go-to-turn>' + refs[1] + '</prose-minion-go-to-turn>', { memoryOpen: false });
  const settled = settleWorkshopReplyGoTo(control.goTo, { principal: { kind: 'host' }, roomRevision: 1,
    liveSessionId: () => liveId, wasDelivered: ref => refs.includes(ref) },
    { readRoomRevision: () => 1, readRoomTurn: id => turns.find(t => t.id === id) });
  assert.deepEqual(settled, { target: { ref: 'current@' + liveId + '/' + live.id }, drops: [] });
  const reply = { ...turn(22, text, 'jill'), goToTurn: settled.target };
  const browser = await launch();
  try {
    for (const theme of ['dark', 'light']) for (const width of [300, 440]) {
      await capture(browser, results, width, theme);
      await replyNavigation(browser, width, theme, false, reply);
      await replyNavigation(browser, width, theme, true, reply);
      await captureHelp(browser, { width, theme, section: 'workshop#earlier-turns-and-saved-sessions',
        first: /To find something in the room you have open/, last: /Choose a message in the results card/, path: path.join(output, ['help', theme, width].join('-') + '.png') });
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
