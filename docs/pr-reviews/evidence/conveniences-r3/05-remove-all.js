/* node docs/pr-reviews/evidence/conveniences-r3/05-remove-all.js [webview.js] */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, openWorkshop, post, room } = require('./workshop');

const out = path.join(__dirname, '05-remove-all');
const attachments = ['gate.md', 'garden.md', 'west-wing.md'].map((label, index) => ({
  id: 'ctx-' + index, kind: 'file', origin: 'writer', label, words: 100 + index * 20, relativePath: 'chapters/' + label,
  configuredResource: { group: 'chapters', path: 'chapters/' + label }
}));

async function capture(browser, width, theme) {
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 1080 });
  const panel = page.locator('#pm-ws-context-panel');
  const remove = panel.getByRole('button', { name: 'Remove all', exact: true });
  const shot = (element, name) => element.screenshot({ path: path.join(out, `${name}-${theme}-${width}.png`), animations: 'disabled' });
  try {
    const state = room({ contextAttachments: attachments, roomRevision: 7, contextRevision: 3, roomHasMemory: false, hasMessages: false,
      pendingMessageAttachments: [{ id: 'staged-1', label: 'directions.md', relativePath: 'notes/directions.md', words: 12 }],
      participants: { host: { personaId: 'jill', hasConversation: false }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } } });
    await post(page, 'workshop_session_state', state);
    const pin = attachments[0];
    await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_request_pinned_context'));
    const requestId = await page.evaluate(() => window.posted.filter(m => m.type === 'workshop_request_pinned_context').at(-1).payload.requestId);
    await post(page, 'workshop_pinned_context', { requestId, platform: 'posix', availability: { available: true },
      file: { state: 'ok' }, revision: 'pins-1', entries: [{ path: pin.relativePath, label: pin.label, words: pin.words, state: 'ready' }],
      totals: { words: pin.words, budgetWords: 100_000, files: 1, maxFiles: 50 } });
    if (!await panel.isVisible()) await page.getByRole('button', { name: 'Side pane', exact: true }).click();
    await remove.waitFor();
    await panel.scrollIntoViewIfNeeded();
    await shot(panel, 'context');
    await remove.click();
    const dialog = page.getByRole('dialog').filter({ hasText: /Remove all 3 files/ });
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /pinned list isn.t changed/i);
    await shot(dialog, 'confirm');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    let removal = await page.evaluate(() => window.posted.filter(m => /remove.*context/.test(m.type)));
    assert.equal(removal.length, 0);
    await remove.click();
    await dialog.getByRole('button', { name: 'Remove all', exact: true }).click();
    removal = await page.evaluate(() => window.posted.filter(m => /remove.*context/.test(m.type)));
    assert.equal(removal.length, 1);
    assert.equal(removal[0].payload.roomRevision, 7);
    assert.equal(removal[0].payload.contextRevision, 3);
    assert.ok(removal[0].payload.requestId);
    assert.equal(await remove.getAttribute('aria-disabled'), 'true');
    assert.equal(await remove.getAttribute('title'), 'Waiting for the room to remove its context files.');
    await shot(panel, 'removal-pending');
    await post(page, 'workshop_session_state', { ...state, session: { ...state.session, contextRevision: 4, contextAttachments: [] } });
    await post(page, 'workshop_remove_all_context_attachments_result', { ...removal[0].payload, ok: true, message: 'Removed 3 context files from this room.' });
    await panel.getByRole('status').filter({ hasText: 'Removed 3 context files from this room.' }).waitFor();
    await remove.waitFor({ state: 'hidden' });
    await panel.getByRole('button', { name: /^Add from project/ }).waitFor();
    await shot(panel, 'cleared');
    await post(page, 'workshop_session_state', { ...state, session: { ...state.session, hasMessages: true } });
    await panel.getByRole('button', { name: pin.label + ', pinned' }).waitFor();
    assert.equal(await remove.isVisible(), false);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  try {
    for (const width of [300, 440]) {
      for (const theme of ['dark', 'light']) await capture(browser, width, theme);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
