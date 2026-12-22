/*
 * Lane H evidence: a price that asks for a go-ahead says thinking can cost more.
 *
 *   node harness.js <webview.js> <outDir>
 *
 * Renders the built bundle as the Workshop's paid cards and the Lightbox's run
 * line (760 and 1240 px) and the sidebar's Passage Search estimate (300 and
 * 440 px), under Dark Modern, Light Modern and High Contrast. Writes
 * <surface>-<theme>-<width>.png and facts.json. Alice-style text, made up.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const BOARD = JSON.parse(fs.readFileSync(path.join(__dirname, '../lightbox-slice-5a2-visual/states/boards.json'), 'utf8')).library;
const colors = (bg, fg, muted, button, border) => ({
  'editor-background': bg, foreground: fg, descriptionForeground: muted, 'button-background': button, 'button-foreground': '#ffffff',
  'input-background': bg, 'input-foreground': fg, focusBorder: border
});
const THEMES = {
  dark: ['vscode-dark', colors('#1f1f1f', '#cccccc', '#9d9d9d', '#0078d4', '#0078d4')],
  light: ['vscode-light', colors('#ffffff', '#3b3b3b', '#3b3b3b', '#005fb8', '#005fb8')],
  hc: ['vscode-high-contrast', { ...colors('#000000', '#ffffff', '#ffffff', '#000000', '#f38518'), contrastBorder: '#6fc3df', contrastActiveBorder: '#f38518' }]
};
const html = (theme, attrs) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>html, body { height: 100%; margin: 0; } body { ${Object.entries(THEMES[theme][1]).map(([key, value]) => `--vscode-${key}: ${value};`).join(' ')}
--vscode-font-family: sans-serif; --vscode-font-size: 13px; background: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style>
</head><body class="${THEMES[theme][0]}"><div id="root" ${attrs}></div><script>
  window.__posted = [];
  window.__pmVsCodeApi = { postMessage: (m) => { window.__posted.push(m); if (window.__answer) window.__answer(m); }, getState: () => undefined, setState: () => {} };
  window.acquireVsCodeApi = () => window.__pmVsCodeApi;
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script><script src="file://${path.resolve(bundle)}"></script></body></html>`;
const send = (page, message) => page.evaluate((m) => window.postMessage(m, '*'), message);
const post = (page, type, payload) => send(page, { type, source: 'extension.harness', timestamp: 1, payload });

const MODEL = 'wonderland/reader-large';
const jill = (id, content, extra) => ({ id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content, timestamp: 2, excerptVersion: 0, ...extra });
const chapters = [{ kind: 'group', group: 'chapters' }];
const TURNS = [
  jill('turn-1', 'I can run Fresh on both chapters.', { reportBatch: { toolIds: ['fresh'], scopes: chapters } }),
  jill('turn-2', 'A quick proofread would catch those.', { draftEditRun: { pass: 'proofread', file: { group: 'chapters', path: 'chapters/looking-glass.md' }, label: 'looking-glass.md', fileKey: 'k' } })
];
const SESSION = {
  session: {
    scope: 'open', participantSubjectReady: true, excerptVersion: 0, replacementCount: 0, roomRevision: 1, contextRevision: 0, contextAttachments: [],
    pendingMessageAttachments: [], widgetConfigs: [], standingDirectives: [], todos: [], bookmarks: [], reactions: [], turns: TURNS,
    turnRewindability: {}, totalTurns: TURNS.length, truncatedTurns: 0, roomHasMemory: true,
    participants: { host: { personaId: 'jill', hasConversation: true }, toolSidecars: [], personaGuests: [], chatTarget: { kind: 'host' } },
    conversationBehavior: { mode: 'workshop' }
  },
  writerProfile: {}, webResearch: { enabled: false }, persistence: { available: true, degradedConversationKeys: [] }
};
const estimate = { calls: 2, model: MODEL, planKey: 'p' };
const ANSWERS = {
  workshop_report_batch_estimate: ['workshop_report_batch_result', { ...estimate, usd: 0.38, storage: 'project', files: ['a-long-fall.md', 'the-hatter.md'].map((name) => ({ label: `chapters/${name}`, tooLarge: [], unavailable: [] })) }],
  workshop_draft_edit_estimate: ['workshop_draft_edit_result', { ...estimate, usd: 0.03, words: 2140, reads: 'document', excluded: 0 }]
};

const DRIVERS = {
  async workshop(page) {
    await page.evaluate((answers) => {
      window.__answer = (m) => {
        const answer = answers[m.type];
        if (answer) { setTimeout(() => window.postMessage({ type: answer[0], source: 'extension.harness', timestamp: 1, payload: { ...m.payload, action: 'estimate', outcome: 'priced', message: '', estimate: answer[1] } }, '*'), 0); }
      };
    }, ANSWERS);
    await post(page, 'workshop_session_state', SESSION);
    await page.waitForTimeout(500);
    return page.locator('.pm-ws-report-batch').locator('xpath=ancestor::*[contains(@class,"thread")][1]');
  },
  async lightbox(page) {
    await page.evaluate((board) => {
      window.__answer = (m) => {
        if (m.type === 'lightbox_set_lenses') { setTimeout(() => window.postMessage({ type: 'lightbox_run_estimate', source: 'extension.lightbox', timestamp: 1, payload: { ...board.estimate, requestId: m.payload.requestId } }, '*'), 0); }
      };
    }, BOARD);
    await post(page, 'api_key_status', { hasSavedKey: true });
    await post(page, 'model_data', { options: [{ id: BOARD.estimate.estimate.model, label: 'Reader' }], categoryOptions: [], selections: { assistant: BOARD.estimate.estimate.model, lightbox: BOARD.estimate.estimate.model }, following: [] });
    for (const message of BOARD.messages) { await send(page, message); }
    await page.waitForTimeout(500);
    // The tab asked for its estimate before the answers above were in place.
    const asked = await page.evaluate(() => window.__posted.filter((m) => m.type === 'lightbox_set_lenses').pop()?.payload.requestId);
    await post(page, 'lightbox_run_estimate', { ...BOARD.estimate, requestId: asked });
    await page.waitForTimeout(300);
    return page.locator('.pm-lb-run').first();
  },
  async 'passage-search'(page) {
    await post(page, 'model_data', { options: [{ id: MODEL, label: 'Reader Large' }], categoryOptions: [{ id: MODEL, label: 'Reader Large' }], selections: { assistant: MODEL, category: MODEL, passageSearch: MODEL }, following: [] });
    await page.getByRole('tab', { name: 'Search', exact: true }).click();
    await page.getByRole('tab', { name: 'Passage Search' }).click();
    await page.getByRole('tab', { name: 'Search manuscripts' }).click();
    await post(page, 'manuscript_globs', { globs: 'manuscript/**/*.md' });
    await page.getByLabel('Question').fill('Find every time the White Rabbit checks his watch.');
    await page.getByRole('button', { name: 'Estimate' }).click();
    const requestId = await page.evaluate(() => window.__posted.filter((m) => m.type === 'passage_search_plan_request').pop().payload.requestId);
    await post(page, 'passage_search_plan', { requestId, status: 'planned', planId: 'plan-1', estimate: { model: MODEL, files: 5, calls: 5, inputTokens: 21000, outputTokens: 18000, usd: 0.07, organizeAllowance: true, leftOut: { unreadable: 0, unsplittable: 0, empty: 0 } } });
    return page.locator('.pm-ps-estimate').first();
  }
};

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const jobs = Object.keys(THEMES).flatMap((theme) => Object.keys(DRIVERS).flatMap((surface) =>
    (surface === 'passage-search' ? [300, 440] : [760, 1240]).map((width) => ({ theme, surface, width }))));
  for (const { theme, surface, width } of jobs) {
    const name = `${surface}-${theme}-${width}`;
    const file = path.resolve(outDir, `.${name}.html`);
    fs.writeFileSync(file, html(theme, surface === 'passage-search' ? 'style="padding:8px"' : `data-pm-surface="${surface}" data-pm-frame="fulltab"`));
    const page = await browser.newPage({ viewport: { width, height: 1500 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    try {
      await page.goto(`file://${file}`);
      await page.waitForTimeout(300);
      await post(page, 'settings_data', { settings: { 'ui.theme': 'follow-vscode' } });
      const target = await DRIVERS[surface](page);
      await page.waitForTimeout(250);
      await target.screenshot({ path: path.resolve(outDir, `${name}.png`) });
      facts[name] = {
        notes: await target.evaluate((element) => (element.innerText.match(/thinking can cost more( than shown)?/gi) || []).length),
        sideways: await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), errors
      };
    } catch (error) {
      facts[name] = { failed: String(error).slice(0, 200), errors };
    }
    await page.close();
    fs.unlinkSync(file);
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'facts.json'), `${JSON.stringify(facts, null, 2)}\n`);
  console.log(JSON.stringify(facts));
})();
