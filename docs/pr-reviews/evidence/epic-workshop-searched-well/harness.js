/*
 * The Searched well (ADR 2026-11-03 D11; feature #57): renders the built
 * webview bundle in Chromium as the Workshop surface, replays one session
 * snapshot, and captures the rail's Material tab with Read in and the
 * Searched well, at 760 and 1240 px, deviceScaleFactor 2.
 *
 *   node harness.js <bundle.js> <outDir>
 *
 * The room (made-up, Alice-style text): Jill's Passage Search, a session
 * search, and Margot's Category Search with a long ask the host cut.
 * The full tab has one theme (warm dark, styles/fulltab/tokens.css), so
 * there is no light capture.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const at = Date.UTC(2026, 11, 4, 15, 14);
const turn = (id, n, extra) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content: 'I looked through the hall scenes for you.', timestamp: at + n, excerptVersion: 0, ...extra
});
const turns = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'Where does Alice cry?', timestamp: at, excerptVersion: 0 },
  turn('turn-2', 1),
  turn('turn-3', 2, { content: 'Three moments, all in the hall.' })
];
const searched = {
  omitted: 0,
  rows: [
    { kind: 'passage-search', instances: 3, files: 1, turnId: 'turn-2', ask: 'Where does Alice cry in the hall?', at: at + 60000, personaId: 'jill', byLabel: 'Jill', inWindow: true },
    { kind: 'session-search', scope: 'all', hits: 4, sessions: 2, turnId: 'turn-3', ask: '"pool of tears" in this conversation and saved sessions', at: at + 120000, personaId: 'jill', byLabel: 'Jill', inWindow: true },
    { kind: 'category-search', words: 5, occurrences: 12, files: 2, turnId: 'turn-1', ask: 'words for falling, sinking, tumbling and every other way Alice goes down the rabbit hole without a ledge to catch…', at: at + 180000, personaId: 'margot', byLabel: 'Margot', inWindow: false }
  ]
};
const snapshot = {
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns, searched,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
};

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
const pagePath = path.resolve(outDir, 'workshop.html');
fs.writeFileSync(pagePath, pageHtml);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const width of [760, 1240]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(`file://${pagePath}`);
    await page.waitForTimeout(400);
    await page.evaluate((message) => window.postMessage(message, '*'), snapshot);
    await page.waitForSelector('.pm-ws-searched', { state: 'attached' });
    // At 900 px and below the rail starts collapsed; open it as the writer would.
    if (!(await page.isVisible('.pm-ws-searched'))) {
      await page.click('.pm-ws-rail-strip-tab[aria-label^="Material"]');
      await page.waitForSelector('.pm-ws-searched');
      await page.waitForTimeout(300);
    }
    await page.locator('.pm-ws-searched').scrollIntoViewIfNeeded();
    const readIn = await page.locator('.pm-ws-readin').first().boundingBox();
    const well = await page.locator('.pm-ws-searched').boundingBox();
    const x = Math.max(0, Math.min(readIn.x, well.x) - 8);
    const y = Math.max(0, readIn.y - 8);
    await page.screenshot({ path: path.join(outDir, `searched-${width}.png`), clip: { x, y, width: Math.max(readIn.width, well.width) + 16, height: well.y + well.height - y + 8 } });
    await page.screenshot({ path: path.join(outDir, `tab-${width}.png`) });
    const facts = await page.evaluate(() => {
      const ask = [...document.querySelectorAll('.pm-ws-searched-ask')].map((node) => ({ oneLine: node.getClientRects().length === 1 && node.scrollHeight <= node.clientHeight + 1, cut: node.scrollWidth > node.clientWidth }));
      const rail = document.querySelector('.pm-ws-searched').closest('[role="tabpanel"]');
      return { ask, railScrollsSideways: rail.scrollWidth > rail.clientWidth };
    });
    console.log(width, JSON.stringify(facts));
    await page.close();
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
