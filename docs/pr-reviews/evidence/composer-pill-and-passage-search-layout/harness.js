/*
 * Visual harness for the composer's Pasted text pill and Passage Search's
 * sidebar layout: renders a built webview bundle in Chromium and captures
 * both, at deviceScaleFactor 2.
 *
 *   node harness.js <webview.js> <outDir> <prefix>
 *
 * Run it once on a bundle built from `main` (prefix `before-`) and once on
 * this branch's (prefix `after-`). Made-up, Alice-style text only.
 *
 *   <prefix>passage-search.png          the sidebar's Passage Search panel, warm dark, 380 px
 *   <prefix>pill-composer.png           the Workshop composer with a file pill and a Pasted text pill, 900 px
 *   <prefix>pill-composer-narrow.png    the same composer held to 420 px
 *   <prefix>pill-states.png             a paste on its way in, then one the host refused
 *   <prefix>passage-search-starting.png a running search before its first count
 *   <prefix>passage-search-progress.png the same search at 1 of 5 calls
 * After only:
 *   after-pill-insert-focus.png         the icon button with keyboard focus
 *   after-workshop-card-progress.png    a persona's passage-search card at 1 of 5 calls
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir, prefix = ''] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const html = (rootAttrs) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { background: #1e1e1e; --vscode-font-family: sans-serif; } #root { height: 100%; }</style>
</head><body>
<div id="root" ${rootAttrs}></div>
<script>
  window.__pmPosted = [];
  window.__pmVsCodeApi = { postMessage: (message) => { window.__pmPosted.push(message); }, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script>
<script src="file://${path.resolve(bundle)}"></script>
</body></html>`;

const post = (page, message) => page.evaluate((sent) => window.postMessage(sent, '*'), { source: 'extension.harness', timestamp: 1, ...message });

const models = {
  type: 'model_data',
  payload: {
    options: [{ id: 'wonderland/reader-large', label: 'Reader Large' }, { id: 'wonderland/reader-small', label: 'Reader Small' }],
    categoryOptions: [{ id: 'wonderland/reader-small', label: 'Reader Small' }],
    selections: { assistant: 'wonderland/reader-large', category: 'wonderland/reader-small', passageSearch: 'wonderland/reader-small' },
    following: ['lightbox', 'craft', 'helper', 'passageSearch']
  }
};

const filePill = { id: 'ta-1', label: 'down-the-rabbit-hole.md', words: 2140, relativePath: 'chapters/down-the-rabbit-hole.md', configuredResource: { group: 'chapters', path: 'chapters/down-the-rabbit-hole.md' } };
const pastePill = { id: 'ta-2', label: 'Pasted text', words: 458, pastedText: { truncated: false } };
const session = (pendingMessageAttachments, turns = []) => ({
  type: 'workshop_session_state',
  payload: {
    session: {
      scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1,
      contextRevision: 0, contextAttachments: [], pendingMessageAttachments, widgetConfigs: [],
      standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns,
      turnRewindability: {}, totalTurns: turns.length, truncatedTurns: 0, roomHasMemory: true,
      participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
      conversationBehavior: { mode: 'workshop' }
    },
    writerProfile: {},
    webResearch: { enabled: false },
    persistence: { available: true, degradedConversationKeys: [] }
  }
});

/** The progress block with the panel's edge around it. */
async function clipAround(locator) {
  const box = await locator.boundingBox();
  return { x: 0, y: Math.max(0, box.y - 70), width: 380, height: box.height + 110 };
}

async function sidebar(browser, errors) {
  const pagePath = path.resolve(outDir, `${prefix}sidebar.html`);
  fs.writeFileSync(pagePath, html('style="padding:8px"'));
  const page = await browser.newPage({ viewport: { width: 380, height: 1220 }, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`file://${pagePath}`);
  await page.waitForSelector('[role="tab"]');
  await post(page, { type: 'settings_data', payload: { settings: { 'ui.sidebarTheme': 'warm-dark' } } });
  await post(page, models);
  await page.getByRole('tab', { name: 'Search', exact: true }).click();
  await page.getByRole('tab', { name: 'Passage Search' }).click();
  // After: choose Manuscripts and let the host's fill land, as the scope box does.
  const manuscripts = page.getByRole('tab', { name: 'Search manuscripts' });
  if (await manuscripts.count()) {
    await manuscripts.click();
    await post(page, { type: 'manuscript_globs', payload: { globs: 'manuscript/**/*.md' } });
  }
  await page.getByLabel('Question').fill('Find every time the White Rabbit checks his watch.');
  await page.getByLabel('Question').blur();
  await page.evaluate(() => document.querySelectorAll('*').forEach((element) => { element.scrollTop = 0; }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.resolve(outDir, `${prefix}passage-search.png`), fullPage: true });

  // A running search: the estimate answered, Run pressed, then a progress message.
  const sent = (type) => page.evaluate((wanted) => window.__pmPosted.filter((message) => message.type === wanted).slice(-1)[0]?.payload, type);
  await page.getByRole('button', { name: 'Estimate' }).click();
  const planRequest = await sent('passage_search_plan_request');
  await post(page, { type: 'passage_search_plan', payload: {
    requestId: planRequest.requestId, status: 'planned', planId: 'plan-1',
    estimate: { model: 'wonderland/reader-small', files: 5, calls: 5, inputTokens: 21000, outputTokens: 3000, usd: 0.04, organizeAllowance: true, leftOut: { unreadable: 0, unsplittable: 0, empty: 0 } }
  } });
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  const runRequest = await sent('passage_search_run');
  await page.waitForTimeout(250);
  const progress = page.locator('.pm-ps-progress');
  await page.screenshot({ path: path.resolve(outDir, `${prefix}passage-search-starting.png`), clip: await clipAround(progress) });
  await post(page, { type: 'passage_search_progress', payload: { requestId: runRequest.requestId, calls: { planned: 5, done: 1 }, found: 7 } });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.resolve(outDir, `${prefix}passage-search-progress.png`), clip: await clipAround(progress) });
  await page.close();
}

/** A persona's passage-search card while its search runs (after only: the card's bar). */
async function card(browser, errors) {
  const pagePath = path.resolve(outDir, `${prefix}workshop.html`);
  fs.writeFileSync(pagePath, html('data-pm-surface="workshop" data-pm-frame="fulltab"'));
  const page = await browser.newPage({ viewport: { width: 900, height: 1100 }, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  const turns = [
    { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'persona_message', content: 'How often does the White Rabbit check his watch?', timestamp: 1, excerptVersion: 0 },
    {
      id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill',
      content: 'I can look through the chapters for that.', timestamp: 2, excerptVersion: 0,
      passageSearchRequest: {
        question: 'Find every time the White Rabbit checks his watch.',
        scopes: [{ kind: 'group', group: 'chapters' }],
        view: { status: 'running', progress: { done: 1, planned: 5, found: 7 } }
      }
    }
  ];
  await post(page, session([], turns));
  const progress = page.locator('.pm-ps-progress');
  if (await progress.count()) {
    await page.waitForTimeout(500);
    await progress.scrollIntoViewIfNeeded();
    const box = await progress.boundingBox();
    await page.screenshot({
      path: path.resolve(outDir, `${prefix}workshop-card-progress.png`),
      clip: { x: 0, y: Math.max(0, box.y - 150), width: 900, height: box.height + 250 }
    });
  }
  await page.close();
}

async function composer(browser, errors) {
  const pagePath = path.resolve(outDir, `${prefix}workshop.html`);
  fs.writeFileSync(pagePath, html('data-pm-surface="workshop" data-pm-frame="fulltab"'));
  const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 2 });
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`file://${pagePath}`);
  await page.waitForTimeout(400);
  await post(page, session([filePill, pastePill]));
  await page.waitForSelector('.pm-ws-comp-attachments');
  const shot = (name) => page.locator('.pm-ws-composer-wrap').screenshot({ path: path.resolve(outDir, `${prefix}${name}.png`) });
  await page.waitForTimeout(300);
  await shot('pill-composer');

  if (prefix.startsWith('after')) {
    await page.getByRole('button', { name: 'Insert into message' }).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await shot('pill-insert-focus');
    await page.locator('textarea').first().focus();
  }

  await page.addStyleTag({ content: '[data-pm-surface="workshop"] .pm-ws-composer-wrap { max-width: 420px; }' });
  await page.waitForTimeout(200);
  await shot('pill-composer-narrow');
  await page.addStyleTag({ content: '[data-pm-surface="workshop"] .pm-ws-composer-wrap { max-width: none; }' });

  // A paste on its way in (no answer yet), then one the host refused.
  await post(page, session([pastePill]));
  await page.waitForTimeout(200);
  await page.locator('textarea').first().evaluate((textarea) => {
    const data = new DataTransfer();
    data.setData('text/plain', 'Alice was beginning to get very tired of sitting by her sister on the bank. '.repeat(8));
    textarea.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(200);
  await page.locator('textarea').first().evaluate((textarea) => {
    const data = new DataTransfer();
    data.setData('text/plain', 'The Rabbit took a watch out of its waistcoat-pocket, and looked at it. '.repeat(9));
    textarea.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(200);
  const first = await page.evaluate(() => window.__pmPosted.filter((message) => message.type === 'workshop_stage_message_text')[0]?.payload);
  if (first) {
    await post(page, { type: 'workshop_message_text_result', payload: { ...first, text: undefined, ok: false, reason: 'This message already holds as many attachments as it can.' } });
  }
  await page.waitForTimeout(300);
  await shot('pill-states');
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  await sidebar(browser, errors);
  await composer(browser, errors);
  await card(browser, errors);
  await browser.close();
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(`captured ${prefix}* in ${outDir}`);
})();
