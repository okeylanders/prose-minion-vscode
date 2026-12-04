/*
 * Trailer Repair slice 2 visual harness (ADR 2026-12-04 D5, D6; #71's
 * design, frames 2 to 6): renders the built webview bundle in Chromium as
 * the Workshop surface, replays session snapshots as the host would project
 * them (made-up, Alice-style text), and captures Try again.
 *
 *   node slice-2-harness.js <bundle.js> <outDir>
 *
 * Rooms:
 *   offered  Jill's latest reply dropped a passage search (unknown group);
 *            the warning offers Try again beside Dismiss
 *   landed   Try again answered with the request alone: the ask and the
 *            answer don't draw; the card lands in the original bubble, whose
 *            usage counts the answer (6,204 + 3,666 = 9,870 processed)
 *   again    the trailer-only answer dropped it again: the same bubble warns,
 *            "Jill tried again, and…"
 *   prose    the answer held prose too: a request line, then its own bubble
 * Captures, at deviceScaleFactor 2, each in dark and light (the design's
 * theme check: the frame's tokens swapped for a light set):
 *   slice-2-{dark,light}-{1240,760}.png  offered, the full tab
 *   slice-2-{dark,light}-asking.png      offered after pressing Try again:
 *                                        "Asking Jill again…", still focused
 *   slice-2-{dark,light}-landed.png      landed, the bubble
 *   slice-2-{dark,light}-again.png       again, the bubble and its warning
 *   slice-2-{dark,light}-prose.png       prose, the request line and bubble
 * It prints whether the thread scrolls sideways, and where focus sits.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const writer = (id, timestamp, content, extra = {}) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0, ...extra
});
const jill = (id, timestamp, content, extra = {}) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0, ...extra
});
const usage = (totalTokens) => ({ promptTokens: totalTokens - 120, completionTokens: 120, totalTokens, costUsd: totalTokens / 1e6 });
const WARNING = { rows: [{ kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] }], retry: 'offered' };
const CARD = { question: 'Where does the light change in the glasshouse?', scopes: [{ kind: 'group', group: 'chapters' }], view: { status: 'pending' } };
const ASK = writer('turn-3', 3, 'Asked Jill to send the passage search again.', { trailerRetryRequest: { sourceTurnId: 'turn-2' } });
const opening = [
  writer('turn-1', 1, 'Can you find every place the light changes in the glasshouse chapters?')
];
const source = (extra = {}) => jill('turn-2', 2, 'Replied without a message.', { usage: usage(6204), ...extra });
const ROOMS = {
  offered: [...opening, source({ trailerWarning: WARNING })],
  landed: [...opening, source(), ASK,
    jill('turn-4', 4, 'Asked for a passage search.', { usage: usage(3666), trailerRetryAnswer: { sourceTurnId: 'turn-2', trailersOnly: true }, passageSearchRequest: CARD })],
  again: [...opening, source(), ASK,
    jill('turn-4', 4, 'Replied without a message.', { usage: usage(3666), trailerRetryAnswer: { sourceTurnId: 'turn-2', trailersOnly: true }, trailerWarning: WARNING })],
  prose: [...opening, source(), ASK,
    jill('turn-4', 4, 'I spelled the group wrong the first time; this one searches the chapters.', { usage: usage(3810), trailerRetryAnswer: { sourceTurnId: 'turn-2', trailersOnly: false }, passageSearchRequest: CARD })]
};
const snapshot = (turns) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

// The design's theme check (assets/trailer-warning.css, `.mk-light`): the frame's tokens swapped for a light set.
const LIGHT = `[data-pm-frame="fulltab"] {
  --pm-bg: #f6f1ea; --pm-bg-grad-top: #efe6d9;
  --pm-surface: #fffaf3; --pm-surface-2: #f3eadf; --pm-surface-3: #e9dccb; --pm-inset: #f1e8dc;
  --pm-border: #d9c9b6; --pm-border-2: #c4b09a; --pm-border-soft: #e4d7c6;
  --pm-text: #2a2018; --pm-text-2: #4a3c2f; --pm-muted: #6b5a49; --pm-dim: #85735f; --pm-faint: #b3a391;
  --pm-accent: #c8552c; --pm-accent-hi: #b0451c; --pm-accent-lo: #d27650; --pm-accent-soft: rgba(200, 85, 44, 0.12);
  --pm-blue: #2b6fc0; --pm-green: #2f8a4d; --pm-pink: #b83a7c; --pm-amber: #946400; --pm-red: #c0432c;
}`;

const pageHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: #1e1e1e; --vscode-font-family: sans-serif; } #root { height: 100%; }</style>
</head><body>
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  window.__pmVsCodeApi = { postMessage: () => {}, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
const pagePath = path.resolve(outDir, 'slice-2-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const open = async (browser, width, theme, turns) => {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  if (theme === 'light') {
    await page.addStyleTag({ content: LIGHT });
  }
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot(turns));
  await page.waitForSelector('.pm-ws-turn-assistant');
  await page.waitForTimeout(300);
  await page.evaluate(() => { const thread = document.querySelector('.pm-ws-thread'); thread.scrollTop = thread.scrollHeight; });
  await page.waitForTimeout(200);
  return page;
};

const sideways = (page) => page.evaluate(() => {
  const thread = document.querySelector('.pm-ws-thread');
  return thread.scrollWidth > thread.clientWidth;
});

/** A clip around the thread's last two turns and anything drawn under them. */
const clipLast = (page) => page.evaluate(() => {
  const thread = document.querySelector('.pm-ws-thread').getBoundingClientRect();
  const turns = [...document.querySelectorAll('.pm-ws-thread [data-turn-id], .pm-ws-thread .pm-ws-trailer-warning, .pm-ws-thread .pm-ws-offer-request')];
  const boxes = turns.slice(-3).map((node) => node.getBoundingClientRect());
  const top = Math.min(...boxes.map((box) => box.top)) - 12;
  const bottom = Math.max(...boxes.map((box) => box.bottom)) + 16;
  return { x: thread.left, y: Math.max(0, top), width: thread.width, height: bottom - Math.max(0, top) };
});

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await open(browser, width, theme, ROOMS.offered);
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.screenshot({ path: path.join(outDir, `slice-2-${theme}-${width}.png`) });
      console.log(`${theme} ${width} offered: sideways=${await sideways(page)}`);
      if (width === 1240) {
        await page.focus('.pm-ws-trailer-warning-retry');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.pm-ws-trailer-warning-asked');
        await page.waitForTimeout(150);
        const focused = await page.evaluate(() => document.activeElement?.textContent);
        console.log(`${theme} asking: focus on "${focused}"`);
        await page.screenshot({ path: path.join(outDir, `slice-2-${theme}-asking.png`), clip: await clipLast(page) });
      }
      await page.close();
    }
    for (const name of ['landed', 'again', 'prose']) {
      const page = await open(browser, 1240, theme, ROOMS[name]);
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.screenshot({ path: path.join(outDir, `slice-2-${theme}-${name}.png`), clip: await clipLast(page) });
      console.log(`${theme} ${name}: sideways=${await sideways(page)} bubbles=${await page.evaluate(() => document.querySelectorAll('.pm-ws-turn-assistant').length)}`);
      await page.close();
    }
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
