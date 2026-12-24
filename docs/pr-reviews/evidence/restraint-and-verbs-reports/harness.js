/*
 * Restraint & Resonance and Verbs & Vitality (lane F of 2.21) visual harness.
 * writing-tool-registry/harness.js, aimed at the two new cards: it renders the
 * built webview bundle in Chromium under VS Code's own themes, opens each
 * picker, scrolls the two cards into view and takes one shot:
 *
 *   Workshop (760 px): Tools in the composer -> the Writing tools sheet
 *   Sidebar (300 px): Assistant -> All tools -> the Writing Tools modal
 *
 *   node harness.js <webview.js> <outDir>
 *
 * facts.json records every card's name and description in order, and whether
 * both new cards are wholly in the shot. The excerpt is made up; nothing is
 * sent to a provider.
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
const EXCERPT = 'Alice sat on the bank beside her sister, with nothing to do, and once or twice she peeped into the book.';
const workshopSnapshot = msg('workshop_session_state', {
  session: {
    scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
    contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
    standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns: [],
    turnRewindability: {}, totalTurns: 0, truncatedTurns: 0, roomHasMemory: true,
    participants: { host: { personaId: 'jill', hasConversation: false }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
    conversationBehavior: { mode: 'workshop' }
  },
  writerProfile: {},
  webResearch: { enabled: false },
  persistence: { available: true, degradedConversationKeys: [] }
});
const chrome = [msg('api_key_status', { hasSavedKey: true })];

/** The picker's scrolling list, and the cards' name and description text. */
const PICKERS = {
  workshop: { open: '.pm-ws-comp-pill:has-text("Tools")', dialog: '.pm-ws-browser-modal', card: '.pm-ws-sb-card', name: '.pm-ws-sb-nm', desc: '.pm-ws-sb-bl' },
  sidebar: { open: '.all-tools-button', dialog: '.tm', card: '.tm-card', name: '.tm-n', desc: '.tm-d' }
};

const NEW_TOOLS = ['Restraint & Resonance', 'Verbs & Vitality'];

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const errors = [];
  for (const theme of Object.keys(VSCODE)) {
    for (const [surface, widths] of [['workshop', [760]], ['sidebar', [300]]]) {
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
        if (surface === 'workshop') {
          await send(workshopSnapshot);
        } else {
          await tab.waitForSelector('textarea');
          await tab.locator('textarea').first().fill(EXCERPT);
        }
        const picker = PICKERS[surface];
        await tab.locator(picker.open).first().click();
        await tab.waitForSelector(picker.dialog);
        await tab.mouse.move(1, 1); // no card shows its hover state
        await tab.waitForTimeout(300);
        const shot = `${surface}-${theme}-${width}`;
        // The two cards sit side by side or one above the other: put them in the middle of the list.
        const inView = await tab.evaluate(({ p, names }) => {
          const cards = [...document.querySelectorAll(p.card)].filter((card) => names.includes(card.querySelector(p.name)?.textContent.trim()));
          let list = cards[0].parentElement;
          while (list && !(list.scrollHeight > list.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(list).overflowY))) list = list.parentElement;
          const s = list || document.scrollingElement;
          const box = () => ({ top: Math.min(...cards.map((c) => c.getBoundingClientRect().top)), bottom: Math.max(...cards.map((c) => c.getBoundingClientRect().bottom)) });
          const view = s.getBoundingClientRect();
          const before = box();
          s.scrollTop += (before.top + before.bottom) / 2 - (view.top + view.bottom) / 2;
          const after = box();
          return cards.length === 2 && after.top >= view.top && after.bottom <= view.bottom;
        }, { p: picker, names: NEW_TOOLS });
        await tab.waitForTimeout(150);
        await tab.screenshot({ path: path.join(outDir, `${shot}.png`) });
        facts[shot] = await tab.evaluate((p) => {
          const dialog = document.querySelector(p.dialog);
          const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
          return {
            cards: [...dialog.querySelectorAll(p.card)].map((card) => ({ name: text(card.querySelector(p.name)), description: text(card.querySelector(p.desc)) })),
            horizontalScroll: document.documentElement.scrollWidth > window.innerWidth
          };
        }, picker);
        facts[shot].bothNewCardsInView = inView;
        await tab.close();
      }
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'facts.json'), JSON.stringify(facts, null, 2));
  for (const name of fs.readdirSync(outDir)) if (name.startsWith('page-')) fs.unlinkSync(path.join(outDir, name));
  console.log(JSON.stringify(Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, [v.cards.length, v.bothNewCardsInView, v.horizontalScroll]])), null, 2));
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
