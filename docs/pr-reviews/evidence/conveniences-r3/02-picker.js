/* node docs/pr-reviews/evidence/conveniences-r3/02-picker.js <built webview.js> before|after */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, openSidebar, post } = require('./workshop');

const revision = process.argv[3];
assert.ok(['before', 'after'].includes(revision));
const out = path.join(__dirname, '02-picker');
const options = [
  ['anthropic/claude-sonnet-4.5', 'Claude Sonnet 4.5'], ['anthropic/claude-opus-4.1', 'Claude Opus 4.1'],
  ['anthropic/claude-haiku-4.5', 'Claude Haiku 4.5'], ['google/gemini-2.5-pro', 'Gemini 2.5 Pro'],
  ['google/gemini-2.5-flash', 'Gemini 2.5 Flash'], ['openai/gpt-5', 'GPT-5'],
  ['openai/gpt-5-mini', 'GPT-5 Mini'], ['openai/gpt-5-nano', 'GPT-5 Nano']
].map(([id, label]) => ({ id, label }));
const selected = options[0];

async function mountPicker(page, theme) {
  await post(page, 'settings_data', { settings: { 'ui.sidebarTheme': theme === 'light' ? 'follow-vscode' : 'warm-dark' } });
  await post(page, 'model_data', { options, selections: { assistant: selected.id } });
  await page.getByRole('button', { name: /Browse assistant model options/ }).click();
  await page.waitForFunction(() => window.posted.some(m => m.type === 'request_model_run_preferences'));
  const request = await page.evaluate(() => window.posted.find(m => m.type === 'request_model_run_preferences').payload);
  await post(page, 'model_run_preferences', { ...request, status: 'ready', preferences: {}, effective: { serviceTier: 'standard', reasoningEffort: 'medium' },
    capabilities: { tiers: ['economy', 'standard', 'fast'], percentChange: { economy: -50, fast: 80 }, reasoningEfforts: ['low', 'medium', 'high'],
      supportsReasoning: true, mandatoryReasoning: true, reducedPrecisionEconomy: false } });
  await page.getByRole('radiogroup', { name: 'Speed and price' }).waitFor();
  assert.ok(await page.getByRole('radio', { name: 'Standard', exact: true }).isChecked());
  assert.ok(await page.getByRole('radiogroup', { name: 'Reasoning' }).getByRole('radio', { name: 'Medium' }).isChecked());
  await page.getByRole('group', { name: 'Options for ' + selected.label }).waitFor();
  if (revision === 'after') await page.getByText('Settings for ' + selected.label, { exact: true }).waitFor();
}

async function measurements(page) {
  return page.evaluate(() => {
    const list = document.querySelector('.mb-list'), panel = document.querySelector('.mb-choice');
    const modal = document.querySelector('.tm.mb'), foot = document.querySelector('.mb-foot');
    const rect = el => {
      const { top, bottom, width, height } = el.getBoundingClientRect();
      return { top: Math.round(top), bottom: Math.round(bottom), width: Math.round(width), height: Math.round(height) };
    };
    return { list: rect(list), panel: rect(panel), modal: rect(modal), foot: rect(foot),
      listScroll: list.scrollTop, listMax: list.scrollHeight - list.clientHeight, modalScroll: modal.scrollTop,
      adjacent: list.nextElementSibling === panel, panelColor: getComputedStyle(panel).backgroundColor,
      modalColor: getComputedStyle(modal).backgroundColor };
  });
}

async function measureScroll(page) {
  const before = await measurements(page);
  await page.locator('.mb-list').hover();
  await page.mouse.wheel(0, 360);
  await page.waitForFunction(() => document.querySelector('.mb-list').scrollTop > 0);
  const after = await measurements(page);
  assert.deepEqual(after.panel, before.panel, 'settings stay in view while the model list scrolls');
  assert.ok(before.adjacent && before.list.bottom <= before.panel.top + 1 && before.panel.bottom <= before.foot.top + 1);
  assert.ok(before.panel.bottom <= before.modal.bottom && before.panel.top >= before.modal.top);
  assert.equal(after.modalScroll, before.modalScroll);
  return { before, after };
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  try {
    for (const width of [500, 1100]) {
      for (const theme of ['dark', 'light']) {
        const { page, errors } = await openSidebar(browser, { width, height: 760, theme });
        await mountPicker(page, theme);
        await page.mouse.move(0, 0);
        await page.locator('.tm.mb').screenshot({ path: path.join(out, `${revision}-${width}-${theme}.png`), animations: 'disabled' });
        const natural = await measureScroll(page);
        // Experiment only, after capturing the unmodified bundle. The footer's height is the minimum sticky inset.
        await page.locator('.mb-list').evaluate(el => { el.scrollTop = 0; });
        const rule = await page.addStyleTag({ content: `.mb-choice { position: sticky; bottom: ${natural.before.foot.height}px; }` });
        const sticky = await measureScroll(page);
        await rule.evaluate(el => el.remove());
        console.log(JSON.stringify({ revision, width, theme, natural, sticky }));
        assert.deepEqual(errors, []);
        await page.close();
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
