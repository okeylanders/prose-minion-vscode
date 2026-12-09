/*
 * Workshop tab sync slice 4 visual harness (ADR 2026-12-09 D5, D7; #72):
 * renders the built webview bundle in Chromium as the Workshop surface, the
 * way slice 3's harness does, replays a room with a draft in the composer,
 * then replays what the host posts for a dirty tab and a removed file.
 *
 *   node slice-4-harness.js <bundle.js> <outDir>
 *
 * Captures, at deviceScaleFactor 2, in dark and light (the design's theme
 * check), at 1240 px and 760 px:
 *   slice-4-changed-{dark,light}-{1240,760}.png  the changed banner: the line
 *       naming the kept copy, Reload and Save mine as a copy
 *   slice-4-pending-{dark,light}-{1240,760}.png  Save mine as a copy pressed:
 *       both choices aria-disabled and still focusable (PR #445 P3-6), the
 *       pressed one reading "Saving…"
 *   slice-4-removed-{dark,light}-{1240,760}.png  the removed banner after a
 *       Save again that met another window's save (busy): Save again and
 *       Close, with the line under the banner
 * It prints whether the page or the banner scrolls sideways, the banner's
 * text and buttons, the choice posted (ids only) and the composer's text.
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
  window.__pmPosted = []; window.__pmVsCodeApi = { postMessage: (message) => window.__pmPosted.push(message), getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
const pagePath = path.resolve(outDir, 'slice-4-workshop.html');
fs.writeFileSync(pagePath, pageHtml);


const KEPT = 'Alice and the watch (local recovery)';
const fileSync = (state, syncId, extra = {}) => ({
  type: 'workshop_session_file_sync', source: 'extension.workshop', timestamp: 10,
  payload: { syncId, roomRevision: 1, kind: 'named', state, ...extra }
});
const choiceResult = (requestId, outcome) => ({
  type: 'workshop_session_file_sync_choice_result', source: 'extension.workshop', timestamp: 11,
  payload: { requestId, outcome }
});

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
      const measure = () => page.evaluate(() => {
        const banner = document.querySelector('.pm-ws-session-file-banner');
        const choice = [...window.__pmPosted].reverse().find((message) => message.type === 'workshop_session_file_sync_choice');
        return {
          pageScrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          bannerScrollsSideways: banner ? banner.scrollWidth > banner.clientWidth : null,
          banner: banner?.textContent,
          buttons: banner ? [...banner.querySelectorAll('button')].map((button) => `${button.textContent}${button.getAttribute('aria-disabled') === 'true' ? ' (aria-disabled)' : ''}`) : [],
          choice: choice && Object.keys(choice.payload).sort().join(','),
          composer: document.querySelector('textarea').value
        };
      });
      await post(snapshot(BEFORE, 1));
      await page.waitForSelector('.pm-ws-thread [data-turn-id="turn-4"]');
      await page.fill('textarea', 'Alice, half a thought about the watch');

      await post(fileSync('changed', 'session-file-sync-2', { recoveryTitle: KEPT }));
      await page.waitForSelector('.pm-ws-session-file-banner');
      await page.screenshot({ path: path.join(outDir, `slice-4-changed-${theme}-${width}.png`) });
      console.log(`changed ${theme} ${width}:`, JSON.stringify(await measure()));

      await page.click('.pm-ws-session-file-banner button:nth-of-type(2)');
      await page.waitForSelector('text=Saving…');
      await page.screenshot({ path: path.join(outDir, `slice-4-pending-${theme}-${width}.png`) });
      console.log(`pending ${theme} ${width}:`, JSON.stringify(await measure()));
      const pressed = await page.evaluate(() => window.__pmPosted.filter((message) => message.type === 'workshop_session_file_sync_choice').at(-1).payload.requestId);
      await post(choiceResult(pressed, 'done'));
      await post(fileSync('settled', 'session-file-sync-3'));

      await post(fileSync('removed', 'session-file-sync-4'));
      await page.waitForSelector('text=Save again');
      await page.click('text=Save again');
      const again = await page.evaluate(() => window.__pmPosted.filter((message) => message.type === 'workshop_session_file_sync_choice').at(-1).payload.requestId);
      await post(choiceResult(again, 'busy'));
      await page.waitForSelector('.pm-ws-session-file-banner-error');
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(outDir, `slice-4-removed-${theme}-${width}.png`) });
      console.log(`removed ${theme} ${width}:`, JSON.stringify(await measure()));
      await page.close();
    }
  }
  await browser.close();
  fs.unlinkSync(pagePath);
  if (errors.length) { console.error('page errors:', errors); process.exitCode = 1; }
})();
