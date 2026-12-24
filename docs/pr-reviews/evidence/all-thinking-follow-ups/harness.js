/*
 * Lane I evidence: a reply that is still all thinking.
 *
 *   node harness.js <webview.js> <outDir>
 *
 * Renders the built bundle as a Workshop thread whose tool and persona sent
 * no reply (760 and 1240 px), and a fast Dictionary entry with missing
 * sections (300 and 440 px), under Dark Modern, Light Modern and High
 * Contrast. Writes <surface>-<theme>-<width>.png and facts.json. Invented text.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const [bundle, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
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

const jill = (id, content, extra) => ({ id, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content, timestamp: 2, excerptVersion: 0, ...extra });
const LINE = 'The model spent 18,000 of its 18,000 output tokens thinking and reached its limit before it wrote a reply. Lower its Reasoning in the model picker, raise Max Tokens in settings, or choose another model.';
const TURNS = [
  { id: 'turn-1', role: 'user', kind: 'tool_run', participant: 'writer', artifact: 'tool_request', toolId: 'style', toolLabel: 'Style', content: 'Run **Style** on the pinned excerpt.', timestamp: 1, excerptVersion: 0 },
  { id: 'turn-2', role: 'assistant', kind: 'tool_run', participant: 'tool', artifact: 'tool_report', toolId: 'style', toolLabel: 'Style', reportTurnId: 'turn-2', content: LINE, noMessage: true, truncated: true, usage: { promptTokens: 900, completionTokens: 18000, totalTokens: 18900, costUsd: 0.27 }, timestamp: 2, excerptVersion: 0 },
  { ...jill('turn-3', LINE, { noMessage: true, truncated: true }), timestamp: 3 }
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
const DRIVERS = {
  async workshop(page) {
    await post(page, 'workshop_session_state', SESSION);
    await page.waitForTimeout(500);
    return page.getByText('The model spent 18,000').first().locator('xpath=ancestor::*[contains(@class,"thread")][1]');
  },
  async dictionary(page) {
    await page.getByRole('tab', { name: 'Dictionary' }).click();
    await post(page, 'fast_generate_dictionary_result', {
      word: 'threshold', modelIds: [], result: '# Word: *threshold*\n\n## Pronunciation\n\nTHRESH-hold\n\n## Usage\n\nAlice waited on the threshold, one shoe already wet.',
      missingSections: '2 of 16 sections are missing. Definition, Sense explorer: The model wrote nothing, most likely because it spent its whole reply thinking. Lower its Reasoning in the model picker, or choose another model.',
      metadata: { totalDuration: 1, blockDurations: {}, partialFailures: ['definition', 'sense-explorer'], successCount: 14, totalBlocks: 16 }
    });
    return page.locator('.result-box').first();
  }
};

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const jobs = Object.keys(THEMES).flatMap((theme) => Object.keys(DRIVERS).flatMap((surface) =>
    (surface === 'dictionary' ? [300, 440] : [760, 1240]).map((width) => ({ theme, surface, width }))));
  for (const { theme, surface, width } of jobs) {
    const name = `${surface}-${theme}-${width}`;
    const file = path.resolve(outDir, `.${name}.html`);
    fs.writeFileSync(file, html(theme, surface === 'dictionary' ? 'style="padding:8px"' : `data-pm-surface="${surface}" data-pm-frame="fulltab"`));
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
        note: /spent (18,000|its whole)/.test(await target.innerText()),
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
