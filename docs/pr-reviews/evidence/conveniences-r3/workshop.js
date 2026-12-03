/* Mount the production bundle as a Workshop webview, with an in-memory VS Code transport.
 * Set NODE_PATH for a non-project Playwright install and CHROMIUM_PATH for a system Chromium. */
const path = require('node:path');
const { chromium } = require('playwright');

const bundle = path.resolve(process.argv[2] || 'apps/vscode-extension/dist/webview.js');

function launch() {
  return chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
}

async function openWebview(browser, { width, theme, height = 920, platform, deviceScaleFactor = 1 }, surface) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: theme, deviceScaleFactor });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const light = theme === 'light';
  const background = light ? '#ffffff' : '#1e1e1e';
  const rootAttrs = surface === 'workshop' ? 'data-pm-surface="workshop" data-pm-frame="fulltab"' : '';
  await page.setContent(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>html, body, #root { height: 100%; margin: 0 }
    body { background: ${background}; --vscode-editor-background: ${background}; --vscode-font-family: sans-serif;
           --vscode-descriptionForeground: ${light ? '#616161' : '#9d9d9d'};
           --vscode-foreground: ${light ? '#333' : '#ccc'} }</style></head>
    <body class="vscode-${theme}" data-vscode-theme-kind="vscode-${theme}">
    <div id="root" ${rootAttrs}></div></body></html>`);
  await page.evaluate(platform => {
    if (platform) Object.defineProperty(navigator, 'platform', { value: platform });
    let state;
    window.posted = [];
    window.acquireVsCodeApi = () => ({
      getState: () => state, setState: next => { state = next; },
      postMessage: message => { window.posted.push(message); }
    });
    window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
  }, platform);
  await page.addScriptTag({ path: bundle });
  if (surface === 'workshop') {
    await page.waitForFunction(() => window.posted.some(m => m.type === 'workshop_request_session'));
  } else {
    await page.waitForSelector('.app-container');
  }
  return { page, errors };
}

const openWorkshop = (browser, options) => openWebview(browser, options, 'workshop');
const openSidebar = (browser, options) => openWebview(browser, options, 'sidebar');

async function post(page, type, payload) {
  await page.evaluate(message => window.postMessage(message, '*'),
    { type, payload, source: 'extension.workshop', timestamp: Date.now() });
}

function room(overrides = {}) {
  return {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns: [],
      turnRewindability: {}, totalTurns: 0, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { interactionMode: 'balanced', expressionLevel: 'full', relationalDepth: 'attuned',
        carryCuesThroughSession: true, proactiveAssistance: true }, ...overrides
    },
    writerProfile: {}, webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  };
}

module.exports = { launch, openWorkshop, openSidebar, post, room };
