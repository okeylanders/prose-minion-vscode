/*
 * #80 full-tab theme harness: renders a built webview bundle in Chromium as
 * the Workshop and the Lightbox (stamped as webviewHtml.ts stamps #root),
 * under a VS Code theme (its body class and --vscode-* variables), with the
 * palette setting pushed as SETTINGS_DATA, and captures each state.
 *
 *   node harness.js <webview-bundle.js> <outDir> [prefix] [themes] [widths]
 *
 * themes: comma list of warm-dark, dark, light, hc-dark, hc-light
 *   (warm-dark = the setting pinned to warm-dark on Dark Modern; the others
 *   follow the named VS Code theme). Default: all five.
 * widths: comma list, default 1240,760.
 * Writes <prefix>-<surface>-<theme>-<width>.png and <prefix>-facts.json: per
 * capture the stamp on #root, the resolved frame tokens, whether the page
 * scrolls sideways, and any page error. Text is Alice-style and made up.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir, prefix = 'shot', themeArg, widthArg] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

// VS Code's own default themes (Dark Modern, Light Modern, High Contrast, High Contrast Light).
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
  'hc-dark': { body: 'vscode-high-contrast', vars: {
    'editor-background': '#000000', foreground: '#ffffff', descriptionForeground: '#ffffff',
    disabledForeground: '#a5a5a5', 'button-background': '#000000', 'button-foreground': '#ffffff',
    'button-secondaryBackground': '#000000', 'button-secondaryForeground': '#ffffff',
    contrastBorder: '#6fc3df', contrastActiveBorder: '#f38518', focusBorder: '#f38518' } },
  'hc-light': { body: 'vscode-high-contrast-light', vars: {
    'editor-background': '#ffffff', foreground: '#292929', descriptionForeground: '#292929',
    disabledForeground: '#7f7f7f', 'button-background': '#0f4a85', 'button-foreground': '#ffffff',
    'button-secondaryBackground': '#ffffff', 'button-secondaryForeground': '#292929',
    contrastBorder: '#0f4a85', contrastActiveBorder: '#006bbd', focusBorder: '#006bbd' } }
};
const THEMES = {
  'warm-dark': { vscode: 'dark', setting: 'warm-dark' },
  dark: { vscode: 'dark', setting: 'follow-vscode' },
  light: { vscode: 'light', setting: 'follow-vscode' },
  'hc-dark': { vscode: 'hc-dark', setting: 'follow-vscode' },
  'hc-light': { vscode: 'hc-light', setting: 'follow-vscode' }
};
const themes = themeArg ? themeArg.split(',') : Object.keys(THEMES);
const widths = (widthArg ? widthArg.split(',') : ['1240', '760']).map(Number);

const page = (surface, theme) => {
  const t = VSCODE[THEMES[theme].vscode];
  const vars = Object.entries(t.vars).map(([k, v]) => `--vscode-${k}: ${v};`).join(' ');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { ${vars} --vscode-font-family: sans-serif; --vscode-font-size: 13px;
background-color: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style>
</head><body class="${t.body}">
<div id="root" data-pm-surface="${surface}" data-pm-frame="fulltab"></div>
<script>
  window.__pmVsCodeApi = { postMessage: (m) => { (window.__pmPosted = window.__pmPosted || []).push(m); if (window.__pmAnswer) window.__pmAnswer(m); }, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;
};

const msg = (type, payload, source = 'extension.test') => ({ type, source, timestamp: 1, payload });
const chrome = [
  msg('api_key_status', { hasSavedKey: true }),
  msg('account_balance_data', { status: 'ok', balance: { totalCredits: 20, totalUsage: 7.42, remaining: 12.58 }, fetchedAt: 1 })
];

const writer = (id, t, content) => ({ id, role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content, timestamp: t, excerptVersion: 1 });
const jill = (id, t, content) => ({ id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content, timestamp: t, excerptVersion: 1 });
const TURNS = [
  writer('turn-1', 1, 'Does the Rabbit scene drag? I keep wanting to cut the second paragraph.'),
  jill('turn-2', 2, 'It doesn\'t drag so much as **pause**. The second paragraph is where Alice notices the watch, and that beat earns the chase.\n\n- Keep the watch.\n- Trim the hedge description by a line.\n\n> "Oh dear! Oh dear! I shall be late!"\n\nThe line still lands because the paragraph before it is quiet. `pause` is doing work here.'),
  writer('turn-3', 3, 'And the tunnel? It feels long.'),
  jill('turn-4', 4, 'The tunnel is long on purpose: she has time to wonder about latitude. I\'d keep it, and tighten only the jars on the shelves.')
];
const workshopSnapshot = msg('workshop_session_state', {
  session: {
    scope: 'excerpt', participantSubjectReady: true, excerptVersion: 1, replacementCount: 0, roomRevision: 1,
    excerpt: { text: 'Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do.', version: 1, source: { kind: 'file', displayPath: 'Drafts/alice-1.md' } },
    contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
    standingDirectives: [], todos: [
      { id: 'todo-1', text: 'Trim the hedge description by a line', status: 'open', priority: 'medium', createdAt: 2, stale: false,
        source: { kind: 'host_turn', personaId: 'jill', turnId: 'turn-2', participantLabel: 'Jill', findingKey: 'f1', findingText: 'Trim the hedge description by a line.', excerptVersion: 1 } }
    ], bookmarks: [], reactions: [], turns: TURNS,
    turnRewindability: {}, totalTurns: TURNS.length, truncatedTurns: 0, roomHasMemory: true,
    participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
    conversationBehavior: { mode: 'workshop' }
  },
  writerProfile: {}, webResearch: { enabled: false }, optionalInstructions: { drawings: true },
  persistence: { available: true, degradedConversationKeys: [] }
}, 'extension.workshop');

const LIGHTBOX = JSON.parse(fs.readFileSync(path.join(__dirname, '../lightbox-slice-5a2-visual/states/boards.json'), 'utf8')).library;

const TOKENS = ['--pm-bg', '--pm-surface', '--pm-surface-2', '--pm-inset', '--pm-border', '--pm-text', '--pm-text-2', '--pm-muted', '--pm-dim', '--pm-accent', '--pm-primary', '--pm-primary-text', '--pm-green', '--pm-red', '--pm-amber', '--pm-blue'];

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  for (const surface of ['workshop', 'lightbox']) {
    for (const theme of themes) {
      const file = path.resolve(outDir, `.${prefix}-${surface}-${theme}.html`);
      fs.writeFileSync(file, page(surface, theme));
      for (const width of widths) {
        const tab = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
        const errors = [];
        tab.on('pageerror', (e) => errors.push(String(e)));
        tab.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
        await tab.exposeFunction('__pmLightboxScenario', () => LIGHTBOX);
        await tab.addInitScript(() => {
          window.__pmAnswer = async (m) => {
            if (!document.getElementById('root') || document.getElementById('root').dataset.pmSurface !== 'lightbox') return;
            const s = await window.__pmLightboxScenario();
            const reply = (type, payload) => setTimeout(() => window.postMessage({ type, source: 'extension.lightbox', timestamp: 1, payload }, '*'), 0);
            if (m.type === 'lightbox_request_boards') reply('lightbox_boards', Object.assign({}, s.mount, { requestId: m.payload.requestId }));
            if (m.type === 'lightbox_set_lenses' && s.estimate) reply('lightbox_run_estimate', Object.assign({}, s.estimate, { requestId: m.payload.requestId }));
          };
        });
        await tab.goto(`file://${file}`);
        await tab.waitForTimeout(300);
        const send = (m) => tab.evaluate((x) => window.postMessage(x, '*'), m);
        for (const m of chrome) await send(m);
        await send(msg('settings_data', { settings: { 'ui.theme': THEMES[theme].setting } }, 'extension.configuration'));
        if (surface === 'workshop') await send(workshopSnapshot);
        else for (const m of LIGHTBOX.messages) await send(m);
        await tab.waitForTimeout(700);
        const shot = `${prefix}-${surface}-${theme}-${width}.png`;
        await tab.screenshot({ path: path.join(outDir, shot) });
        facts[shot] = await tab.evaluate((names) => {
          const root = document.getElementById('root');
          const cs = getComputedStyle(root);
          return {
            stamp: root.getAttribute('data-pm-theme'),
            tokens: Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()])),
            horizontalScroll: document.documentElement.scrollWidth > window.innerWidth
          };
        }, TOKENS);
        if (theme.startsWith('hc-') && width === widths[0]) {
          // Keyboard focus on the header's palette toggle: the theme's focus border.
          await tab.keyboard.press('Tab');
          await tab.focus('.pm-ws-header-actions [role="switch"]');
          await tab.waitForTimeout(150);
          const header = await tab.$('.pm-ws-header');
          await header.screenshot({ path: path.join(outDir, shot.replace(/\.png$/, '-focus.png')) });
          facts[shot].focusOutline = await tab.evaluate(() => {
            const el = document.activeElement;
            const cs = getComputedStyle(el);
            return { focusVisible: el.matches(':focus-visible'), outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}` };
          });
        }
        facts[shot].errors = errors;
        if (process.env.PM_DUMP_STYLES) {
          const dump = await tab.evaluate((props) => {
            const root = document.getElementById('root');
            const rootStyle = getComputedStyle(root);
            const tokens = {};
            for (let i = 0; i < rootStyle.length; i++) {
              const name = rootStyle[i];
              if (name.startsWith('--pm-')) tokens[name] = rootStyle.getPropertyValue(name).trim();
            }
            const pathOf = (el) => {
              const parts = [];
              for (let e = el; e && e !== root; e = e.parentElement) {
                const index = e.parentElement ? Array.prototype.indexOf.call(e.parentElement.children, e) : 0;
                parts.unshift(`${e.tagName.toLowerCase()}${e.classList.length ? '.' + [...e.classList].join('.') : ''}:${index}`);
              }
              return parts.join('>');
            };
            const elements = [root, ...root.querySelectorAll('*')].map((el) => {
              const cs = getComputedStyle(el);
              return { path: pathOf(el) || '#root', style: Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])) };
            });
            return { tokens, elements };
          }, ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
            'border-bottom-color', 'border-left-color', 'outline-color', 'box-shadow', 'text-shadow', 'fill', 'stroke', 'caret-color', 'text-decoration-color']);
          fs.writeFileSync(path.join(outDir, shot.replace(/\.png$/, '-styles.json')), JSON.stringify(dump));
        }
        await tab.close();
      }
    }
  }
  fs.writeFileSync(path.join(outDir, `${prefix}-facts.json`), JSON.stringify(facts, null, 2) + '\n');
  for (const f of fs.readdirSync(outDir)) if (f.startsWith('.') && f.endsWith('.html')) fs.unlinkSync(path.join(outDir, f));
  await browser.close();
})();
