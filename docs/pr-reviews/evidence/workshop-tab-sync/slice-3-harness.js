/*
 * Workshop tab sync slice 3 visual harness (ADR 2026-12-09 D4; #72): renders
 * the built webview bundle in Chromium as the Workshop surface (the way
 * webviewHtml.ts stamps #root), replays a room, types a draft into the
 * composer, then replays what the host posts for a clean reload: `reloading`,
 * the new room's session state, `reloaded`. Captures the quiet line.
 *
 *   node slice-3-harness.js <bundle.js> <outDir>
 *
 * The room (made-up, Alice-style text): the writer and Jill, four turns; the
 * reloaded version adds the reply another window wrote. Captures, at
 * deviceScaleFactor 2, in dark (the Workshop's warm-dark tokens) and light
 * (the frame's tokens swapped for a light set, the design's theme check):
 *   slice-3-{dark,light}-1240.png   the full tab at 1240 px, the toast showing
 *   slice-3-{dark,light}-760.png    the full tab at 760 px
 * It prints whether the thread scrolls sideways, the toast's text and the
 * composer's text after the reload (it must be the draft).
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const writer = (id, timestamp, content) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0
});
const jill = (id, timestamp, content) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0
});
const BEFORE = [
  writer('turn-1', 1, 'Where does the Rabbit first check his watch?'),
  jill('turn-2', 2, 'On the riverbank, just before he vanishes down the hole. Alice notices the waistcoat before the watch, which is a nice order.'),
  writer('turn-3', 3, 'Does the second check land as hard?'),
  jill('turn-4', 4, 'Softer. By then the reader expects it, so the line could carry a new detail: the watch is two days slow.')
];
const AFTER = [...BEFORE,
  writer('turn-5', 5, 'Keep the two days slow. Where else could it echo?'),
  jill('turn-6', 6, 'At the tea party, where the Hatter\'s watch also tells the day of the month. One echo is enough.')
];
const snapshot = (turns, roomRevision) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: roomRevision,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision,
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
const sync = (state, roomRevision) => ({
  type: 'workshop_session_file_sync', source: 'extension.workshop', timestamp: 10,
  payload: { syncId: 'session-file-sync-1', roomRevision, kind: 'named', state }
});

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
const pagePath = path.resolve(outDir, 'slice-3-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(`file://${pagePath}`);
      await page.waitForTimeout(400);
      if (theme === 'light') { await page.addStyleTag({ content: LIGHT }); }
      const post = (message) => page.evaluate((data) => window.postMessage(data, '*'), message);
      await post(snapshot(BEFORE, 1));
      await page.waitForSelector('.pm-ws-thread [data-turn-id="turn-4"]');
      await page.fill('textarea', 'Alice, half a thought about the watch');
      await post(sync('reloading', 1));
      await post(snapshot(AFTER, 2));
      await page.waitForSelector('.pm-ws-thread [data-turn-id="turn-6"]');
      await post(sync('reloaded', 2));
      await page.waitForSelector('text=Reloaded: this session changed on disk.');
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(outDir, `slice-3-${theme}-${width}.png`) });
      console.log(`${theme} ${width}:`, JSON.stringify(await page.evaluate(() => {
        const thread = document.querySelector('.pm-ws-thread');
        return {
          horizontalScroll: thread.scrollWidth > thread.clientWidth,
          toast: [...document.querySelectorAll('[role="status"]')].map((node) => node.textContent).find((text) => text.includes('Reloaded')),
          composer: document.querySelector('textarea').value
        };
      })));
      await page.close();
    }
  }
  await browser.close();
  fs.unlinkSync(pagePath);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
