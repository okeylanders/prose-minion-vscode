/*
 * Workshop Saved-Item Screens, slice 2 (#69): the Reactions tab and the
 * screen's tab row. Renders a built webview bundle in Chromium as the Workshop
 * surface (the way webviewHtml.ts stamps #root), replays one session snapshot,
 * opens Sessions → Reactions…, answers the tab's own requests as the host
 * would (the open room's reacted messages and saved sessions' pages, echoing
 * each request's id), and captures each state at 760 and 1240 px, under VS
 * Code's dark and light body classes.
 *
 *   node reactions-harness.js <webview.js> <outDir>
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
const you = (reaction, age) => ({ reaction, author: { kind: 'writer' }, label: 'You', createdAt: NOW - age });
const persona = (reaction, label, age) => ({ reaction, author: { kind: 'host' }, label, createdAt: NOW - age });
const reply = (speaker, content) => ({ kind: 'reply', speaker, content, timestamp: NOW - DAY });
const row = (turnId, speaker, text, reactions, extra = {}) => ({
  turnId, speaker, text, message: extra.message ?? (speaker === 'You' ? { kind: 'writer', speaker, content: text, timestamp: NOW - DAY } : reply(speaker, text)),
  reactions, newestAt: Math.max(...reactions.map((reaction) => reaction.createdAt)), ...(speaker === 'You' ? {} : { identity: 'wren' }), ...extra
});

const SPLIT = 'The Dormouse doesn’t need a speech. Let it say one thing, half asleep, and let the Hatter talk over it.\n\nThen the teapot. Alice notices it before anyone else does, and that is the turn.\n\nLeave the riddle unanswered.';
const SPLIT_PARTS = SPLIT.split('\n\n');
const liveMessages = [
  row('turn-2', 'Wren', 'The watch keeps perfect time after the fall, which undercuts the joke. Let it lose a minute each time the Rabbit checks it.', [you('fire', 20 * 60_000), you('heart', 19 * 60_000)]),
  row('turn-3', 'You', 'What if the Rabbit never looks at the watch at all?', [persona('mind-blown', 'Wren', 15 * 60_000)]),
  row('turn-4', 'Wren', SPLIT_PARTS[1], [you('heart', 10 * 60_000), persona('sparkles', 'Jill', 9 * 60_000)], { part: 1, partCount: 3, message: reply('Wren', SPLIT) })
];
const savedSessions = [
  {
    sessionId: 'alice-3', title: 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026', savedAt: '2026-11-04T10:00:00.000Z',
    messages: [
      row('turn-6', 'Jill', 'The Duchess scene is the only place the baby is real. Keep it short and let the pepper do the talking.', [you('thumbs-up', 5 * DAY)]),
      row('turn-8', 'Jill', 'Two of the three jokes in the trial are the same joke. Keep the jury slates; cut the second pun.', [you('heart', 6 * DAY), you('eyes', 6 * DAY)], { partCount: 2, wholeReply: true })
    ]
  },
  {
    sessionId: 'alice-8', title: 'Queen’s croquet ground, loose notes - Oct 21, 2026', savedAt: '2026-10-21T10:00:00.000Z', openInTab: true,
    messages: [row('turn-2', 'Wren', 'The flamingo should look at Alice once before it twists. That look is the whole scene.', [you('grimace', 14 * DAY), persona('heart', 'Wren', 14 * DAY)])]
  }
];
const turns = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'Does the watch scene work?', timestamp: NOW - DAY, excerptVersion: 1 },
  { id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'wren', personaLabel: 'Wren', content: liveMessages[0].text, timestamp: NOW - DAY + 1, excerptVersion: 1 }
];
const snapshot = {
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 1, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'wren', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
};

const pageHtml = (theme) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: ${theme === 'light' ? '#ffffff' : '#1e1e1e'}; --vscode-font-family: sans-serif; } #root { height: 100%; }</style>
</head><body class="vscode-${theme}">
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  Date.now = () => ${NOW};
  window.__pmScenario = { pages: [], live: [] };
  const host = (m) => setTimeout(() => window.postMessage(m, '*'), 0);
  window.__pmVsCodeApi = {
    postMessage: (m) => {
      const s = window.__pmScenario;
      if (m.type === 'workshop_request_reaction_page') {
        const page = s.pages.shift();
        if (page) { host({ type: 'workshop_reaction_page', source: 'extension.workshop', timestamp: 1, payload: { requestId: m.payload.requestId, roomRevision: m.payload.roomRevision, page } }); }
      }
      if (m.type === 'workshop_request_live_reactions') {
        host({ type: 'workshop_live_reactions', source: 'extension.workshop', timestamp: 1, payload: { requestId: m.payload.requestId, roomRevision: m.payload.roomRevision, messages: s.live } });
      }
      if (m.type === 'workshop_request_todo_page') {
        host({ type: 'workshop_todo_page', source: 'extension.workshop', timestamp: 1, payload: { requestId: m.payload.requestId, roomRevision: m.payload.roomRevision,
          page: { sessions: [], read: 12, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining: 0 } } });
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
  { name: 'tab-open', pages: [page(savedSessions)] },
  { name: 'filtered', pages: [page(savedSessions)], act: async (tab) => {
    await tab.getByRole('group', { name: 'Show reactions' }).getByRole('button', { name: /^heart,/ }).click();
    await tab.getByRole('radio', { name: /^You/ }).click();
  } },
  { name: 'by-session', pages: [page(savedSessions, 0, 37)], act: async (tab) => {
    await tab.locator('.pm-ws-sessions-group-control button', { hasText: 'Session' }).click();
  } },
  { name: 'search-and-coverage', pages: [page(savedSessions)], act: async (tab) => {
    await tab.getByRole('searchbox', { name: 'Search reacted messages' }).fill('teapot');
  } },
  { name: 'nothing-to-show', live: [], pages: [page([], 0, 37)] },
  { name: 'preview', pages: [page(savedSessions)], dialog: 'Wren’s reply', act: async (tab) => {
    await tab.getByRole('button', { name: /^Preview Wren’s reply: Then the teapot/ }).click();
  } },
  { name: 'to-dos-tab', pages: [page(savedSessions)], dialog: 'To-dos', act: async (tab) => {
    await tab.getByRole('tab', { name: 'To-dos' }).click();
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
        await tab.evaluate((scenario) => { Object.assign(window.__pmScenario, scenario); }, { pages: state.pages, live: state.live ?? liveMessages });
        await tab.evaluate((m) => window.postMessage(m, '*'), snapshot);
        await tab.waitForTimeout(300);
        await tab.getByRole('button', { name: 'Sessions' }).click();
        await tab.getByText('Reactions…').click();
        await tab.waitForTimeout(400);
        if (state.act) { await state.act(tab); }
        await tab.waitForTimeout(500);
        const dialogName = state.dialog ?? 'Reactions';
        const dialog = tab.getByRole('dialog', { name: dialogName });
        if (!(await dialog.isVisible())) { errors.push(`${theme}-${width}-${state.name}: no ${dialogName} dialog`); }
        const shown = await tab.evaluate(() => ({
          rows: [...document.querySelectorAll('.pm-ws-reactscreen-modal .pm-ws-session-browser-row strong')].map((node) => node.textContent.slice(0, 60)),
          badges: [...document.querySelectorAll('.pm-ws-reactscreen-modal .pm-ws-session-badge')].map((node) => node.textContent.trim()),
          pills: [...document.querySelectorAll('.pm-ws-reactscreen-who > span')].map((node) => node.getAttribute('aria-label')),
          chips: [...document.querySelectorAll('[role="dialog"] .pm-ws-marks-filter button')].map((node) =>
            `${node.getAttribute('aria-label') ?? node.textContent.trim()}${node.getAttribute('aria-pressed') === 'true' || node.getAttribute('aria-checked') === 'true' ? ' *' : ''}`),
          tabs: [...document.querySelectorAll('[role="dialog"] [role="tab"]')].map((node) => `${node.textContent}${node.getAttribute('aria-selected') === 'true' ? ' *' : ''}`),
          empty: [...document.querySelectorAll('.pm-ws-reactscreen-modal .pm-ws-sessions-empty')].map((node) => node.textContent.trim()),
          previewWho: document.querySelector('.pm-ws-reactscreen-preview-who')?.textContent ?? null,
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          focused: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim().slice(0, 40)
        }));
        facts[`${theme}-${width}-${state.name}`] = shown;
        const key = `${theme}-${width}-${state.name}`;
        if (shown.overflowX) { errors.push(`${key}: page scrolls sideways`); }
        if (state.name === 'tab-open' && !shown.badges.includes('Part 2 of 3')) { errors.push(`${key}: no part badge`); }
        if (state.name === 'filtered' && shown.rows.length !== 3) { errors.push(`${key}: expected three rows, saw ${shown.rows.length}`); }
        if (state.name === 'search-and-coverage' && shown.rows.length !== 1) { errors.push(`${key}: expected one row, saw ${shown.rows.length}`); }
        if (state.name === 'preview' && !shown.previewWho?.includes('Part 2 of 3 is the part reacted to.')) { errors.push(`${key}: no part line in the preview`); }
        if (state.name === 'to-dos-tab' && !shown.tabs.includes('To-dos *')) { errors.push(`${key}: the To-dos tab is not selected`); }
        const selector = state.name === 'preview' ? '.pm-ws-text-sheet' : state.name === 'to-dos-tab' ? '.pm-ws-todo-browser-modal' : '.pm-ws-reactscreen-modal';
        const box = await tab.locator(selector).boundingBox();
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
