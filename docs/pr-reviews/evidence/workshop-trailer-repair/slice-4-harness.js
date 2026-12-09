/*
 * Trailer Repair slice 4 visual harness (ADR 2026-12-04 D13; #70's design):
 * renders the built webview bundle in Chromium as the Workshop surface,
 * replays session snapshots as the host would project them (made-up,
 * Alice-style text), and captures a persona's saved-session link.
 *
 *   node slice-4-harness.js <bundle.js> <outDir>
 *
 * Captures, at deviceScaleFactor 2, each in dark and light (the design's
 * theme check: the frame's tokens swapped for a light set):
 *   slice-4-{dark,light}-{1240,760}.png  the full tab: Jill's reply ends with
 *                                        Open "…" in a new tab · at this message
 *   slice-4-{dark,light}-opening.png     after pressing it by keyboard: the
 *                                        chip keeps its place and focus
 *   slice-4-{dark,light}-opened.png      the answer `opened`: a check, and
 *                                        the line under the row
 *   slice-4-{dark,light}-turn-gone.png   the answer `turn-gone`: amber line
 *   slice-4-{dark,light}-gone.png        the answer `session-gone`: the chip
 *                                        stays focusable, described by its line
 *   slice-4-{dark,light}-landing.png     the destination tab sent a landing
 *                                        on a message no longer there: the
 *                                        toast
 * It prints whether the thread scrolls sideways, where focus sits, and the
 * chip's accessible name and description.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const SAVED = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const TITLE = 'alice-ch3.md - The Rabbit\u2019s watch runs backward - Nov 4, 2026';
const writer = (id, timestamp, content, extra = {}) => ({
  id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp, excerptVersion: 0, ...extra
});
const jill = (id, timestamp, content, extra = {}) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp, excerptVersion: 0, ...extra
});
const usage = (totalTokens) => ({ promptTokens: totalTokens - 120, completionTokens: 120, totalTokens, costUsd: totalTokens / 1e6 });
const LINK_ROOM = [
  writer('turn-1', 1, 'Didn\u2019t we decide which way the watch runs? I can\u2019t find where.'),
  jill('turn-2', 2, 'You did, a month ago, with Wren. In the session on the Rabbit\u2019s watch she argued it should lose time after the fall and never gain it, and you agreed to hold that through the tea party. Her reply is worth rereading before you change chapter three.',
    { usage: usage(6204), goToSavedSession: { sessionId: SAVED, turnId: 'turn-7-assistant-1' } })
];
const DESTINATION_ROOM = [
  writer('turn-1', 1, 'Which way does the watch run after the fall?'),
  jill('turn-2', 2, 'Let it lose time, never gain it. A watch that runs fast is only late for something; a watch that runs backward is going somewhere else, and so is Alice.', { usage: usage(5120) })
];
const snapshot = (turns, liveSessionId) => ({
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns, liveSessionId,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});
const summary = { sessionId: SAVED, title: TITLE, fileName: 'watch.json', kind: 'named', startedAt: 1, updatedAt: 2, timezone: 'America/Chicago',
  hostPersonaId: 'wren', participantPersonaIds: ['wren'], turnCount: 12, excerptWordCount: 900 };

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
  window.__pmPosted = [];
  window.__pmVsCodeApi = { postMessage: (message) => window.__pmPosted.push(message), getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
const pagePath = path.resolve(outDir, 'slice-4-workshop.html');
fs.writeFileSync(pagePath, pageHtml);

const post = (page, message) => page.evaluate((m) => window.postMessage(m, '*'), message);

const open = async (browser, width, theme, turns, liveSessionId = 'room-live') => {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  if (theme === 'light') {
    await page.addStyleTag({ content: LIGHT });
  }
  await post(page, snapshot(turns, liveSessionId));
  await page.waitForSelector('.pm-ws-turn-assistant');
  await page.waitForTimeout(300);
  // The saved list, answering the request the webview sent when the room was ready.
  const requestId = await page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_list_sessions').at(-1)?.payload?.requestId);
  await post(page, { type: 'workshop_sessions_data', source: 'extension.workshop', timestamp: 1,
    payload: { requestId, available: true, sessions: [summary] } });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const thread = document.querySelector('.pm-ws-thread'); thread.scrollTop = thread.scrollHeight; });
  await page.waitForTimeout(200);
  return page;
};

const sideways = (page) => page.evaluate(() => {
  const thread = document.querySelector('.pm-ws-thread');
  return thread.scrollWidth > thread.clientWidth;
});

/** A clip around the last reply and anything drawn under it. */
const clipLast = (page) => page.evaluate(() => {
  const thread = document.querySelector('.pm-ws-thread').getBoundingClientRect();
  const reply = [...document.querySelectorAll('.pm-ws-thread .pm-ws-turn-assistant')].at(-1).getBoundingClientRect();
  const top = Math.max(0, reply.top - 12);
  return { x: thread.left, y: top, width: thread.width, height: reply.bottom + 16 - top };
});

const press = async (page) => {
  await page.focus('.pm-ws-open-session');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  return page.evaluate(() => window.__pmPosted.filter((m) => m.type === 'workshop_open_saved_session').at(-1));
};

const answer = (page, pressed, outcome) => post(page, { type: 'workshop_open_saved_session_result', source: 'extension.workshop', timestamp: 2,
  payload: { requestId: pressed.payload.requestId, roomRevision: 1, turnId: pressed.payload.turnId, outcome } });

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of ['dark', 'light']) {
    for (const width of [1240, 760]) {
      const page = await open(browser, width, theme, LINK_ROOM);
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${width}.png`) });
      const name = await page.evaluate(() => document.querySelector('.pm-ws-open-session')?.getAttribute('aria-label'));
      console.log(`${theme} ${width}: sideways=${await sideways(page)} name="${name}"`);
      await page.close();
    }
    {
      const page = await open(browser, 1240, theme, LINK_ROOM);
      page.on('pageerror', (error) => errors.push(String(error)));
      const pressed = await press(page);
      console.log(`${theme} press payload: ${JSON.stringify(pressed.payload)}`);
      const focused = await page.evaluate(() => document.activeElement?.textContent);
      console.log(`${theme} opening: focus on "${focused}"`);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-opening.png`), clip: await clipLast(page) });
      await answer(page, pressed, 'opened');
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-opened.png`), clip: await clipLast(page) });
      await page.close();
    }
    for (const outcome of ['turn-gone', 'session-gone']) {
      const page = await open(browser, 1240, theme, LINK_ROOM);
      page.on('pageerror', (error) => errors.push(String(error)));
      const pressed = await press(page);
      await answer(page, pressed, outcome);
      await page.waitForTimeout(150);
      const described = await page.evaluate(() => {
        const chip = document.querySelector('.pm-ws-open-session');
        const note = document.getElementById(chip.getAttribute('aria-describedby') ?? '');
        return { disabled: chip.getAttribute('aria-disabled'), note: note?.textContent };
      });
      console.log(`${theme} ${outcome}: ${JSON.stringify(described)}`);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-${outcome === 'session-gone' ? 'gone' : 'turn-gone'}.png`), clip: await clipLast(page) });
      await page.close();
    }
    {
      const page = await open(browser, 1240, theme, DESTINATION_ROOM, SAVED);
      page.on('pageerror', (error) => errors.push(String(error)));
      await post(page, { type: 'workshop_land_on_turn', source: 'extension.workshop', timestamp: 3, payload: { sessionId: SAVED, landing: { kind: 'turn-gone' } } });
      await page.waitForSelector('.pm-ws-toast');
      await page.waitForTimeout(250);
      console.log(`${theme} landing: toast="${await page.evaluate(() => document.querySelector('.pm-ws-toast')?.textContent)}"`);
      await page.screenshot({ path: path.join(outDir, `slice-4-${theme}-landing.png`) });
      await page.close();
    }
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
