/*
 * Workshop Saved-Item Screens, slice 1 (#68): the To-dos screen. Renders a
 * built webview bundle in Chromium as the Workshop surface (the way
 * webviewHtml.ts stamps #root), replays one session snapshot with to-dos,
 * opens Sessions → To-dos…, answers the screen's own requests as the host
 * would (pages, changes and Undo, echoing each request's id), and captures
 * each state at 760 and 1240 px, under VS Code's dark and light body classes.
 *
 *   node todos-harness.js <webview.js> <outDir>
 *
 * Made-up *Alice* text; nothing reaches a provider. A state whose page does
 * not show what it should is written to errors.txt and the harness exits 1.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 4, 15);
const source = (turnId, label, kind = 'host_turn', finding = 'The scene runs long before the turn.') => ({
  kind, turnId, participantLabel: label, ...(kind === 'tool_report' ? { toolId: 'pacing' } : { personaId: label === 'Wren' ? 'wren' : 'jill' }),
  findingKey: `f-${turnId}`, findingText: finding, excerptVersion: 1
});
const todo = (id, text, status, src, extra = {}) => ({ id, text, status, source: src, createdAt: NOW - (extra.age ?? DAY), stale: false, ...extra });

const liveTodos = [
  todo('todo-1-1', 'Check every place the Rabbit looks at the watch after the fall: it should lose time each time.', 'open',
    source('turn-2', 'Jill', 'host_turn', 'The watch keeps perfect time after the fall, which undercuts the joke.'), { priority: 'high', age: 20 * 60_000,
      writerEdit: { originalText: 'Check the watch after the fall.', editedAt: NOW - 10 * 60_000 } }),
  todo('todo-2-2', 'Move the key onto the glass table before Alice shrinks.', 'open', source('turn-4', 'Pacing report', 'tool_report'), { age: 60 * 60_000 })
];
const savedSessions = [
  {
    sessionId: 'alice-3', title: 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026', savedAt: '2026-11-04T10:00:00.000Z',
    todos: [
      todo('todo-1-3', 'Decide whether Alice notices the watch before the tea party.', 'open', source('turn-6', 'Wren'), { priority: 'medium', age: 5 * DAY }),
      todo('todo-2-3', 'Give the Dormouse one line the reader can hear from inside the teapot.', 'open', source('turn-8', 'Wren', 'guest_turn'), { age: 5 * DAY }),
      todo('todo-3-3', 'Cut the second “very” from the opening line.', 'completed', source('turn-8', 'Jill'), { age: 6 * DAY,
        closedBy: { personaId: 'wren', personaLabel: 'Wren', sessionId: 'alice-3', sessionTitle: 'x', turnId: 'turn-9', at: NOW - 4 * DAY, operationId: 'op-1' } })
    ]
  },
  {
    sessionId: 'alice-7', title: 'alice-ch7.md - Who gets the last word at the tea party - Oct 29, 2026', savedAt: '2026-10-29T10:00:00.000Z', lock: 'recovery-required',
    todos: [todo('todo-1-7', 'Check the treacle-well story for the Dormouse’s three sisters.', 'open', source('turn-2', 'Wren'), { age: 9 * DAY })]
  },
  {
    sessionId: 'alice-8', title: 'Queen’s croquet ground, loose notes - Oct 21, 2026', savedAt: '2026-10-21T10:00:00.000Z', openInTab: true,
    todos: [todo('todo-1-8', 'Trim the Queen’s second “Off with her head” in the croquet scene.', 'open', source('turn-2', 'Jill'), { priority: 'low', age: 14 * DAY }),
      todo('todo-2-8', 'Let the flamingo look at Alice once before it twists.', 'dismissed', source('turn-2', 'Jill'), { age: 14 * DAY })]
  }
];
const turns = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'Does the watch scene work?', timestamp: NOW - DAY, excerptVersion: 1 },
  { id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content: 'Mostly. The watch keeps perfect time after the fall.', timestamp: NOW - DAY + 1, excerptVersion: 1 }
];
const snapshot = (todos) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 1, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos, bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

const pageHtml = (theme) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: ${theme === 'light' ? '#ffffff' : '#1e1e1e'}; --vscode-font-family: sans-serif; } #root { height: 100%; }</style>
</head><body class="vscode-${theme}">
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  Date.now = () => ${NOW};
  window.__pmPosted = [];
  window.__pmScenario = { pages: [], changes: {} };
  const host = (m) => setTimeout(() => window.postMessage(m, '*'), 0);
  window.__pmVsCodeApi = {
    postMessage: (m) => {
      window.__pmPosted.push(m);
      const s = window.__pmScenario;
      if (m.type === 'workshop_request_todo_page') {
        const page = s.pages.shift();
        if (page) { host({ type: 'workshop_todo_page', source: 'extension.workshop', timestamp: 1, payload: { requestId: m.payload.requestId, roomRevision: m.payload.roomRevision, page } }); }
      }
      if (m.type === 'workshop_todo_screen_change' || m.type === 'workshop_todo_screen_undo') {
        const key = m.payload.todoId ?? 'undo';
        const answer = s.changes[key] ?? { outcome: 'changed', message: 'Changed.', status: m.payload.to };
        host({ type: 'workshop_todo_screen_result', source: 'extension.workshop', timestamp: 1, payload: { requestId: m.payload.requestId, ...answer } });
      }
    },
    getState: () => undefined,
    setState: () => {}
  };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;

const page = (sessions, remaining = 25, read = 12) => ({
  sessions, read, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining, ...(remaining ? { next: 'walk-1|f' } : {})
});

const STATES = [
  { name: 'screen-open', pages: [page(savedSessions)] },
  { name: 'row-details', pages: [page(savedSessions)], act: async (tab) => {
    await tab.getByRole('button', { name: /^Details: Check every place/ }).click();
  } },
  { name: 'row-states', pages: [page(savedSessions)], changes: { 'todo-1-3': { outcome: 'changed-elsewhere', message: 'This session changed while this screen was open, so nothing was changed. Try again.' } },
    act: async (tab) => {
      await tab.getByRole('button', { name: /^Complete: Check every place/ }).click();
      await tab.waitForTimeout(200);
      await tab.getByRole('button', { name: /^Complete: Decide whether Alice/ }).click();
    } },
  { name: 'completed', pages: [page(savedSessions, 0, 37)], act: async (tab) => {
    await tab.getByRole('radio', { name: /^Completed/ }).click();
  } },
  { name: 'nothing-open', todos: [], pages: [page([], 0, 37)] },
  { name: 'search-and-coverage', pages: [page(savedSessions)], act: async (tab) => {
    await tab.getByRole('searchbox', { name: 'Search to-dos' }).fill('dormouse');
  } }
];
const WIDTHS = [760, 1240];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const facts = {};
  for (const theme of ['dark', 'light']) {
    const pagePath = path.resolve(outDir, `workshop-${theme}.html`);
    fs.writeFileSync(pagePath, pageHtml(theme));
    for (const width of WIDTHS) {
      for (const state of STATES) {
        const tab = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 2 });
        await tab.goto(`file://${pagePath}`);
        await tab.evaluate((scenario) => { Object.assign(window.__pmScenario, scenario); }, { pages: state.pages, changes: state.changes ?? {} });
        await tab.evaluate((m) => window.postMessage(m, '*'), snapshot(state.todos ?? liveTodos));
        await tab.waitForTimeout(300);
        await tab.getByRole('button', { name: 'Sessions' }).click();
        await tab.getByText('To-dos…').click();
        await tab.waitForTimeout(400);
        if (state.act) { await state.act(tab); }
        await tab.waitForTimeout(500);
        const dialog = tab.getByRole('dialog', { name: 'To-dos' });
        if (!(await dialog.isVisible())) { errors.push(`${theme}-${width}-${state.name}: no To-dos dialog`); }
        const shown = await tab.evaluate(() => ({
          rows: [...document.querySelectorAll('.pm-ws-todo-browser-modal .pm-ws-session-browser-row strong')].map((node) => node.textContent),
          notes: [...document.querySelectorAll('.pm-ws-todo-browser-note')].map((node) => node.textContent.trim()),
          filter: [...document.querySelectorAll('.pm-ws-todo-browser-modal .pm-ws-marks-filter button')].map((node) => `${node.textContent.trim()}${node.getAttribute('aria-checked') === 'true' ? ' *' : ''}`),
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          focused: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim().slice(0, 40)
        }));
        facts[`${theme}-${width}-${state.name}`] = shown;
        if (shown.overflowX) { errors.push(`${theme}-${width}-${state.name}: page scrolls sideways`); }
        if (state.name === 'row-states' && !shown.notes.some((note) => note.startsWith('Completed.'))) { errors.push(`${theme}-${width}-row-states: no Undo line`); }
        if (state.name === 'search-and-coverage' && shown.rows.length !== 2) { errors.push(`${theme}-${width}-search: expected two rows, saw ${shown.rows.length}`); }
        const box = await tab.locator('.pm-ws-todo-browser-modal').boundingBox();
        await tab.screenshot({ path: path.join(outDir, `${theme}-${width}-${state.name}.png`), ...(box ? { clip: box } : {}) });
        await tab.close();
      }
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'errors.txt'), errors.join('\n'));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log(`ok: ${Object.keys(facts).length} states`);
})();
