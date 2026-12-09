/*
 * D9 visual harness (ADR 2026-12-09 D9): renders the built webview bundle as
 * the Workshop surface, replays a session snapshot with both optional
 * instruction states, opens Conversation settings → Advanced and captures the
 * two rows the table draws (Drawings in replies, Next prompt suggestions).
 *
 *   node advanced-harness.js <webview-bundle.js> <outDir>
 *
 * Captures, at deviceScaleFactor 2, dark (the Workshop's warm-dark tokens) and
 * light (the frame's tokens swapped for a light set), at 1240 and 760 px:
 *   advanced-{dark,light}-{1240,760}.png
 * The states are the defaults: Drawings off, Next prompt suggestions on.
 * It prints the rows it found, each switch's state and whether the page
 * scrolls sideways.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const turns = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'Where does the dock scene start to drag?', timestamp: 1, excerptVersion: 0 },
  { id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill',
    content: 'Right after Alice lifts the lantern. The Rabbit has already left the pilings, so the next paragraph has nothing to push against.', timestamp: 2, excerptVersion: 0 }
];
const snapshot = {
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
    optionalInstructions: { drawings: false, nextPrompt: true },
    persistence: { available: true, degradedConversationKeys: [] }
  }
};

const LIGHT = `[data-pm-frame="fulltab"] {
  --pm-bg: #f6f1ea; --pm-bg-grad-top: #efe6d9;
  --pm-surface: #fffaf3; --pm-surface-2: #f3eadf; --pm-surface-3: #e9dccb; --pm-inset: #f1e8dc;
  --pm-border: #d9c9b6; --pm-border-2: #c4b09a; --pm-border-soft: #e4d7c6;
  --pm-text: #2a2018; --pm-text-2: #4a3c2f; --pm-muted: #6b5a49; --pm-dim: #85735f; --pm-faint: #b3a391;
  --pm-accent: #c8552c; --pm-accent-hi: #b0451c; --pm-accent-lo: #d27650; --pm-accent-soft: rgba(200, 85, 44, 0.12);
  --pm-blue: #2b6fc0; --pm-green: #2f8a4d; --pm-pink: #b83a7c; --pm-amber: #946400; --pm-red: #c0432c;
}`;

const pagePath = path.resolve(outDir, 'advanced-workshop.html');
fs.writeFileSync(pagePath, `<!DOCTYPE html>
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
</body></html>`);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(`file://${pagePath}`);
      await page.waitForTimeout(400);
      if (theme === 'light') await page.addStyleTag({ content: LIGHT });
      await page.evaluate((message) => window.postMessage(message, '*'), snapshot);
      await page.waitForTimeout(400);
      await page.getByRole('button', { name: /conversation settings/i }).first().click();
      await page.getByRole('tab', { name: 'Advanced' }).click();
      await page.waitForTimeout(300);
      const modal = page.locator('.pm-ws-modal, [role="dialog"]').first();
      await modal.screenshot({ path: path.join(outDir, `advanced-${theme}-${width}.png`) });
      const facts = await page.evaluate(() => ({
        rows: [...document.querySelectorAll('[data-pm-optional-instruction]')].map((row) => row.getAttribute('data-pm-optional-instruction')),
        switches: [...document.querySelectorAll('[role="switch"]')].map((s) => `${s.getAttribute('aria-label') || s.textContent.trim()}=${s.getAttribute('aria-checked')}`),
        horizontalScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth
      }));
      console.log(`${theme} ${width}:`, JSON.stringify(facts));
      await page.close();
    }
  }
  await browser.close();
  if (errors.length) console.log('page errors:', errors);
})();
