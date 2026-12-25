/*
 * 2.21.1 cost lines, the other screens that draw the shared saved-item row:
 * the session browser and the Bookmarks, To-dos and Reactions tabs, from the
 * base bundle and this branch's, at 480, 760 and 1240 px. Every element's
 * markup, box and computed style in the dialog must match. (Lightbox boards
 * draw it too, on their own surface; both changed rules name the Workshop's.)
 *
 * Control: the base bundle against itself also reports none different.
 *
 *   node parity.js <base webview.js> <head webview.js> <facts.json>
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { chromium } = require('playwright');

const [base, head, out] = process.argv.slice(2);
const NOW = Date.UTC(2026, 11, 23, 15);
const LONG = 'chapters/book-1/07-a-mad-tea-party-with-a-very-long-name.md';
const session = (id, kind, title) => ({
  sessionId: id, title, fileName: `${id}.json`, kind, startedAt: NOW - 9e6, updatedAt: NOW - 6e5, timezone: 'UTC', hostPersonaId: 'jill',
  participantPersonaIds: ['jill', 'margot'], turnCount: 14, excerptWordCount: 508, excerptLabel: LONG, excerptIdentity: LONG, preview: 'Who counts the cups?', scope: 'excerpt'
});
const SESSIONS = { available: true, current: session('current-id', 'current', 'A room'), sessions: [session('n1', 'named', 'Tea party'), session('n2', 'named', 'Croquet')] };
const turn = (id, content) => ({ id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content, timestamp: NOW, excerptVersion: 0 });
const SNAPSHOT = {
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1, payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1, contextRevision: 0,
      contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [], standingDirectives: [], reactions: [],
      todos: [{ id: 'todo-1', text: 'Count the cups again', status: 'open', stale: false, createdAt: NOW, source: { kind: 'host_turn', personaId: 'jill',
        turnId: 'turn-1', participantLabel: 'Jill', findingKey: 'f1', findingText: 'Seven cups, one chipped', excerptVersion: 0 } }],
      bookmarks: [{ id: 'bm-1', turnId: 'turn-1', label: 'Seven cups', participant: 'host', personaId: 'jill', inWindow: true }],
      turns: [turn('turn-1', 'Seven cups, one of them chipped.')], turnRewindability: {}, totalTurns: 1, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
  }
};
const MESSAGE = { kind: 'reply', speaker: 'Jill', content: 'Seven cups, one of them chipped.', timestamp: NOW };
const REACTED = [{ turnId: 'turn-1', speaker: 'Jill', identity: 'jill', message: MESSAGE, newestAt: NOW,
  reactions: [{ reaction: 'heart', author: { kind: 'writer' }, label: 'You', createdAt: NOW }] }];
const BOOKMARKED = [{ bookmarkId: 'bm-1', turnId: 'turn-1', label: 'Seven cups', createdAt: NOW, speaker: 'Jill', identity: 'jill', message: MESSAGE }];
const PAGE = { sessions: [], read: 0, unreadable: 0, unreadableSessions: [], ambiguous: 0, ambiguousSessionIds: [], remaining: 0 };

const html = (bundle) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<style>html, body { height: 100%; margin: 0; } body { --vscode-editor-background: #1f1f1f; --vscode-foreground: #ccc; } #root { height: 100%; }
*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }</style></head>
<body class="vscode-dark"><div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div><script>
  Date.now = () => ${NOW};
  const answer = (type, payload) => setTimeout(() => window.postMessage({ type, source: 'extension.workshop', timestamp: 1, payload }, '*'), 0);
  window.__pmVsCodeApi = { getState: () => undefined, setState: () => {}, postMessage: ({ type, payload }) => {
    if (type === 'workshop_list_sessions') { answer('workshop_sessions_data', { ...${JSON.stringify(SESSIONS)}, requestId: payload.requestId }); }
    if (type === 'workshop_request_live_bookmarks') { answer('workshop_live_bookmarks', { requestId: payload.requestId, roomRevision: 1, bookmarks: ${JSON.stringify(BOOKMARKED)} }); }
    if (/^workshop_request_(bookmark|reaction)_page$/.test(type)) { answer(type.replace('request_', ''), { requestId: payload.requestId, roomRevision: 1, page: ${JSON.stringify(PAGE)} }); }
    if (type === 'workshop_request_live_reactions') { answer('workshop_live_reactions', { requestId: payload.requestId, roomRevision: 1, messages: ${JSON.stringify(REACTED)} }); }
  } };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script><script src="file://${path.resolve(bundle)}"></script></body></html>`;

const SCREENS = { sessions: /^Browse all/, bookmarks: 'Bookmarks…', todos: 'To-dos…', reactions: 'Reactions…' };
const hash = value => crypto.createHash('sha256').update(value).digest('hex').slice(0, 16);

async function measure(browser, bundle, tag, name, width) {
  const file = path.resolve(path.dirname(out), `parity-${tag}-${name}-${width}.html`);
  fs.writeFileSync(file, html(bundle));
  const tab = await browser.newPage({ viewport: { width, height: 1000 }, locale: 'en-US', timezoneId: 'UTC' });
  tab.setDefaultTimeout(8000);
  try {
    await tab.goto(`file://${file}`);
    await tab.waitForTimeout(250);
    await tab.evaluate(m => window.postMessage(m, '*'), SNAPSHOT);
    await tab.getByRole('button', { name: 'Sessions' }).click();
    await tab.getByText(SCREENS[name]).first().click();
    const dialog = tab.getByRole('dialog');
    await dialog.locator('.pm-ws-session-browser-row .pm-ws-session-row-meta').first().waitFor();
    // Settled: the markup has not changed for 300 ms.
    for (let last = ''; ;) {
      const now = await dialog.innerHTML();
      if (now === last) { break; }
      last = now;
      await tab.waitForTimeout(300);
    }
    const facts = await dialog.evaluate(node => ({
      rows: node.querySelectorAll('.pm-ws-session-browser-row').length, 
      // A screen-reader line is announced after a delay; its hidden text is not part of the drawing.
      markup: node.outerHTML.replace(/(<div class="sr-only"[^>]*>)[^<]*/g, '$1'),
      styles: [node, ...node.querySelectorAll('*')].map((el) => {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return [box.x, box.y, box.width, box.height, ...Array.from(style).sort().map(prop => `${prop}:${style.getPropertyValue(prop)}`)].join('|');
      }).join('\n')
    }));
    return { rows: facts.rows, markup: hash(facts.markup), styles: hash(facts.styles) };
  } catch (error) {
    throw new Error(`${tag} ${name} ${width}: ${error.message.split('\n')[0]}`);
  } finally {
    await tab.close();
    fs.unlinkSync(file);
  }
}

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  await Promise.all(Object.keys(SCREENS).map(async (name) => {
    for (const width of [480, 760, 1240]) {
      const [before, after] = await Promise.all([measure(browser, base, 'base', name, width), measure(browser, head, 'head', name, width)]);
      facts[`${name}-${width}`] = { same: JSON.stringify(before) === JSON.stringify(after), ...after };
    }
  }));
  await browser.close();
  fs.writeFileSync(out, JSON.stringify(Object.fromEntries(Object.keys(facts).sort().map(k => [k, facts[k]])), null, 1) + '\n');
  const different = Object.keys(facts).filter(key => !facts[key].same);
  console.log(`${Object.keys(facts).length} screens, ${different.length} different`, Object.entries(facts).map(([k, v]) => `${k}:${v.rows}`).join(' '));
  if (different.length) { console.error(different.join('\n')); process.exit(1); }
})().catch((error) => { console.error(String(error).slice(0, 600)); process.exit(1); });
