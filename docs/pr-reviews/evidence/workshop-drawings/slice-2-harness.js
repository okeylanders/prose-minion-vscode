/*
 * Workshop Drawings slice 2 visual harness (ADR 2026-12-09 D7): renders the
 * built webview bundle in Chromium as the Workshop surface, replays a room
 * whose replies hold ` ```mermaid ` blocks of every writer diagram type, one
 * unsupported type (pie) and one broken block, and captures them.
 *
 *   node slice-2-harness.js <apps/vscode-extension/dist/webview.js> <outDir>
 *
 * Prints, per capture: which diagrams drew, each fallback line, any request
 * that left the page, and the bytes the page loaded before and after the
 * first diagram (webview.js, then Mermaid's chunks).
 *   slice-2-{dark,light}-{1240,760}.png   the whole thread (a viewport as tall as it)
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const { DIAGRAMS, UNSUPPORTED, BROKEN } = require('./diagrams.fixture');

const [bundle, outDir, mode] = process.argv.slice(2);
// `first`: one flowchart only, to measure what the first diagram loads; no captures.
const FIRST = mode === 'first';
fs.mkdirSync(outDir, { recursive: true });

const writer = (id, timestamp, content) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0
});
const jill = (id, timestamp, content) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0
});
const fence = (body) => '```mermaid\n' + body + '\n```';
const TURNS = [writer('turn-0', 1, 'Show me the story as diagrams, one of each kind.')];
let n = 1;
for (const [name, body] of Object.entries(FIRST ? { flowchart: DIAGRAMS.flowchart } : DIAGRAMS)) {
  TURNS.push(jill(`turn-${n}`, ++n, `The ${name}:\n\n${fence(body)}`));
}
if (!FIRST) {
  TURNS.push(jill('turn-pie', ++n, `A pie, which Prose Minion doesn't draw:\n\n${fence(UNSUPPORTED)}`));
  TURNS.push(jill('turn-broken', ++n, `And a broken one:\n\n${fence(BROKEN)}`));
}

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
    writerProfile: {}, webResearch: { enabled: false }, optionalInstructions: { drawings: true },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

const LIGHT = `[data-pm-frame="fulltab"] {
  --pm-bg: #f6f1ea; --pm-bg-grad-top: #efe6d9;
  --pm-surface: #fffaf3; --pm-surface-2: #f3eadf; --pm-surface-3: #e9dccb; --pm-inset: #f1e8dc;
  --pm-border: #d9c9b6; --pm-border-2: #c4b09a; --pm-border-soft: #e4d7c6;
  --pm-text: #2a2018; --pm-text-2: #4a3c2f; --pm-muted: #6b5a49; --pm-dim: #85735f; --pm-faint: #b3a391;
  --pm-accent: #c8552c; --pm-accent-hi: #b0451c; --pm-accent-lo: #d27650; --pm-accent-soft: rgba(200, 85, 44, 0.12);
}`;

const bundlePath = path.resolve(bundle);
const pagePath = path.resolve(path.dirname(bundlePath), 'slice-2-harness-page.html');
fs.writeFileSync(pagePath, `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: #1e1e1e; } #root { height: 100%; }</style>
</head><body>
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  window.__pmVsCodeApi = { postMessage: () => {}, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="webview.js"></script>
</body></html>`);

const fileBytes = (url) => { try { return fs.statSync(new URL(url)).size; } catch { return 0; } };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of FIRST ? ['dark'] : ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: 1 });
      page.on('pageerror', (error) => errors.push(String(error)));
      const loads = [];
      const outside = [];
      page.on('request', (request) => {
        const url = request.url();
        if (/^https?:/.test(url)) outside.push(url);
        if (url.startsWith('file:') && url.endsWith('.js')) loads.push(url);
      });
      await page.goto(`file://${pagePath}`);
      await page.waitForTimeout(500);
      const initial = loads.reduce((sum, url) => sum + fileBytes(url), 0);
      if (theme === 'light') await page.addStyleTag({ content: LIGHT });
      await page.evaluate((message) => window.postMessage(message, '*'), snapshot(TURNS));
      await page.waitForFunction((count) => document.querySelectorAll('.pm-ws-drawing-pending').length === 0
        && document.querySelectorAll('[data-pm-drawing="mermaid"], .pm-ws-drawing-fallback').length >= count, TURNS.length - 1, { timeout: 30000 });
      await page.waitForTimeout(500);
      const chunks = loads.filter((url) => url.includes('/webview-chunks/'));
      const facts = await page.evaluate(() => ({
        drawn: [...document.querySelectorAll('[data-pm-drawing="mermaid"] img')].map((img) => `${img.naturalWidth}x${img.naturalHeight}`),
        notes: [...document.querySelectorAll('.pm-ws-drawing-note')].map((note) => note.textContent),
        liveSvg: document.querySelectorAll('.pm-ws-thread .markdown-content svg').length,
        horizontalScroll: (() => { const t = document.querySelector('.pm-ws-thread'); return t.scrollWidth > t.clientWidth; })()
      }));
      console.log(`${theme} ${width}:`, JSON.stringify({
        ...facts, outside,
        bytes: { initial, mermaidChunks: chunks.reduce((sum, url) => sum + fileBytes(url), 0), chunkFiles: chunks.length }
      }));
      if (FIRST) { await page.close(); break; }
      if (theme === 'dark' && width === 1240) {
        // Each drawn diagram's SVG by source, for the export page (export-page.evidence.ts) to draw as the host would.
        const rendered = await page.evaluate(() => [...document.querySelectorAll('[data-pm-drawing="mermaid"] img')]
          .map((img) => decodeURIComponent(img.src.split(',')[1])));
        fs.writeFileSync(path.join(outDir, 'diagrams-rendered.json'),
          JSON.stringify(Object.fromEntries(Object.values(DIAGRAMS).map((source, index) => [source, rendered[index]])), null, 1));
      }
      // A viewport tall enough for the whole thread, so one capture shows every diagram.
      const tall = await page.evaluate(() => document.querySelector('.pm-ws-thread').scrollHeight);
      await page.setViewportSize({ width, height: Math.min(tall + 700, 14000) });
      await page.waitForTimeout(400);
      await page.locator('.pm-ws-thread').screenshot({ path: path.join(outDir, `slice-2-${theme}-${width}.png`) });
      await page.close();
    }
  }
  await browser.close();
  fs.unlinkSync(pagePath);
  if (errors.length) console.log('page errors:', errors);
})();
