/*
 * Workshop Drawings slice 1 visual harness (ADR 2026-12-09 D1–D4): renders the
 * built webview bundle in Chromium as the Workshop surface (the way
 * webviewHtml.ts stamps #root), replays a session snapshot whose replies hold
 * ` ```svg ` blocks, and captures the drawing and the Advanced row.
 *
 *   node slice-1-harness.js <webview-bundle.js> <outDir>
 *
 * The room (made-up, Alice-style text):
 *   turn-1 the writer asks for the shape of the first five chapters
 *   turn-2 Jill: prose, a drawing (with a script and a remote image the
 *          sanitizer removes), more prose
 *   turn-3 the writer asks for the dock scene's layout
 *   turn-4 Jill: a drawing that is not well-formed (code + host line)
 * Captures, at deviceScaleFactor 2, in dark (the Workshop's warm-dark tokens)
 * and light (the frame's tokens swapped for a light set):
 *   slice-1-{dark,light}-{1240,760}.png   the thread
 *   slice-1-{dark,light}-advanced.png     Conversation settings → Advanced
 * It prints whether the thread scrolls sideways, each drawing's size, any
 * request that left the page, and whether a script ran.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { ARC, BROKEN } = require('./drawings.fixture');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const writer = (id, timestamp, content) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0
});
const jill = (id, timestamp, content) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0
});
const fence = (body) => '```svg\n' + body + '\n```';
const TURNS = [
  writer('turn-1', 1, 'Can you show me the shape of the first five chapters? I feel like the middle sags.'),
  jill('turn-2', 2, `It doesn't sag so much as climb late. Here's the arc as I read it:\n\n${fence(ARC)}\n\nThe pressure builds slowly through chapters two and three, peaks when Alice reaches the dock, and drops hard in four. Five recovers some of it, which is why the ending still feels like it has somewhere to go.`),
  writer('turn-3', 3, 'And the dock scene itself, who stands where?'),
  jill('turn-4', 4, `A rough map:\n\n${fence(BROKEN)}\n\nThe Rabbit is on the far pilings, out of reach; Alice is on the boards with the lantern.`)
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
    optionalInstructions: { drawings: true },
    persistence: { available: true, degradedConversationKeys: [] }
  }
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
const pagePath = path.resolve(outDir, 'slice-1-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const open = async (browser, width, theme, requests) => {
  const page = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
  page.on('request', (request) => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  if (theme === 'light') await page.addStyleTag({ content: LIGHT });
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot(TURNS));
  await page.waitForSelector('.pm-ws-drawing img');
  await page.waitForTimeout(400);
  return page;
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const requests = [];
      const page = await open(browser, width, theme, requests);
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.evaluate(() => document.querySelector('.pm-ws-drawing').scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `slice-1-${theme}-${width}.png`) });
      const facts = await page.evaluate(() => {
        const thread = document.querySelector('.pm-ws-thread');
        const image = document.querySelector('.pm-ws-drawing img');
        return {
          horizontalScroll: thread.scrollWidth > thread.clientWidth,
          drawing: [Math.round(image.getBoundingClientRect().width), Math.round(image.getBoundingClientRect().height)],
          naturalWidth: image.naturalWidth,
          alt: image.alt,
          liveSvg: document.querySelectorAll('.pm-ws-thread svg.pm-drawing, .markdown-content > svg').length,
          fallbackNote: document.querySelector('.pm-ws-drawing-note')?.textContent,
          scriptRan: window.__pwned === true
        };
      });
      console.log(`${theme} ${width}:`, JSON.stringify({ ...facts, requests }));
      if (width === 1240) {
        const settings = page.getByRole('button', { name: /conversation settings/i }).first();
        if (await settings.count()) {
          await settings.click();
          await page.getByRole('tab', { name: 'Advanced' }).click();
          await page.waitForTimeout(300);
          const modal = page.locator('.pm-ws-modal, [role="dialog"]').first();
          await modal.screenshot({ path: path.join(outDir, `slice-1-${theme}-advanced.png`) });
        } else {
          console.log('No Conversation settings button found');
        }
      }
      await page.close();
    }
  }
  await browser.close();
  if (errors.length) console.log('page errors:', errors);
})();
