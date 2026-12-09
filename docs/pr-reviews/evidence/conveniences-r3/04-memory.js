/* node docs/pr-reviews/evidence/conveniences-r3/04-memory.js [webview.js] */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, openWorkshop, post, room } = require('./workshop');

const out = path.join(__dirname, '04-memory');
const listing = {
  workspace: { kind: 'available' }, saved: 1, unreadable: [], conflicts: [],
  estimate: { memories: 1, pinned: 0, pinnedLoaded: 0, pinnedTokens: 0, pinnedOver: false, catalogTokens: 40,
    frameTokens: 90, pinnedLoadedTokens: 0, catalogEntries: 1, titleTokens: 0, titleEntries: 0, unlisted: 0, retired: 0 },
  memories: [{ entryKey: 'a'.repeat(32), id: 'mem-7f3c21', title: 'The west gate stays locked', kind: 'canon', summary: 'Only the groundskeeper has a key.',
    status: 'active', pinned: false, created: '2026-11-01T10:00:00Z', updated: '2026-11-03T10:00:00Z', origin: 'writer',
    source: { kind: 'none' }, superseded: false, supersededBy: [], busy: false, fullLoad: null, residency: 'listed' }]
};

async function answerList(page) {
  await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_memory_list'));
  const requestId = await page.evaluate(() => window.posted.filter(m => m.type === 'workshop_memory_list').at(-1).payload.requestId);
  await post(page, 'workshop_memory_listing', { requestId, ...listing });
}
const focusIs = locator => locator.evaluate(el => el === document.activeElement);

async function capture(browser, width, theme) {
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 1080 });
  const manager = page.getByRole('dialog', { name: 'Project memories' });
  const settings = page.getByRole('dialog', { name: 'Conversation settings' });
  const tab = settings.getByRole('tab', { name: 'Memory' });
  const manage = settings.getByRole('button', { name: 'Manage memories…' });
  const link = manager.getByRole('button', { name: 'Open memory settings' });
  const shot = state => page.screenshot({ path: path.join(out, `${state}-${theme}-${width}.png`), animations: 'disabled' });
  try {
    await post(page, 'workshop_session_state', { ...room(), projectMemory: 'ask' });
    await page.locator('.pm-ws-sessions-trigger').click();
    await page.getByRole('menuitem', { name: 'Memory…' }).click();
    await answerList(page);
    await manager.getByText('The west gate stays locked').waitFor();
    await link.focus();
    await shot('manager');
    await link.press('Enter');
    await manager.waitFor({ state: 'hidden' });
    await tab.waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'tab');
    assert.ok(await focusIs(tab));
    assert.equal(await tab.getAttribute('aria-selected'), 'true');
    const tabIsVisible = await tab.evaluate(el => {
      const button = el.getBoundingClientRect();
      const strip = el.closest('[role="tablist"]').getBoundingClientRect();
      return button.left >= strip.left && button.right <= strip.right;
    });
    assert.ok(tabIsVisible, 'the focused Memory tab fits inside its visible strip');
    await answerList(page);
    await shot('from-sessions');

    const draft = settings.getByRole('button', { name: /^Save and tell me/ });
    await draft.click();
    await manage.click();
    await answerList(page);
    await link.press('Enter');
    await manager.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.textContent.includes('Manage memories'));
    assert.ok(await focusIs(manage));
    assert.equal(await draft.getAttribute('aria-pressed'), 'true');
    await shot('from-settings');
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
