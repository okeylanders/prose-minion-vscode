/*
 * Workshop full-tab scenes for items 3 (Save session sheet) and 5 (the Open
 * conversation pill). The full tabs are pinned warm-dark
 * (styles/fulltab/tokens.css), so each is captured once per width.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const writer = (id, timestamp, content) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 1
});
const jill = (id, timestamp, content) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 1
});
const TURNS = [
  writer('turn-1', 1, 'Should the White Rabbit’s watch run backward from the start of the chapter, or only after the fall?'),
  jill('turn-2', 2, 'Only after the fall. Before it, the reader needs the watch to be ordinary, so the first backward tick is a jolt.')
];
const EXCERPT = {
  text: 'Alice was beginning to get very tired of sitting by her sister on the bank.',
  version: 1, source: { kind: 'file', relativePath: 'chapters/alice-ch3.md' }, pinnedAt: 1
};
const CHANGES = {
  fileEdits: { count: 2, files: ['chapters/alice-ch3.md'], moreFiles: 0 },
  todos: { added: 2, completed: 1, dismissed: 0 }, memory: { saved: 1, updated: 1 }, searches: { passage: 1, category: 0 }
};

function snapshot({ scope, excerpt, turns = TURNS, roomHasMemory = turns.length > 0 }) {
  return {
    type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
    payload: {
      session: {
        scope, participantSubjectReady: true, excerptVersion: excerpt ? 1 : 0, ...(excerpt ? { excerpt } : {}),
        replacementCount: 0, roomRevision: 1, contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [],
        widgetConfigs: [], standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
        turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory,
        participants: { host: { personaId: 'jill', hasConversation: turns.length > 0 }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
        conversationBehavior: { mode: 'workshop' }
      },
      roomStart: { startedAt: Date.parse('2026-11-05T07:50:00Z'), timezone: 'America/Los_Angeles' },
      description: { changes: CHANGES },
      writerProfile: {}, webResearch: { enabled: false }, optionalInstructions: { drawings: true, nextPrompt: true }, persistence: { available: true, degradedConversationKeys: [] }
    }
  };
}

function pagePath(bundle) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-dp-ws-'));
  const file = path.join(dir, 'workshop.html');
  fs.writeFileSync(file, `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: #1e1e1e; --vscode-font-family: sans-serif; } #root { height: 100%; }</style></head><body>
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  window.__pmPosted = [];
  window.__pmVsCodeApi = { postMessage: (m) => window.__pmPosted.push(m), getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${bundle}"></script></body></html>`);
  return file;
}

async function openWorkshop(browser, ctx, { width, height, room }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  page.on('pageerror', (error) => ctx.errors.push(`workshop ${width}: ${error.message}`));
  await page.goto(`file://${pagePath(ctx.bundle)}`);
  await page.waitForTimeout(300);
  await page.evaluate((m) => window.postMessage(m, '*'), snapshot(room));
  await page.waitForTimeout(300);
  const asked = await page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_list_sessions').map((m) => m.payload.requestId));
  for (const requestId of ctx.answerSessions === false ? [] : ['r', ...asked]) {
    await page.evaluate((m) => window.postMessage(m, '*'), { type: 'workshop_sessions_data', source: 'extension.workshop', timestamp: 1,
      payload: { requestId, available: true, sessions: [] } });
  }
  await page.waitForTimeout(200);
  return page;
}

async function item3(browser, ctx) {
  for (const [width, height] of [[760, 600], [1240, 600], [760, 1100], [1240, 1100]]) {
    const page = await openWorkshop(browser, ctx, { width, height, room: { scope: 'excerpt', excerpt: EXCERPT } });
    await page.waitForSelector('.pm-ws-turn-assistant');
    await page.click('[aria-haspopup="menu"][title^="Session commands"]');
    await page.getByRole('menuitem', { name: 'Save session…' }).click();
    await page.waitForSelector('.pm-ws-save-session-modal');
    await page.waitForTimeout(300);
    const facts = () => page.evaluate(() => {
      const modal = document.querySelector('.pm-ws-save-session-modal');
      const save = [...modal.querySelectorAll('footer button')].find((b) => /^Save/.test(b.textContent.trim()));
      const r = save.getBoundingClientRect(); const m = modal.getBoundingClientRect();
      const body = modal.querySelector('.pm-ws-save-session-body');
      return {
        saveVisible: r.top >= m.top && r.bottom <= m.bottom && r.bottom <= innerHeight,
        headVisible: modal.querySelector('h2').getBoundingClientRect().top >= m.top,
        modalScrolls: modal.scrollHeight > modal.clientHeight + 1, bodyScrolls: body.scrollHeight > body.clientHeight + 1,
        horizontalScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth
      };
    });
    await page.locator('.pm-ws-save-session-modal').screenshot({ path: ctx.shot(`item3-save-${width}x${height}`) });
    ctx.log({ item: 3, label: ctx.label, width, height, ...(await facts()) });
    // Focus the last row's control in the middle: keyboard order, and it scrolls into view.
    const order = [];
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      order.push(await page.evaluate(() => {
        const el = document.activeElement;
        const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 24);
        const box = el.closest('.pm-ws-save-session-body');
        const r = el.getBoundingClientRect();
        const b = box?.getBoundingClientRect();
        return { label, inView: b ? r.top >= b.top - 1 && r.bottom <= b.bottom + 1 : r.bottom <= innerHeight };
      }));
    }
    ctx.log({ item: 3, label: ctx.label, width, height, tabOrder: order });
    await page.locator('.pm-ws-save-session-modal').screenshot({ path: ctx.shot(`item3-save-scrolled-${width}x${height}`) });
    await page.close();
  }
}

async function item5(browser, ctx) {
  const rooms = {
    open: { scope: 'open', turns: [], roomHasMemory: false },
    'open-live': { scope: 'open' },
    excerpt: { scope: 'excerpt', excerpt: EXCERPT }
  };
  for (const [name, room] of Object.entries(rooms)) for (const width of [760, 1000, 1240]) {
    const page = await openWorkshop(browser, ctx, { width, height: 900, room });
    const strip = page.getByRole('group', { name: 'Open a rail section' });
    if (await strip.isVisible()) { await strip.getByRole('button').first().click(); await page.waitForTimeout(300); }
    const block = page.locator('.pm-ws-block:visible').filter({ has: page.locator('.pm-ws-eyebrow', { hasText: 'Excerpt' }) }).first();
    await block.waitFor();
    await block.screenshot({ path: ctx.shot(`item5-${name}-${width}`) });
    const facts = await block.evaluate((node) => {
      const pills = [...node.querySelectorAll('.pm-ws-block-head .pm-ws-pill')];
      const next = node.querySelector('.pm-ws-block-head').nextElementSibling;
      const below = next?.getBoundingClientRect();
      return {
        pills: pills.map((p) => p.textContent),
        clearance: below ? pills.map((p) => Math.round(below.top - p.getBoundingClientRect().bottom)) : null
      };
    });
    ctx.log({ item: 5, label: ctx.label, room: name, width, ...facts });
    await page.close();
  }
}

module.exports = { item3, item5, openWorkshop, snapshot, EXCERPT };
