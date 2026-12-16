/*
 * Workshop Reports tab (#86 phase 1; ADR 2026-12-15 addendum): renders a
 * built webview bundle in Chromium as the Workshop surface, under VS Code's
 * Dark Modern, Light Modern and High Contrast themes (body class and
 * --vscode-* variables), opens Sessions → Saved reports…, answers the tab's
 * requests as the host would (pages, open, the text search, echoing each
 * request id), and captures each state at 760 and 1240 px.
 *
 *   node reports-harness.js <webview.js> <outDir>
 *
 * Made-up *Alice* text; nothing reaches a provider. A state whose page does
 * not show what it should is written to errors.txt and the harness exits 1.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const NOW = Date.UTC(2026, 11, 16, 15);
const WALK = '11111111-1111-4111-8111-111111111111';
const VSCODE = {
  dark: { body: 'vscode-dark', vars: {
    'editor-background': '#1f1f1f', foreground: '#cccccc', descriptionForeground: '#9d9d9d',
    disabledForeground: '#cccccc80', 'button-background': '#0078d4', 'button-foreground': '#ffffff',
    'button-hoverBackground': '#026ec1', 'button-secondaryBackground': '#313131',
    'button-secondaryForeground': '#cccccc', focusBorder: '#0078d4' } },
  light: { body: 'vscode-light', vars: {
    'editor-background': '#ffffff', foreground: '#3b3b3b', descriptionForeground: '#3b3b3b',
    disabledForeground: '#61616180', 'button-background': '#005fb8', 'button-foreground': '#ffffff',
    'button-hoverBackground': '#0258a8', 'button-secondaryBackground': '#e5e5e5',
    'button-secondaryForeground': '#3b3b3b', focusBorder: '#005fb8' } },
  hc: { body: 'vscode-high-contrast', vars: {
    'editor-background': '#000000', foreground: '#ffffff', descriptionForeground: '#ffffff',
    disabledForeground: '#a5a5a5', 'button-background': '#000000', 'button-foreground': '#ffffff',
    'button-secondaryBackground': '#000000', 'button-secondaryForeground': '#ffffff',
    contrastBorder: '#6fc3df', contrastActiveBorder: '#f38518', focusBorder: '#f38518' } }
};

let ids = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`;
const fileKeys = {};
const keyOf = (displayPath) => (fileKeys[displayPath] ??= uuid());
const row = (displayPath, toolId, at, origin, standing, extra = {}) => ({
  id: uuid(), revision: 'a'.repeat(64), fileKey: keyOf(displayPath), toolId, origin, createdAt: at, model: 'anthropic/claude-sonnet-5',
  standing, costUsd: 0.04, ...extra
});
const file = (displayPath, rows, extra = {}) => ({ fileKey: keyOf(displayPath), displayPath, rows, ...extra });
const TEA = 'chapters/book-1/07-a-mad-tea-party.md';
const PEPPER = 'chapters/book-1/06-pig-and-pepper.md';
const CATERPILLAR = 'chapters/book-1/05-advice-from-a-caterpillar.md';
const RACE = 'chapters/book-1/03-a-caucus-race.md';
const files = [
  file(TEA, [
    row(TEA, 'stock-and-signature', '2026-12-15T14:08:00.000Z', 'batch', 'current'),
    row(TEA, 'stock-and-signature', '2026-12-11T19:18:00.000Z', 'assistant', 'earlier', { selection: { startLine: 52, endLine: 66 }, costUsd: undefined }),
    row(TEA, 'stock-and-signature', '2026-12-02T08:51:00.000Z', 'workshop', 'earlier'),
    row(TEA, 'fresh', '2026-12-15T14:06:00.000Z', 'batch', 'current', { costUsd: 0.05 }),
    row(TEA, 'fresh', '2026-12-12T10:17:00.000Z', 'workshop', 'earlier'),
    row(TEA, 'dialogue', '2026-12-14T09:42:00.000Z', 'assistant', 'current', { selection: { startLine: 41, endLine: 58 }, costUsd: 0.02 })
  ]),
  file(PEPPER, [
    row(PEPPER, 'fresh', '2026-12-15T14:05:00.000Z', 'batch', 'current', { costUsd: 0.05 }),
    row(PEPPER, 'stock-and-signature', '2026-12-09T16:30:00.000Z', 'assistant', 'earlier')
  ]),
  file(CATERPILLAR, [row(CATERPILLAR, 'scansion', '2026-12-08T11:02:00.000Z', 'workshop', 'earlier', { selection: { startLine: 12, endLine: 31 }, costUsd: 0.03 })]),
  file(RACE, [row(RACE, 'fresh', '2026-11-20T08:12:00.000Z', 'assistant', 'unavailable')], { unavailable: 'missing' })
];
const coverage = (extra = {}) => ({ filesRead: 4, filesListed: 4, listingCut: false, unreadable: 0, recoveryNeeded: 0, done: true, ...extra });
const pageOf = (pageFiles, extra = {}) => ({ kind: 'page', walkKey: WALK, files: pageFiles, durability: 'project', coverage: coverage(), ...extra });
const REPORT = '## Fresh\n\nAlice counts four spoons for three guests. The fourth spoon reads like a clue, and I kept waiting for its owner.\n\n### What caught me\n\nThe Hatter folds his napkin into a watch. It is the one gesture at the table nobody remarks on, which is why it stays.\n\n### Where I drifted\n\nThe third round of the riddle. By then I knew no answer was coming, and the Dormouse had not yet spoken.';

const snapshot = {
  type: 'workshop_session_state', source: 'extension.workshop', timestamp: 1,
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 1, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns: [],
      turnRewindability: {}, totalTurns: 0, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'wren', hasConversation: false }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
  }
};

const pageHtml = (theme) => {
  const t = VSCODE[theme];
  const vars = Object.entries(t.vars).map(([k, v]) => `--vscode-${k}: ${v};`).join(' ');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { ${vars} --vscode-font-family: sans-serif; --vscode-font-size: 13px;
background-color: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style>
</head><body class="${t.body}">
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  Date.now = () => ${NOW};
  window.__pmScenario = { page: null, open: null, search: null };
  const host = (payload) => setTimeout(() => window.postMessage({ type: 'workshop_report_browser_reply', source: 'extension.workshop', timestamp: 1, payload }, '*'), 0);
  window.__pmVsCodeApi = {
    postMessage: (m) => {
      const s = window.__pmScenario;
      if (m.type !== 'workshop_report_browser_request') { return; }
      const { action, requestId } = m.payload;
      if (action === 'page' && s.page) { host({ ...s.page, requestId }); }
      if (action === 'open' && s.open) { host({ ...s.open, requestId }); }
      if (action === 'search' && s.search) { host({ ...s.search, requestId }); }
    },
    getState: () => undefined,
    setState: () => {}
  };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
};

const earlierOfFresh = files[0].rows[4];
const STATES = [
  { name: 'by-file', page: pageOf(files, { coverage: coverage({ unreadable: 2 }) }), act: async (tab) => {
    await tab.getByRole('button', { name: '2 earlier versions' }).click();
  } },
  { name: 'by-date-delete-confirm', page: pageOf(files), act: async (tab) => {
    await tab.getByRole('radio', { name: /^All versions/ }).click();
    await tab.locator('.pm-ws-sessions-group-control button', { hasText: 'Date' }).click();
    await tab.locator('.pm-ws-session-browser-row').nth(1).hover();
    await tab.getByRole('button', { name: /^Delete Fresh/ }).first().click();
  } },
  { name: 'by-tool-current', page: pageOf(files), act: async (tab) => {
    await tab.getByRole('radio', { name: /^Current/ }).click();
    await tab.locator('.pm-ws-sessions-group-control button', { hasText: 'Tool' }).click();
  } },
  { name: 'search-text-and-coverage', page: pageOf(files.slice(0, 2), { coverage: coverage({ filesRead: 40, filesListed: 112, done: false }) }),
    search: { kind: 'search', walkKey: WALK, files: [],
      matches: [{ id: files[1].rows[0].id, snippets: [{ before: '…the Duchess sneezes, and the cook throws the ', hit: 'pepper', after: ' at the baby before anyone speaks…' }] }],
      coverage: { filesSearched: 64, filesListed: 112, reportsSearched: 500, changed: 0, stopped: 'reports' }, continueFrom: '22222222-2222-4222-8222-222222222222' },
    act: async (tab) => {
      await tab.getByRole('searchbox', { name: 'Search saved reports' }).fill('pepper');
      await tab.waitForTimeout(700);
    } },
  { name: 'moved-file', page: pageOf([files[3]], { coverage: coverage({ filesRead: 12, filesListed: 12, unreadable: 2 }) }) },
  { name: 'session-only', page: pageOf([files[0]], { durability: 'session', sessionReason: 'folders', coverage: coverage({ filesRead: 1, filesListed: 1 }) }) },
  { name: 'empty', page: pageOf([], { coverage: coverage({ filesRead: 0, filesListed: 0 }) }) },
  { name: 'open-report', page: pageOf(files), open: { kind: 'open', walkKey: WALK, row: earlierOfFresh, markdown: REPORT, currentId: files[0].rows[3].id },
    dialog: 'Fresh', act: async (tab) => {
      await tab.getByRole('button', { name: '1 earlier version' }).click();
      await tab.getByRole('button', { name: /^Open Fresh on chapters\/book-1\/07-a-mad-tea-party\.md, 12 Dec 2026/ }).click();
    } }
];
const THEMES = ['dark', 'light', 'hc'];
const WIDTHS = [760, 1240];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const facts = {};
  for (const theme of THEMES) {
    const pagePath = path.resolve(outDir, `workshop-${theme}.html`);
    fs.writeFileSync(pagePath, pageHtml(theme));
    for (const width of WIDTHS) {
      for (const state of STATES) {
        const key = `${theme}-${width}-${state.name}`;
        const tab = await browser.newPage({ viewport: { width, height: 1100 }, deviceScaleFactor: 2, locale: 'en-GB', timezoneId: 'UTC' });
        try {
          await tab.goto(`file://${pagePath}`);
          await tab.evaluate((scenario) => { Object.assign(window.__pmScenario, scenario); },
            { page: state.page, open: state.open ?? null, search: state.search ?? null });
          await tab.evaluate((m) => window.postMessage(m, '*'), snapshot);
          await tab.waitForTimeout(300);
          await tab.getByRole('button', { name: 'Sessions' }).click();
          await tab.getByText('Saved reports…').click();
          await tab.waitForTimeout(400);
          if (state.act) { await state.act(tab); }
          await tab.waitForTimeout(500);
          const dialogName = state.dialog ?? 'Saved reports';
          const dialog = tab.getByRole('dialog', { name: dialogName });
          if (!(await dialog.isVisible())) { errors.push(`${key}: no ${dialogName} dialog`); }
          const shown = await tab.evaluate(() => ({
            rows: [...document.querySelectorAll('.pm-ws-reports-modal .pm-ws-session-browser-row strong')].map((node) => node.textContent),
            badges: [...document.querySelectorAll('.pm-ws-report-badge')].map((node) => node.textContent),
            heads: [...document.querySelectorAll('.pm-ws-report-file-title')].map((node) => node.textContent),
            status: [...document.querySelectorAll('.pm-ws-reports-modal [role="status"]')].map((node) => node.textContent.trim()).filter(Boolean),
            snippets: [...document.querySelectorAll('.pm-ws-report-snippet')].map((node) => node.textContent),
            tabs: [...document.querySelectorAll('[role="dialog"] [role="tab"]')].map((node) => `${node.textContent}${node.getAttribute('aria-selected') === 'true' ? ' *' : ''}`),
            renameButtons: document.querySelectorAll('.pm-ws-reports-modal [aria-label^="Rename"]').length,
            offOpenFile: [...document.querySelectorAll('[aria-disabled="true"]')].map((node) => node.getAttribute('aria-label') ?? node.textContent),
            overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            focused: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim().slice(0, 40)
          }));
          facts[key] = shown;
          if (shown.overflowX) { errors.push(`${key}: page scrolls sideways`); }
          if (shown.renameButtons) { errors.push(`${key}: a row offers Rename`); }
          if (!shown.tabs.includes('Reports *') && state.name !== 'open-report') { errors.push(`${key}: the Reports tab is not selected`); }
          if (state.name === 'by-file' && !shown.rows.includes('Stock & Signature, 11 Dec 2026 at 19:18')) { errors.push(`${key}: earlier versions not open`); }
          if (state.name === 'by-date-delete-confirm' && !String(shown.focused).startsWith('Keep')) { errors.push(`${key}: focus not on Keep`); }
          if (state.name === 'search-text-and-coverage' && !shown.snippets.some((text) => text.includes('pepper'))) { errors.push(`${key}: no snippet`); }
          if (state.name === 'moved-file' && !shown.offOpenFile.some((label) => String(label).includes('03-a-caucus-race.md'))) { errors.push(`${key}: Open file not off`); }
          if (state.name === 'session-only' && !shown.status.some((text) => text.startsWith('Session only.'))) { errors.push(`${key}: no session-only line`); }
          const selector = state.name === 'open-report' ? '.pm-ws-report-sheet' : '.pm-ws-reports-modal';
          const box = await tab.locator(selector).boundingBox();
          await tab.screenshot({ path: path.join(outDir, `${key}.png`), ...(box ? { clip: box } : {}) });
        } catch (error) {
          errors.push(`${key}: ${error.message.split('\n')[0]}`);
        }
        await tab.close();
      }
    }
    fs.unlinkSync(pagePath);
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'errors.txt'), errors.join('\n'));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log(`ok: ${Object.keys(facts).length} states`);
})();
