/*
 * BYOK costs (#88, lane B of 2.21) visual harness: renders the built webview
 * bundle in Chromium under VS Code's own themes (body class and --vscode-*
 * variables, as full-tab-theme/harness.js does), with the palette following
 * VS Code, and captures a cost billed to the writer's own provider key.
 *
 *   node harness.js <bundle.js> <outDir>
 *
 * Workshop (760 and 1240 px), made-up Alice text, as the host projects it:
 *   turn-2 Jill: a reply on the writer's Anthropic key, its charge reported
 *   turn-4 Jill: a reply whose Anthropic charge wasn't reported, estimated (≈)
 *   turn-6 Jill: a mixed reply, the writer's keys and OpenRouter, its call
 *          table open (focus on the usage line)
 *   footer: the OpenRouter balance's tooltip, its last request on the writer's key
 * Sidebar (300 and 440 px): the balance pill's "Last request in this window".
 *
 * The cost words are the host's (`costView`, `lastRequestCost`), written here
 * as the one helper writes them (shared/utils/inferenceCost.ts; its tests pin
 * each line).
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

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

const page = (surface, theme) => {
  const t = VSCODE[theme];
  const vars = Object.entries(t.vars).map(([k, v]) => `--vscode-${k}: ${v};`).join(' ');
  const frame = surface === 'workshop' ? ' data-pm-frame="fulltab"' : '';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { ${vars} --vscode-font-family: sans-serif; --vscode-font-size: 13px;
background-color: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style>
</head><body class="${t.body}">
<div id="root" data-pm-surface="${surface}"${frame}></div>
<script>
  window.__pmVsCodeApi = { postMessage: () => {}, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
};

const msg = (type, payload) => ({ type, source: 'extension.test', timestamp: 1, payload });
const view = (text, figure, payer, extra = {}) => ({
  text, figure, payer, complete: true, approximate: false, byok: true, parts: [], estimatedCalls: 0, unavailableCalls: 0, ...extra
});
const HAIKU = 'anthropic/claude-haiku-4.5';
const call = (fields) => ({
  purpose: 'reply', requestedModelId: HAIKU, calledServiceTier: 'standard', billedCostUsd: 0, promptTokens: 4414,
  cachedPromptTokens: 0, cacheWriteTokens: 4401, outputTokens: 4, byok: true, servedProvider: 'Anthropic', ...fields
});
const writer = (id, t, content) => ({ id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp: t, excerptVersion: 0 });
const jill = (id, t, content, inferenceCalls, costView) => ({
  id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  personaId: 'jill', personaLabel: 'Jill', content, timestamp: t, excerptVersion: 0, inferenceCalls, costView
});

const REPORTED = '$0.0055, billed to your Anthropic key';
const ESTIMATED = '≈ $0.0055, estimated, billed to your Anthropic key';
const MIXED = '≈ $0.0056: ≈ $0.0055 estimated, billed to your Anthropic and OpenAI keys; < $0.0001 billed by OpenRouter';
const TURNS = [
  writer('turn-1', 1, 'Where does the light change in the glasshouse chapter?'),
  jill('turn-2', 2, 'Three places: the lamp Alice lights, the moon through the roof, and the candle she carries down.',
    [call({ upstreamCostUsd: 0.00553425, cacheWriteTtl: '5m' })], { total: view(REPORTED, '$0.0055', 'your Anthropic key'), calls: [view(REPORTED, '$0.0055', 'your Anthropic key')] }),
  writer('turn-3', 3, 'And the watch?'),
  jill('turn-4', 4, 'It stops at six, the hour the Hatter keeps.',
    [call({ cacheWriteTtl: '5m' })], { total: view(ESTIMATED, '≈ $0.0055', 'your Anthropic key', { approximate: true, estimatedCalls: 1 }), calls: [view(ESTIMATED, '≈ $0.0055', 'your Anthropic key', { approximate: true })] }),
  writer('turn-5', 5, 'Check the chapter for the cups too.'),
  jill('turn-6', 6, 'Seven cups, one of them chipped, and the Dormouse asleep in the teapot.', [
    call({ cachedPromptTokens: 4401, cacheWriteTokens: 0 }),
    call({ requestedModelId: 'openai/gpt-4.1-mini', promptTokens: 14, cachedPromptTokens: 0, cacheWriteTokens: 0, outputTokens: 2, servedProvider: 'OpenAI' }),
    { purpose: 'capability-follow-up', requestedModelId: 'openai/gpt-5-mini', calledServiceTier: 'standard', billedCostUsd: 0.00008525,
      promptTokens: 13, cachedPromptTokens: 0, outputTokens: 41, reasoningTokens: 0, byok: false, servedProvider: 'Azure' }
  ], {
    total: view(MIXED, '≈ $0.0056', 'your keys + OpenRouter', { approximate: true, estimatedCalls: 2 }),
    calls: [
      view('≈ $0.0005, estimated, billed to your Anthropic key', '≈ $0.0005', 'your Anthropic key', { approximate: true }),
      view('< $0.0001, estimated, billed to your OpenAI key', '< $0.0001', 'your OpenAI key', { approximate: true }),
      view('< $0.0001', '< $0.0001', 'OpenRouter', { byok: false })
    ]
  })
];
const workshopSnapshot = msg('workshop_session_state', {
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
});
const chrome = [
  msg('api_key_status', { hasSavedKey: true }),
  msg('account_balance_data', { status: 'ok', balance: { totalCredits: 20, totalUsage: 7.42, remaining: 12.58 }, fetchedAt: 1 }),
  msg('token_usage_update', {
    totals: { promptTokens: 13254, completionTokens: 53, totalTokens: 13307, costUsd: 0.00008525 },
    lastRequestCost: view(REPORTED, '$0.0055', 'your Anthropic key')
  })
];

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const errors = [];
  for (const theme of Object.keys(VSCODE)) {
    for (const [surface, widths] of [['workshop', [1240, 760]], ['sidebar', [440, 300]]]) {
      const file = path.resolve(outDir, `page-${surface}-${theme}.html`);
      fs.writeFileSync(file, page(surface, theme));
      for (const width of widths) {
        const tab = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
        tab.on('pageerror', (error) => errors.push(String(error)));
        await tab.goto(`file://${file}`);
        await tab.waitForTimeout(300);
        const send = (m) => tab.evaluate((x) => window.postMessage(x, '*'), m);
        for (const m of chrome) await send(m);
        await send(msg('settings_data', { settings: { 'ui.theme': 'follow-vscode' } }));
        const shot = `${surface}-${theme}-${width}`;
        if (surface === 'workshop') {
          await send(workshopSnapshot);
          await tab.waitForSelector('.pm-ws-turn-usage-line');
          await tab.evaluate(() => { const thread = document.querySelector('.pm-ws-thread'); thread.scrollTop = thread.scrollHeight; });
          await tab.waitForTimeout(300);
          await tab.screenshot({ path: path.join(outDir, `${shot}.png`) });
          const lines = await tab.$$('.pm-ws-turn-usage-line');
          await lines[lines.length - 1].focus();
          await tab.waitForSelector('[role="tooltip"]:not([hidden])');
          await tab.waitForTimeout(200);
          await tab.screenshot({ path: path.join(outDir, `${shot}-calls.png`) });
          facts[shot] = await tab.evaluate(() => ({
            usageLines: [...document.querySelectorAll('.pm-ws-turn-usage-line')].map((line) => line.getAttribute('aria-label')),
            costCells: [...document.querySelectorAll('[role="tooltip"]:not([hidden]) td:last-child')].map((cell) => cell.textContent),
            horizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
            tooltipOverflows: (() => { const tip = document.querySelector('[role="tooltip"]:not([hidden])'); return tip ? tip.getBoundingClientRect().right > window.innerWidth : null; })()
          }));
        } else {
          await tab.waitForSelector('.pm-balance-sub');
          await tab.waitForTimeout(200);
          const pill = await tab.$('.pm-balance-pill');
          const box = await pill.boundingBox();
          await tab.screenshot({ path: path.join(outDir, `${shot}.png`), clip: { x: 0, y: 0, width, height: Math.min(900, box.y + box.height + 80) } });
          facts[shot] = await tab.evaluate(() => {
            const sub = document.querySelector('.pm-balance-sub');
            const rect = sub.getBoundingClientRect();
            return { text: sub.textContent, right: Math.round(rect.right), fits: rect.right <= window.innerWidth,
              horizontalScroll: document.documentElement.scrollWidth > window.innerWidth };
          });
        }
        await tab.close();
      }
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'facts.json'), JSON.stringify(facts, null, 2));
  console.log(JSON.stringify(facts, null, 2));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
