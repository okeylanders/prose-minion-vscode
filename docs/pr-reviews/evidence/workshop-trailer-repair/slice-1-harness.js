/*
 * Trailer Repair slice 1 visual harness (ADR 2026-12-04 D1–D3; #71's
 * design): renders the built webview bundle in Chromium as the Workshop
 * surface (the way webviewHtml.ts stamps #root), replays session snapshots
 * whose replies carry the host's `trailerWarning` views, and captures the
 * warning.
 *
 *   node slice-1-harness.js <bundle.js> <outDir>
 *
 * Room A (made-up, Alice-style text), as the host would project it:
 *   turn-1 the writer asks for the light in the glasshouse chapters
 *   turn-2 Jill: prose, then a passage search dropped (unknown group); the
 *          room has moved on, so Dismiss alone and its second line
 *   turn-3 the writer asks for edits and a note
 *   turn-4 Jill: "Replied without a message.", two kinds dropped (2 of 3
 *          suggested edits malformed; a change to a memory note whose text
 *          isn't in the note); the latest reply
 * Room B: one reply whose suggested edit was dropped because file edits are
 *   off (the "turned off" second line).
 * Captures, at deviceScaleFactor 2, each in dark (the Workshop's warm-dark
 * tokens) and light (the design's theme check: the frame's tokens swapped
 * for a light set):
 *   slice-1-{dark,light}-1240.png   room A, the full tab at 1240 px
 *   slice-1-{dark,light}-760.png    room A, the full tab at 760 px
 *   slice-1-{dark,light}-off.png    room B's warning, 1240 px
 * It prints whether the thread scrolls sideways and each warning's width.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const writer = (id, timestamp, content) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0
});
const jill = (id, timestamp, content, trailerWarning) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0, trailerWarning
});
const ROOM_A = [
  writer('turn-1', 1, 'Can you find every place the light changes in the glasshouse chapters?'),
  jill('turn-2', 2, 'I\'m running a passage search across the glasshouse chapters now; it should catch the lamp, the moon through the roof and the candle Alice carries down.', {
    rows: [{ kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] }], retry: 'not-latest'
  }),
  writer('turn-3', 3, 'While that runs, tighten the three lines about the watch, and note that the Rabbit\'s watch runs backward.'),
  jill('turn-4', 4, 'Replied without a message.', {
    rows: [
      { kind: 'file-edit', kept: 1, reasons: [{ reason: 'malformed', count: 2 }] },
      { kind: 'memory', kept: 0, reasons: [{ reason: 'find-not-found', count: 1 }] }
    ],
    retry: 'offered'
  })
];
const ROOM_B = [
  writer('turn-1', 1, 'Fix the comma splice in the second paragraph.'),
  jill('turn-2', 2, 'Replied without a message.', {
    rows: [{ kind: 'file-edit', kept: 0, reasons: [{ reason: 'off', count: 1 }] }], retry: 'turned-off'
  })
];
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
const pagePath = path.resolve(outDir, 'slice-1-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const open = async (browser, width, theme, turns) => {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  if (theme === 'light') {
    await page.addStyleTag({ content: LIGHT });
  }
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot(turns));
  await page.waitForSelector('.pm-ws-trailer-warning');
  await page.waitForTimeout(300);
  return page;
};

const measure = (page) => page.evaluate(() => {
  const thread = document.querySelector('.pm-ws-thread');
  return {
    horizontalScroll: thread.scrollWidth > thread.clientWidth,
    warnings: [...document.querySelectorAll('.pm-ws-trailer-warning-in')].map((box) => Math.round(box.getBoundingClientRect().width))
  };
});

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await open(browser, width, theme, ROOM_A);
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.evaluate(() => { const thread = document.querySelector('.pm-ws-thread'); thread.scrollTop = thread.scrollHeight; });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `slice-1-${theme}-${width}.png`) });
      console.log(`${theme} ${width}:`, JSON.stringify(await measure(page)));
      await page.close();
    }
    const page = await open(browser, 1240, theme, ROOM_B);
    const box = await page.evaluate(() => {
      const turn = document.querySelector('.pm-ws-turn-assistant').getBoundingClientRect();
      const warning = document.querySelector('.pm-ws-trailer-warning').getBoundingClientRect();
      return { x: Math.min(turn.left, warning.left) - 16, y: turn.top - 12, right: Math.max(turn.right, warning.right) + 16, bottom: warning.bottom + 16 };
    });
    await page.screenshot({ path: path.join(outDir, `slice-1-${theme}-off.png`), clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.right - Math.max(0, box.x), height: box.bottom - Math.max(0, box.y) } });
    await page.close();
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
