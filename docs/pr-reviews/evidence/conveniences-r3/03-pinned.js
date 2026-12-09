/* node docs/pr-reviews/evidence/conveniences-r3/03-pinned.js [built webview.js] */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, openWorkshop, post, room } = require('./workshop');

const out = path.join(__dirname, '03-pinned');
const pin = { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5' };
const setting = { id: 'openai/gpt-5', label: 'GPT-5' };
const capabilities = { tiers: ['economy', 'standard', 'fast'], percentChange: {}, reasoningEfforts: ['low', 'medium', 'high'],
  supportsReasoning: true, mandatoryReasoning: true, reducedPrecisionEconomy: false };

async function capture(browser, width, theme) {
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 1120 });
  try {
    const state = room();
    state.effectiveModel = { modelId: pin.id, label: pin.label, pinned: true, serviceTier: 'fast', reasoningEffort: 'high',
      settingModelId: setting.id, settingLabel: setting.label, settingServiceTier: 'standard', available: true };
    await post(page, 'model_data', { options: [pin, setting], selections: { assistant: setting.id } });
    await post(page, 'workshop_session_state', state);
    await page.getByRole('button', { name: /Browse assistant model options/ }).click();
    const notice = page.locator('.mb-room-notice');
    await notice.waitFor();
    assert.match(await notice.innerText(), /This session is pinned\. A choice here changes this session.s model; the Workshop setting stays GPT-5\./);
    assert.match(await notice.innerText(), /new cache/i);

    await page.waitForFunction(() => window.posted.some(m => m.type === 'request_model_run_preferences'));
    const request = await page.evaluate(() => window.posted.filter(m => m.type === 'request_model_run_preferences').at(-1).payload);
    assert.equal(request.modelId, pin.id);
    await post(page, 'model_run_preferences', { ...request, status: 'ready', preferences: {}, effective: { serviceTier: 'standard', reasoningEffort: 'low' },
      capabilities, hasWorkshopConversation: true });
    await page.getByRole('radiogroup', { name: 'Speed and price' }).waitFor();
    assert.equal(await page.getByRole('radio', { name: 'Fast', exact: true }).isChecked(), true);
    assert.equal(await page.getByRole('radio', { name: 'High', exact: true }).isChecked(), true);
    for (const selector of ['.mb-room-notice', '.mb-choice', '.mb-choice-done']) {
      const box = await page.locator(selector).boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width &&
        box.y + box.height <= 1120, selector + ' must fit inside the viewport');
    }
    await page.mouse.move(0, 0);
    await page.screenshot({ path: path.join(out, `${theme}-${width}.png`), animations: 'disabled' });
    await page.getByRole('radio', { name: 'High', exact: true }).press('Home');
    await page.getByRole('radio', { name: 'Fast', exact: true }).press('Home');
    await page.getByRole('button', { name: /^GPT-5/ }).click();
    const writes = await page.evaluate(() => window.posted.filter(m =>
      ['workshop_set_model_pin', 'set_model_run_preferences', 'set_model_selection'].includes(m.type)));
    assert.deepEqual(writes.map(m => [m.type, m.payload.roomRevision, m.payload.pick]), [
      ['workshop_set_model_pin', 1, { modelId: pin.id, preferences: { reasoningEffort: 'low' } }],
      ['workshop_set_model_pin', 1, { modelId: pin.id, preferences: { serviceTier: 'economy' } }],
      ['workshop_set_model_pin', 1, { modelId: setting.id }]
    ]);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  try {
    for (const width of [300, 440]) {
      for (const theme of ['dark', 'light']) await capture(browser, width, theme);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
