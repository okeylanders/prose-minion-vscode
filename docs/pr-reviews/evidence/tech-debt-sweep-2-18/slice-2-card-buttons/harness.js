/*
 * Visual harness for the 2.18 tech-debt sweep, slice 2: the Workshop's
 * paid-search card and context-paths card, whose buttons read the
 * --pm-primary tokens. Renders a built webview bundle in Chromium at
 * deviceScaleFactor 2, at 760 px and 1240 px, under a VS Code dark and a
 * VS Code light body. The full tab is pinned warm dark, so the frame looks
 * the same under both; the light body proves nothing leaks from the theme.
 *
 *   node harness.js <webview.js> <outDir> <prefix>
 *
 * Made-up, Alice-style text only.
 *
 *   <prefix>cards-<theme>-<width>.png             both cards in one thread, Send hovered
 *   <prefix>locations-focus-<theme>-760.png       the context-paths card, Decline keyboard-focused
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir, prefix = ''] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const THEMES = {
  dark: { body: 'vscode-dark', style: 'background: #1e1e1e; --vscode-foreground: #cccccc;' },
  light: { body: 'vscode-light', style: 'background: #ffffff; --vscode-foreground: #3b3b3b; --vscode-button-background: #005fb8; --vscode-button-foreground: #ffffff;' }
};

const html = (theme) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { --vscode-font-family: sans-serif; ${THEMES[theme].style} } #root { height: 100%; }</style>
</head><body class="${THEMES[theme].body}">
<div id="root" data-pm-surface="workshop" data-pm-frame="fulltab"></div>
<script>
  window.__pmPosted = [];
  window.__pmVsCodeApi = { postMessage: (message) => { window.__pmPosted.push(message); }, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;

const post = (page, message) => page.evaluate((sent) => window.postMessage(sent, '*'), { source: 'extension.harness', timestamp: 1, ...message });

const counts = { instances: 7, files: 3, searched: 5, filesPlanned: 5, labels: 2, dropped: 0, calls: { planned: 5, answered: 5, failed: 0, cut: 0, unsent: 0, cancelled: 0, tooLarge: 0, dispatched: 5 }, requests: 6 };
const group = (name, proposed) => ({
  group: name,
  level: 'default',
  current: { patterns: [], count: 0, examples: [] },
  ...(proposed ? { proposed: { kept: [{ pattern: `${name}/**/*.md`, count: 12 }], dropped: [], count: 12, examples: [`${name}/down-the-rabbit-hole.md`], shared: { count: 0, examples: [] } } } : {}),
  offer: { offered: true }
});
const turns = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'How often does the White Rabbit check his watch?', timestamp: 1, excerptVersion: 0 },
  {
    id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill',
    content: 'I looked through the chapters for that.', timestamp: 2, excerptVersion: 0,
    passageSearchRequest: { question: 'Find every time the White Rabbit checks his watch.', scopes: [{ kind: 'group', group: 'chapters' }], view: { status: 'ready', counts, partial: false } }
  },
  { id: 'turn-3', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'Can you set up my chapter folders too?', timestamp: 3, excerptVersion: 0 },
  {
    id: 'turn-4', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill',
    content: 'Here is what I would use for your chapters.', timestamp: 4, excerptVersion: 0,
    locationsProposal: { view: { groups: [group('chapters', true)] }, baselines: { chapters: '' }, kept: { chapters: ['chapters/**/*.md'] }, state: 'pending' }
  }
];
const session = {
  type: 'workshop_session_state',
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments: [], widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
};

async function capture(browser, theme, width, errors) {
  const pagePath = path.resolve(outDir, `${prefix}workshop-${theme}.html`);
  fs.writeFileSync(pagePath, html(theme));
  const page = await browser.newPage({ viewport: { width, height: 2400 }, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  await post(page, session);
  await page.waitForSelector('.pm-ws-locations-card');
  await page.waitForTimeout(300);
  const top = await page.locator('.pm-ws-paid-search-card').boundingBox();
  const bottom = await page.locator('.pm-ws-locations-card').boundingBox();
  // Hover Send so the hover token shows too.
  await page.getByRole('button', { name: 'Send to Jill' }).hover();
  await page.waitForTimeout(250);
  await page.screenshot({
    path: path.resolve(outDir, `${prefix}cards-${theme}-${width}.png`),
    clip: { x: 0, y: Math.max(0, top.y - 40), width, height: bottom.y + bottom.height + 40 - Math.max(0, top.y - 40) }
  });
  // Keyboard focus on Decline (Tab from Apply, so :focus-visible holds), with the pointer moved away.
  if (width === 760) {
    await page.mouse.move(0, 0);
    await page.getByRole('button', { name: 'Apply' }).focus();
    await page.keyboard.press('Tab');
    await page.waitForTimeout(150);
    const card = await page.locator('.pm-ws-locations-card').boundingBox();
    await page.screenshot({
      path: path.resolve(outDir, `${prefix}locations-focus-${theme}-${width}.png`),
      clip: { x: 0, y: Math.max(0, card.y - 20), width, height: card.height + 40 }
    });
  }
  await page.close();
  fs.unlinkSync(pagePath);
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const theme of Object.keys(THEMES)) {
    for (const width of [760, 1240]) {
      await capture(browser, theme, width, errors);
    }
  }
  await browser.close();
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(`captured ${prefix}* in ${outDir}`);
})();
