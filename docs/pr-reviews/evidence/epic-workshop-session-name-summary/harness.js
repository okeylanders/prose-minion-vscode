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
    description: room.description ?? { changes: CHANGES },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

const CHANGES = {
  fileEdits: { count: 2, files: ['chapters/alice-ch3.md'], moreFiles: 0 },
  todos: { added: 2, completed: 1, dismissed: 0 },
  memory: { saved: 1, updated: 1 },
  searches: { passage: 1, category: 0 }
};
const NONE = { fileEdits: { count: 0, files: [], moreFiles: 0 }, todos: { added: 0, completed: 0, dismissed: 0 }, memory: { saved: 0, updated: 0 }, searches: { passage: 0, category: 0 } };
const now = Date.now();
const browserRow = (sessionId, title, extra) => ({
  sessionId, title, fileName: `${sessionId}.json`, kind: 'named', startedAt: now - 7_200_000, updatedAt: now - 7_200_000,
  savedAt: now - 7_200_000, timezone: 'America/Los_Angeles', hostPersonaId: 'jill', participantPersonaIds: ['jill'],
  turnCount: 23, excerptWordCount: 1284, scope: 'excerpt', excerptLabel: 'alice-ch3.md', ...extra
});
const ROWS = [
  browserRow('alice-watch', 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026', {
    description: { topics: { text: 'Whether the White Rabbit’s watch should run backward from the start of the chapter or only after the fall. How much Alice notices, and where the reader should get ahead of her. Trimmed the garden-door paragraph.', by: 'helper', turnCount: 23, writtenAt: '2026-11-05T08:00:00.000Z' } },
    changes: CHANGES
  }),
  browserRow('alice-tea', 'alice-ch7.md - Who gets the last word at the tea party - Oct 29, 2026', {
    hostPersonaId: 'margot', participantPersonaIds: ['margot'], turnCount: 41, excerptLabel: 'alice-ch7.md', updatedAt: now - 5 * 86_400_000,
    description: { topics: { text: 'The Hatter’s riddle stays unanswered. Alice leaves on her own line, not the Dormouse’s. Decided the ending: she walks out before the treacle-well story finishes.', by: 'writer', turnCount: 41, writtenAt: '2026-10-29T08:00:00.000Z' } },
    changes: { ...NONE, fileEdits: { count: 5, files: ['alice-ch7.md'], moreFiles: 0 }, todos: { added: 0, completed: 1, dismissed: 0 } }
  }),
  browserRow('alice-croquet', 'Queen’s croquet ground, loose notes - Oct 21, 2026', { scope: 'open', excerptLabel: undefined, turnCount: 9, excerptWordCount: 0, updatedAt: now - 14 * 86_400_000, changes: NONE }),
  browserRow('alice-old', 'alice-ch1.md — Jill — Sep 30', { turnCount: 14, excerptWordCount: 860, excerptLabel: 'alice-ch1.md', updatedAt: now - 60 * 86_400_000, preview: 'Does the fall need the marmalade jar, or is it only there because the original has it?' })
];

const DRAFT_NAME = 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026';
const DRAFT_TOPICS = { text: 'Whether the White Rabbit’s watch should run backward from the start of the chapter or only after the fall, and how much Alice notices of it.', by: 'helper', turnCount: 4, writtenAt: '2026-11-05T08:00:00.000Z' };
const DRAFTED = { outcome: 'drafted', name: DRAFT_NAME, topics: DRAFT_TOPICS };
const SAVE = { open: 'Save session…', sheet: '.pm-ws-save-session-modal' };
const EXPORT = { open: 'Export…', sheet: '.pm-ws-export-session-modal' };

/**
 * name → { room, open, sheet } for a sheet, or { room, browser } for the
 * browser. Slice 4: `typeName` / `typeTopics` are typed before the helper's
 * answer, `draft` is that answer (the last draft request's id), `named`
 * opens the room as the browser's current named session.
 */
const SCENARIOS = {
  'browser-rows': { room: { scope: 'excerpt', excerpt }, browser: { sessions: ROWS } },
  'browser-search-match': { room: { scope: 'excerpt', excerpt }, browser: { query: 'treacle', sessions: [{ ...ROWS[1], matchedIn: 'summary' }] } },
  'browser-edit-summary': { room: { scope: 'excerpt', excerpt }, browser: { sessions: ROWS.slice(0, 2), edit: ROWS[0].title } },
  'save-default-excerpt': { room: { scope: 'excerpt', excerpt }, open: 'Save session…', sheet: '.pm-ws-save-session-modal' },
  'save-default-open': { room: { scope: 'open' }, open: 'Save session…', sheet: '.pm-ws-save-session-modal' },
  'export-default-excerpt': { room: { scope: 'excerpt', excerpt }, open: 'Export…', sheet: '.pm-ws-export-session-modal' },
  's4-save-drafting': { room: { scope: 'excerpt', excerpt }, ...SAVE },
  's4-save-drafted': { room: { scope: 'excerpt', excerpt }, ...SAVE, draft: DRAFTED },
  's4-save-writer-typed-a-name': { room: { scope: 'excerpt', excerpt }, ...SAVE, typeName: 'Rabbit watch', draft: DRAFTED },
  's4-save-draft-failed': { room: { scope: 'excerpt', excerpt }, ...SAVE, draft: { outcome: 'failed' } },
  's4-save-writer-topics-and-a-draft': { room: { scope: 'excerpt', excerpt }, ...SAVE, typeTopics: 'The watch, and the fall.', draft: DRAFTED },
  's4-save-topics-over-the-limit': { room: { scope: 'excerpt', excerpt }, ...SAVE, draft: { outcome: 'failed' }, typeTopicsAfter: 'The watch runs backward. '.repeat(27) },
  's4-save-named-room': {
    room: { scope: 'excerpt', excerpt, description: { topics: { ...DRAFT_TOPICS, turnCount: 2 }, changes: CHANGES } }, ...SAVE, named: true
  },
  's4-export-drafting': { room: { scope: 'excerpt', excerpt }, ...EXPORT },
  's4-export-drafted': { room: { scope: 'excerpt', excerpt }, ...EXPORT, draft: DRAFTED },
  's4-browser-edit-draft-again': { room: { scope: 'excerpt', excerpt }, browser: { sessions: ROWS.slice(0, 2), edit: ROWS[0].title, draftAgain: true } }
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

async function openBrowser(page, scenario) {
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot(scenario.room));
  await page.waitForSelector('.pm-ws-turn-assistant');
  await page.click('[aria-haspopup="menu"][title^="Session commands"]');
  await page.getByRole('menuitem', { name: 'Open prior session…' }).click();
  await page.waitForSelector('.pm-ws-session-browser-modal');
  await page.evaluate((message) => window.postMessage(message, '*'), {
    ...sessionsData, payload: { requestId: 'r', available: true, sessions: scenario.browser.sessions }
  });
  // The browser asks with its own request id; answer whatever it asked last.
  const requested = await page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_list_sessions').map((m) => m.payload.requestId));
  for (const requestId of requested) {
    await page.evaluate((message) => window.postMessage(message, '*'), {
      ...sessionsData, payload: { requestId, available: true, sessions: scenario.browser.sessions }
    });
  }
  await page.waitForTimeout(300);
  if (scenario.browser.query) {
    await page.fill('.pm-ws-session-browser-modal input[type="search"]', scenario.browser.query);
    await page.waitForTimeout(400);
    // The search asks again; answer it with the same rows.
    const asked = await page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_list_sessions').map((m) => m.payload.requestId));
    for (const requestId of asked) {
      await page.evaluate((message) => window.postMessage(message, '*'), {
        ...sessionsData, payload: { requestId, available: true, sessions: scenario.browser.sessions }
      });
    }
  }
  await page.waitForTimeout(400);
  if (scenario.browser.edit) {
    await page.getByRole('button', { name: `Edit the summary of ${scenario.browser.edit}` }).click({ force: true });
    await page.waitForTimeout(200);
  }
  if (scenario.browser.draftAgain) {
    await page.getByRole('button', { name: 'Draft again' }).click();
    await page.waitForTimeout(200);
    await answerDraft(page, { ...DRAFTED, topics: { ...DRAFT_TOPICS, turnCount: 23, text: 'The White Rabbit’s watch, and the point where it starts to run backward. How little Alice notices, so the reader gets ahead of her. The garden-door paragraph, trimmed.' } });
  }
}

async function answerDraft(page, answer) {
  const requestId = await page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_session_draft_request').at(-1)?.payload.requestId);
  if (!requestId) {
    throw new Error('no draft request was posted');
  }
  await page.evaluate((message) => window.postMessage(message, '*'), {
    type: 'workshop_session_draft_result', source: 'extension.workshop', timestamp: 1, payload: { requestId, ...answer }
  });
  await page.waitForTimeout(300);
}

async function openSheet(page, scenario) {
  if (scenario.browser) {
    return openBrowser(page, scenario);
  }
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot(scenario.room));
  await page.waitForSelector('.pm-ws-turn-assistant');
  const named = { ...ROWS[0], turnCount: turns.length + 9 };
  const sessionsPayload = scenario.named ? { available: true, current: named, sessions: [named] } : { available: true, sessions: [] };
  // Answer every list request the app has made with its own id.
  const asked = await page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_list_sessions').map((m) => m.payload.requestId));
  for (const requestId of ['r', ...asked]) {
    await page.evaluate((message) => window.postMessage(message, '*'), { ...sessionsData, payload: { requestId, ...sessionsPayload } });
  }
  await page.waitForTimeout(200);
  await page.click('[aria-haspopup="menu"][title^="Session commands"]');
  await page.getByRole('menuitem', { name: scenario.open }).click();
  await page.waitForSelector(scenario.sheet);
  await page.waitForTimeout(300);
  if (scenario.typeName) {
    await page.getByRole('textbox', { name: /Session name|Export name/ }).fill(scenario.typeName);
  }
  if (scenario.typeTopics) {
    await page.getByRole('textbox', { name: 'Topics discussed' }).fill(scenario.typeTopics);
  }
  if (scenario.draft) {
    await answerDraft(page, scenario.draft);
  }
  if (scenario.typeTopicsAfter) {
    await page.getByRole('textbox', { name: 'Topics discussed' }).fill(scenario.typeTopicsAfter);
  }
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
      const sheet = page.locator(scenario.sheet ?? '.pm-ws-session-browser-modal');
      await sheet.screenshot({ path: path.join(outDir, `${name}-${width}.png`) });
      const value = scenario.sheet
        ? await page.evaluate((selector) => document.querySelector(`${selector} input:not([type=radio]):not([type=checkbox])`)?.value, scenario.sheet)
        : await page.evaluate(() => [...document.querySelectorAll('.pm-ws-session-browser-row')].map((row) => row.querySelector('.pm-ws-session-row-summary, .pm-ws-session-row-preview, .pm-ws-session-row-summary-edit')?.className));
      const horizontalScroll = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      console.log(JSON.stringify({ name, width, value, horizontalScroll }));
      await page.close();
    }
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
