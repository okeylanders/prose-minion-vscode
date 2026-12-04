/*
 * Workshop Session Name Draft and Summary: visual harness. Renders a built
 * webview bundle in Chromium as the Workshop surface (the way webviewHtml.ts
 * stamps #root), replays a session snapshot (made-up *Alice* text), opens
 * the sheets and captures them at 760 px and 1240 px, deviceScaleFactor 2.
 *
 *   node harness.js <bundle.js> <outDir> [scenario ...]
 *
 * Each scenario names a room and what to open; see SCENARIOS below. The
 * full tabs are pinned warm-dark (styles/fulltab/tokens.css), so there is
 * no light theme to capture.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir, ...only] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const writer = (id, timestamp, content) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 1
});
const jill = (id, timestamp, content) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 1
});
const turns = [
  writer('turn-1', 1, 'Should the White Rabbit’s watch run backward from the start of the chapter, or only after the fall?'),
  jill('turn-2', 2, 'Only after the fall. Before it, the reader needs the watch to be ordinary, so the first backward tick is a jolt.'),
  writer('turn-3', 3, 'And how much does Alice notice?'),
  jill('turn-4', 4, 'Less than the reader. Let her glance at it and look away; the reader should get ahead of her.')
];

// Nov 4, 2026 at 23:50 in Los Angeles: already Nov 5 in UTC.
const ROOM_START = { startedAt: Date.parse('2026-11-05T07:50:00Z'), timezone: 'America/Los_Angeles' };

const excerpt = {
  text: 'Alice was beginning to get very tired of sitting by her sister on the bank.',
  version: 1,
  source: { kind: 'file', relativePath: 'chapters/alice-ch3.md' },
  pinnedAt: 1
};

const snapshot = (room) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: room.scope, participantSubjectReady: true, excerptVersion: room.excerpt ? 1 : 0,
      ...(room.excerpt ? { excerpt: room.excerpt } : {}),
      replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    roomStart: ROOM_START,
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

/** name → { room, open: 'save' | 'export' }. */
const SCENARIOS = {
  'save-default-excerpt': { room: { scope: 'excerpt', excerpt }, open: 'Save session…', sheet: '.pm-ws-save-session-modal' },
  'save-default-open': { room: { scope: 'open' }, open: 'Save session…', sheet: '.pm-ws-save-session-modal' },
  'export-default-excerpt': { room: { scope: 'excerpt', excerpt }, open: 'Export…', sheet: '.pm-ws-export-session-modal' }
};

const pageHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: #1e1e1e; --vscode-font-family: sans-serif; } #root { height: 100%; }</style>
</head><body>
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  window.__pmPosted = [];
  window.__pmVsCodeApi = { postMessage: (message) => window.__pmPosted.push(message), getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
const pagePath = path.resolve(outDir, 'workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const sessionsData = {
  type: 'workshop_sessions_data', source: 'extension.workshop', timestamp: 1,
  payload: { requestId: 'r', available: true, sessions: [] }
};

async function openSheet(page, scenario) {
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot(scenario.room));
  await page.waitForSelector('.pm-ws-turn-assistant');
  await page.evaluate((message) => window.postMessage(message, '*'), sessionsData);
  await page.click('[aria-haspopup="menu"][title^="Session commands"]');
  await page.getByRole('menuitem', { name: scenario.open }).click();
  await page.waitForSelector(scenario.sheet);
  await page.waitForTimeout(300);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const names = only.length ? only : Object.keys(SCENARIOS);
  for (const name of names) {
    const scenario = SCENARIOS[name];
    for (const width of [760, 1240]) {
      const page = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 2 });
      page.on('pageerror', (error) => errors.push(`${name}@${width}: ${String(error)}`));
      await page.goto(`file://${pagePath}`);
      await page.waitForTimeout(400);
      await openSheet(page, scenario);
      const sheet = page.locator(scenario.sheet);
      await sheet.screenshot({ path: path.join(outDir, `${name}-${width}.png`) });
      const value = await page.evaluate((selector) => document.querySelector(`${selector} input:not([type=radio]):not([type=checkbox])`)?.value, scenario.sheet);
      const horizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      console.log(JSON.stringify({ name, width, value, horizontalScroll }));
      await page.close();
    }
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
