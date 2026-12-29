/*
 * Open tabs (#90) visual harness: renders the built webview bundle as the
 * Workshop, replays a room as the host would project it (made-up, Alice-style
 * text), and captures the link to an unsaved open tab.
 *
 *   node harness.js <bundle.js> <outDir>
 *
 * Per theme (dark, light, High Contrast), at deviceScaleFactor 2:
 *   {theme}-{1240,760}.png  the lookup cards and the reply's "Show the other tab"
 *   {theme}-shown.png       after the press: the tab is showing
 *   {theme}-closed.png      after the press: the tab is closed
 * It prints the contrast of the chip and its line, and any sideways scroll.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const [bundle, outDir] = process.argv.slice(2);

const VSCODE = {
  dark: { body: 'vscode-dark', vars: {
    'editor-background': '#1f1f1f', 'sideBar-background': '#181818', foreground: '#cccccc', descriptionForeground: '#9d9d9d',
    'button-background': '#0078d4', 'button-foreground': '#ffffff', focusBorder: '#0078d4' } },
  light: { body: 'vscode-light', vars: {
    'editor-background': '#ffffff', 'sideBar-background': '#f8f8f8', foreground: '#3b3b3b', descriptionForeground: '#3b3b3b',
    'button-background': '#005fb8', 'button-foreground': '#ffffff', focusBorder: '#005fb8' } },
  hc: { body: 'vscode-high-contrast', vars: {
    'editor-background': '#000000', 'sideBar-background': '#000000', foreground: '#ffffff', descriptionForeground: '#ffffff',
    'button-background': '#000000', 'button-foreground': '#ffffff', contrastBorder: '#6fc3df',
    contrastActiveBorder: '#f38518', focusBorder: '#f38518' } }
};
const OTHER = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const turn = (id, extra) => ({ id, kind: 'message', artifact: 'persona_message', timestamp: 1, excerptVersion: 0, ...extra });
const jill = { role: 'assistant', participant: 'host', personaId: 'jill', personaLabel: 'Jill' };
const card = (id, artifact, operation, requestSummary, content) => turn(id, {
  ...jill, artifact, content,
  capability: { operation, status: 'success', requestSummary, requestedByPersonaId: 'jill', invokedBy: { kind: 'host' } }
});
const turns = [
  turn('turn-1', { role: 'user', participant: 'writer', content: 'Look at the last few turns in the Tea party tab. Did we settle who pours?' }),
  card('turn-2', 'transcript_tabs', 'transcript.tabs', 'open Workshop tabs', '1 other Workshop tab open in this window.'),
  card('turn-3', 'transcript_read', 'transcript.read', '\u201cWorkshop \u00b7 Tea party\u201d \u00b7 last 6 messages', 'Open tab \u201cWorkshop \u00b7 Tea party\u201d'),
  turn('turn-4', { ...jill, content: 'Almost. In that tab the Hatter pours for everyone but Alice, and the last reply leaves the Dormouse asleep through it. Nobody has said yet whether Alice notices.',
    goToOpenTab: { sessionId: OTHER, turnId: 'turn-9-assistant-1' } })
];
const state = { type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1, payload: {
  session: {
    scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1, contextRevision: 0,
    contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [], standingDirectives: [], todos: [], bookmarks: [], reactions: [],
    turns, liveSessionId: 'room-live', turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
    participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
    conversationBehavior: { mode: 'workshop' }
  },
  writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
} };
const html = ({ body, vars }) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<style>html, body { height: 100%; margin: 0; } :root { ${Object.entries(vars).map(([k, v]) => `--vscode-${k}: ${v};`).join(' ')} --vscode-font-family: sans-serif; }
body { background: var(--vscode-editor-background); } #root { height: 100%; }</style></head>
<body class="${body}"><div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div><script>
window.__posted = []; const api = { postMessage: (m) => window.__posted.push(m), getState: () => undefined, setState: () => {} };
window.__pmVsCodeApi = api; window.acquireVsCodeApi = () => api;
window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script><script src="file://${path.resolve(bundle)}"></script></body></html>`;
/** WCAG contrast of an element's text on the first opaque background behind it. */
const contrast = (page, selector) => page.evaluate((selector) => {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (color) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] / 255 + under[i] * (1 - top[3] / 255));
  const element = document.querySelector(selector);
  const layers = [];
  for (let at = element; at; at = at.parentElement) { const c = rgba(getComputedStyle(at).backgroundColor); layers.push(c); if (c[3] === 255) break; }
  const ground = layers.reverse().reduce((under, layer) => over(layer, under), [255, 255, 255]);
  const ink = over(rgba(getComputedStyle(element).color), ground);
  const light = (c) => c.map((v) => v / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [a, b] = [light(ink), light(ground)].sort((x, y) => y - x);
  return Number(((a + 0.05) / (b + 0.05)).toFixed(2));
}, selector);
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const facts = {};
  const errors = [];
  await Promise.all(Object.entries(VSCODE).map(async ([theme, look]) => {
    const file = path.resolve(outDir, `${theme}.tmp.html`);
    fs.writeFileSync(file, html(look));
    const open = async (width) => {
      const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.goto(`file://${file}`);
      await page.waitForTimeout(400);
      const send = (m) => page.evaluate((m) => window.postMessage(m, '*'), m);
      await send({ type: 'settings_data', source: 'extension.configuration', timestamp: 1, payload: { settings: { 'ui.theme': 'follow-vscode' } } });
      await send(state);
      await page.waitForSelector('.pm-ws-open-session');
      await page.waitForTimeout(300);
      return { page, send };
    };
    facts[theme] = {};
    for (const width of [1240, 760]) {
      const { page } = await open(width);
      facts[theme][width] = { chip: await contrast(page, '.pm-ws-open-session'), sideways: await page.evaluate(() => { const t = document.querySelector('.pm-ws-thread'); return t.scrollWidth > t.clientWidth; }) };
      await page.screenshot({ path: path.join(outDir, `${theme}-${width}.png`) });
      await page.close();
    }
    for (const [shot, outcome] of [['shown', 'revealed'], ['closed', 'tab-closed']]) {
      const { page, send } = await open(760);
      await page.focus('.pm-ws-open-session');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(100);
      const pressed = await page.evaluate(() => window.__posted.filter((m) => m.type === 'workshop_open_saved_session').at(-1).payload);
      await send({ type: 'workshop_open_saved_session_result', source: 'extension.workshop', timestamp: 2, payload: { ...pressed, outcome } });
      await page.waitForSelector('.pm-ws-open-session-note');
      await page.waitForTimeout(200);
      facts[theme][shot] = { note: await contrast(page, '.pm-ws-open-session-note'), focus: await page.evaluate(() => document.activeElement?.className) };
      const reply = page.locator('.pm-ws-thread .pm-ws-turn-assistant').last();
      await reply.scrollIntoViewIfNeeded();
      await reply.screenshot({ path: path.join(outDir, `${theme}-${shot}.png`) });
      await page.close();
    }
    fs.unlinkSync(file);
  }));
  await browser.close();
  console.log(JSON.stringify(facts, null, 1));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
