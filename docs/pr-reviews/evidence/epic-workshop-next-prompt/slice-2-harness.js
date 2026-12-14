/*
 * Recommended Next Prompt slice 2 visual harness (ADR 2026-12-04, addendum
 * 2026-12-09, N7–N9; #75): renders the built webview bundle in Chromium as
 * the Workshop surface (the way webviewHtml.ts stamps #root), replays a
 * session snapshot whose latest reply carries a `nextPrompt`, and captures
 * the composer's ghost, its hint, Tab's accepted draft and Escape's dismissal.
 *
 *   node slice-2-harness.js <bundle.js> <outDir>
 *
 * The room (made-up, Alice-style text), as the host would project it:
 *   turn-1 the writer asks about the Rabbit's opening
 *   turn-2 Jill answers and suggests the writer's next message
 * Captures, at deviceScaleFactor 2, each in dark (the Workshop's warm-dark
 * tokens) and light (the frame's tokens swapped for a light set):
 *   slice-2-{dark,light}-{1240,760}.png        the ghost and its hint
 *   slice-2-{dark,light}-accepted.png          after Tab, 1240 px
 *   slice-2-{dark,light}-dismissed.png         after Escape, 1240 px
 * It prints the placeholder, the hint, whether the textarea is described by
 * it, and whether the page scrolls sideways.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const SUGGESTION = "Can you show me where the Rabbit's hurry first slows down, line by line?";
const TURNS = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', timestamp: 1, excerptVersion: 0,
    content: 'Does the opening rush too much? Alice barely has time to notice the Rabbit before she follows it.' },
  { id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', timestamp: 2, excerptVersion: 0,
    personaId: 'jill', personaLabel: 'Jill',
    content: 'It moves fast on purpose, and mostly it earns it: the waistcoat pocket is the hook. The one place it outruns Alice is the jump from the hedge to the rabbit-hole; she decides before we feel her decide.',
    nextPrompt: { text: SUGGESTION } }
];
const snapshot = {
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns: TURNS,
      turnRewindability: {}, totalTurns: TURNS.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
};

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

const open = async (browser, width, theme) => {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  if (theme === 'light') {
    await page.addStyleTag({ content: LIGHT });
  }
  await page.evaluate((message) => window.postMessage(message, '*'), snapshot);
  await page.waitForSelector('.pm-ws-composer-ghost-hint');
  await page.waitForTimeout(300);
  return page;
};

const measure = (page) => page.evaluate(() => {
  const input = document.querySelector('.pm-ws-comp-input');
  const hint = document.querySelector('.pm-ws-composer-ghost-hint');
  return {
    placeholder: input.placeholder,
    value: input.value,
    hint: hint ? hint.textContent : null,
    describedByHint: !!hint && (input.getAttribute('aria-describedby') || '').split(' ').includes(hint.id),
    horizontalScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth
  };
});

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await open(browser, width, theme);
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.screenshot({ path: path.join(outDir, `slice-2-${theme}-${width}.png`) });
      console.log(`${theme} ${width}:`, JSON.stringify(await measure(page)));
      await page.close();
    }
    for (const [key, name] of [['Tab', 'accepted'], ['Escape', 'dismissed']]) {
      const page = await open(browser, 1240, theme);
      await page.focus('.pm-ws-comp-input');
      await page.keyboard.press(key);
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `slice-2-${theme}-${name}.png`) });
      console.log(`${theme} ${name}:`, JSON.stringify(await measure(page)));
      await page.close();
    }
  }
  fs.unlinkSync(pagePath);
  await browser.close();
  console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
})();
