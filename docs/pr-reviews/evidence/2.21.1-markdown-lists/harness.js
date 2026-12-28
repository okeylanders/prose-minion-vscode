/*
 * Evidence: bullets, numbers and links in rendered Markdown.
 *
 *   node harness.js <webview.js> <outDir>
 *
 * Draws one report (bullets, a numbered list past nine, nested lists, a list in
 * a quotation, a link) in the built bundle's Assistant result, Dictionary entry
 * and Workshop reply, under Dark Modern, Light Modern, High Contrast and High
 * Contrast Light. "before" is the same page with the new rules deleted from its
 * stylesheet. Measures each list's marker, the room to the left of it, and the
 * link's contrast. Invented text.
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
  hc: ['vscode-high-contrast', { ...colors('#000000', '#ffffff', '#ffffff', '#000000', '#f38518'), contrastBorder: '#6fc3df' }],
  'hc-light': ['vscode-high-contrast-light vscode-high-contrast', { ...colors('#ffffff', '#292929', '#292929', '#0f4a85', '#006bbd'), contrastBorder: '#0f4a85' }]
};
const REPORT = [
  '## What to do next', '', 'Read [the note on tea](https://example.com/tea) first.', '',
  '- **Alice** counts the spoons.', '- The Hatter folds his napkin:', '  - once for each guest', '  - never for himself', '',
  '1. Name the fourth guest.', '2. Move the teapot earlier.', '3. Cut the second clock.', '4. Let Alice ask.', '5. Keep the napkin.',
  '6. Seat the Dormouse.', '7. Fold it again.', '8. Pour the tea.', '9. Break a cup.', '10. End on the empty chair, which nobody explains and which Alice alone has noticed.', '',
  '> The Hatter agreed to two things:', '>', '> 1. tea', '> 2. more tea'
].join('\n');
const html = (theme, attrs) => `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">
<style>html, body { height: 100%; margin: 0; } body { ${Object.entries(THEMES[theme][1]).map(([key, value]) => `--vscode-${key}: ${value};`).join(' ')}
--vscode-font-family: sans-serif; --vscode-font-size: 13px; background: var(--vscode-editor-background); color: var(--vscode-foreground); } #root { height: 100%; }</style>
</head><body class="${THEMES[theme][0]}"><div id="root" ${attrs}></div><script>
  window.acquireVsCodeApi = () => ({ postMessage: () => {}, getState: () => undefined, setState: () => {} });
  window.proseMinionAssets = { vhsLoadingGif: '', loadingGifs: [], loadingGifList: [], loadingGifCredits: {}, noticeShots: {} };
</script><script src="file://${path.resolve(bundle)}"></script></body></html>`;
const post = (page, type, payload) => page.evaluate((m) => window.postMessage(m, '*'), { type, source: 'extension.harness', timestamp: 1, payload });

const TURNS = [
  { id: 'turn-1', role: 'user', kind: 'message', participant: 'writer', artifact: 'writer_message', content: 'What should I do next?', timestamp: 1, excerptVersion: 0 },
  { id: 'turn-2', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaId: 'jill', personaLabel: 'Jill', content: REPORT, timestamp: 2, excerptVersion: 0 }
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
const SURFACES = {
  assistant: { widths: [300, 440], attrs: 'style="padding:8px"', drive: (page) => post(page, 'analysis_result', { result: REPORT, toolName: 'prose_analysis' }) },
  dictionary: {
    widths: [300, 440], attrs: 'style="padding:8px"',
    async drive(page) {
      await page.getByRole('tab', { name: 'Dictionary' }).click();
      await post(page, 'fast_generate_dictionary_result', {
        word: 'tea', modelIds: [], result: REPORT,
        metadata: { totalDuration: 1, blockDurations: {}, partialFailures: [], successCount: 16, totalBlocks: 16 }
      });
    }
  },
  workshop: { widths: [760, 1240], attrs: 'data-pm-surface="workshop" data-pm-frame="fulltab"', drive: (page) => post(page, 'workshop_session_state', SESSION) }
};

/** Deletes the rules this change adds, so the same bundle draws the "before". */
function withoutTheNewRules() {
  for (const sheet of document.styleSheets) {
    for (let i = sheet.cssRules.length - 1; i >= 0; i--) {
      if (/^\.markdown-content (ul|ol|a)$/.test(sheet.cssRules[i].selectorText || '')) { sheet.deleteRule(i); }
    }
  }
}

function measure() {
  const root = [...document.querySelectorAll('.markdown-content')].find((node) => node.querySelector('ol'));
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (css) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = css; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
  const luminance = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const behind = (node) => {
    for (let at = node; at; at = at.parentElement) { const color = rgba(getComputedStyle(at).backgroundColor); if (color[3] === 255) { return color; } }
    return [255, 255, 255, 255];
  };
  const link = root.querySelector('a');
  const [high, low] = [luminance(rgba(getComputedStyle(link).color)), luminance(behind(link))].sort((a, b) => b - a);
  // The nearest edge that would cut a marker: an ancestor that clips or scrolls.
  const clipLeft = (node) => {
    for (let at = node.parentElement; at; at = at.parentElement) { if (getComputedStyle(at).overflowX !== 'visible') { return at.getBoundingClientRect().left + at.clientLeft; } }
    return 0;
  };
  const tenth = root.querySelectorAll('ol')[0].children[9];
  canvas.font = getComputedStyle(tenth).font;
  return {
    bullets: getComputedStyle(root.querySelector('ul')).listStyleType, numbers: getComputedStyle(root.querySelector('ol')).listStyleType,
    tenNeeds: Math.ceil(canvas.measureText('10. ').width), tenHas: Math.floor(tenth.getBoundingClientRect().left - clipLeft(tenth)),
    link: getComputedStyle(link).textDecorationLine, contrast: Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100,
    sideways: document.documentElement.scrollWidth > window.innerWidth
  };
}

(async () => {
  const browser = await chromium.launch();
  const facts = {};
  const jobs = Object.keys(SURFACES).flatMap((surface) => SURFACES[surface].widths.flatMap((width) =>
    [...Object.keys(THEMES).map((theme) => ({ surface, width, theme, when: 'after' })), { surface, width, theme: 'dark', when: 'before' },
      // The pinned palette over a light VS Code theme, where a theme color would be wrong.
      { surface, width, theme: 'light', when: 'after', warm: true }]));
  async function run({ surface, width, theme, when, warm }) {
    const name = [surface, warm ? 'warm-dark' : theme, width, ...(when === 'before' ? ['before'] : [])].join('-');
    const file = path.resolve(outDir, `.${name}.html`);
    fs.writeFileSync(file, html(theme, SURFACES[surface].attrs));
    const page = await browser.newPage({ viewport: { width, height: 1300 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    try {
      await page.goto(`file://${file}`);
      await page.waitForTimeout(300);
      await post(page, 'settings_data', { settings: { 'ui.theme': warm ? 'warm-dark' : 'follow-vscode' } });
      await SURFACES[surface].drive(page);
      await page.getByText('Name the fourth guest').first().waitFor();
      if (when === 'before') { await page.evaluate(withoutTheNewRules); }
      await page.waitForTimeout(200);
      facts[name] = { ...await page.evaluate(measure), errors };
      const target = page.locator('.markdown-content', { has: page.locator('ol') }).first();
      await target.locator('xpath=..').screenshot({ path: path.resolve(outDir, `${name}.png`) });
    } catch (error) {
      facts[name] = { failed: String(error).slice(0, 300), errors };
    }
    await page.close();
    fs.unlinkSync(file);
  }
  for (let i = 0; i < jobs.length; i += 4) { await Promise.all(jobs.slice(i, i + 4).map(run)); }
  await browser.close();
  const sorted = Object.fromEntries(Object.entries(facts).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(path.join(outDir, 'facts.json'), `${JSON.stringify(sorted, null, 2)}\n`);
  for (const [name, fact] of Object.entries(sorted)) { console.log(name, JSON.stringify(fact)); }
})();
