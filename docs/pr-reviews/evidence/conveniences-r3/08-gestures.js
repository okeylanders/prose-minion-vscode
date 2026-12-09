/* From the repo root: node docs/pr-reviews/evidence/conveniences-r3/08-gestures.js [built webview.js]
 * The production widget receives Fable's Alice options through the normal host progress/result messages. */
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { launch, openWorkshop, post, room } = require('./workshop');

const output = path.join(__dirname, '08-gestures');
const frames = [
  ['1-on-before-run', 560], ['2-off-before-run', 560], ['3-running-with-dictionary', 560],
  ['4-running-alternatives-only', 560], ['5-result-with-dictionary', 640],
  ['6-result-alternatives-only', 640], ['7-include-unavailable', 560], ['8-toggle-back-on', 600]
];
const menu = [
  { heading: 'The breath', options: [
    'She lets the breath go slowly, as if it has been waiting all through the riddle.',
    'Her shoulders drop before the sigh does.',
    'She breathes out through her nose and looks at the teapot, not the Hatter.'
  ] },
  { heading: 'Hands & body', options: [
    'She turns her empty cup a quarter round on its saucer.',
    'She sits back until the chair takes her weight.',
    'She folds her hands in her lap to keep them from the bread-and-butter.'
  ] },
  { heading: 'The eyes', options: [
    'Her eyes go to the watch in his hand and stay there.',
    'She looks down the long table at all the unwashed places.'
  ] }
];
const widgetId = 'gesture-playground';
const model = { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', description: 'Widget model' };
const generateType = 'workshop_gesture_playground_generate';
const dictionary = '## Gesture Dictionary\n\nAlice’s quiet gestures let her remain polite through a frustrating conversation.';
const options = { animations: 'disabled' };
const isNarrowState = id => id === 2 || id === 6;

async function capture(browser, width, theme) {
  const { page, errors } = await openWorkshop(browser, { width, height: 900, theme, deviceScaleFactor: 2 });
  const lastPost = type => page.evaluate(type => window.posted.filter(m => m.type === type).at(-1)?.payload, type);
  try {
    const source = 'a-mad-tea-party.md';
    await post(page, 'workshop_session_state', room({ scope: 'excerpt', excerptVersion: 1,
      excerpt: { text: 'tea '.repeat(2104).trimEnd(), version: 1, pinnedAt: 1, source: { kind: 'file', relativePath: source } } }));
    await post(page, 'model_data', { options: [model], selections: { widget: model.id } });
    await page.getByRole('button', { name: 'Widgets', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Widgets', exact: true });
    await picker.getByText('Gesture Playground', { exact: true }).first().click();
    await picker.getByRole('button', { name: 'Open widget' }).click();
    const modal = page.getByRole('dialog', { name: 'Gesture Playground', exact: true });
    const button = name => modal.getByRole('button', { name, exact: true });
    const toggle = modal.getByRole('checkbox', { name: 'Write the Gesture Dictionary first', exact: true });
    const share = modal.getByRole('checkbox', { name: 'Include the full Gesture Dictionary for the room', exact: true });
    const sourceCheck = modal.getByRole('checkbox', { name: /Active excerpt/ });
    await modal.getByRole('textbox', { name: /Target phrase/ }).fill('Alice sighed wearily');
    await modal.getByRole('textbox', { name: /Character notes/ }).fill('Alice, tired of riddles with no answers, still trying to be polite.');
    await sourceCheck.check();
    assert.equal(await toggle.isChecked(), true);
    const description = control => control.evaluate(el => el.ownerDocument.getElementById(el.getAttribute('aria-describedby')).textContent);
    assert.match(await description(toggle), /Takes longer, but can be more helpful/);
    async function shot(id) {
      if (width === 380 && !isNarrowState(id)) return;
      const [name, targetHeight] = frames[id - 1];
      await page.setViewportSize({ width, height: targetHeight + 70 });
      await modal.locator('.pm-ws-gesture-body').evaluate(body => { body.scrollTop = body.scrollHeight; });
      const box = await modal.boundingBox();
      assert.equal(Math.round(box.width), width === 380 ? 332 : 600);
      assert.equal(Math.round(box.height), targetHeight);
      await modal.screenshot({ ...options, path: path.join(output, name + '-' + theme + '-' + width + '.png') });
      if (width === 380 && id === 6) {
        const footer = modal.locator('.pm-ws-gesture-foot');
        const modelBox = await footer.locator('.pm-ws-gesture-model').boundingBox();
        const cancelBox = await button('Cancel').boundingBox();
        assert.ok(modelBox.y + modelBox.height <= cancelBox.y, 'The model and action rows must be separate');
        // The production two-row footer needs additional height to show the entire bottom of the form.
        await page.setViewportSize({ width, height: targetHeight + 150 });
        await modal.locator('.pm-ws-gesture-body').evaluate(body => { body.scrollTop = body.scrollHeight; });
        const bodyBox = await modal.locator('.pm-ws-gesture-body').boundingBox();
        assert.ok((await toggle.boundingBox()).y >= bodyBox.y);
        await modal.screenshot({ ...options, path: path.join(output, name + '-' + theme + '-380-expanded.png') });
      }
    }
    await sourceCheck.focus();
    await sourceCheck.press('Tab');
    assert.equal(await toggle.evaluate(el => el.matches(':focus')), true);
    await toggle.press('Enter');
    assert.equal(await toggle.isChecked(), true);
    await toggle.press('Space');
    assert.equal(await toggle.isChecked(), false);
    await toggle.press('Space');
    assert.equal(await toggle.isChecked(), true);
    // Move the pointer away and leave the controls in the neutral pre-run state.
    await modal.getByRole('heading').click();
    await shot(1);
    await toggle.uncheck();
    await shot(2);
    await toggle.check();
    await button('Generate alternatives').click();

    async function progress(stage, tokens) {
      const { token } = await lastPost(generateType);
      await post(page, 'workshop_gesture_playground_generation_progress', { widgetId, token, phase: 'streaming', stage,
        estimatedOutputTokens: tokens, outputCharacters: tokens * 4, outputTokenLimit: 8192 });
      await modal.getByText('~' + tokens.toLocaleString('en-US') + ' estimated visible tokens', { exact: true }).waitFor();
      assert.doesNotMatch(await modal.getByRole('status').innerText(), /tokens|\d/);
      assert.equal(await toggle.isDisabled(), true);
    }
    async function result(dictionaryMarkdown) {
      const { token } = await lastPost(generateType);
      await post(page, 'workshop_gesture_playground_menu_result', { widgetId, token, mode: 'full', ok: true, dictionaryMarkdown, menu });
      await button(menu[0].options[1]).click();
      await button(menu[1].options[0]).click();
      assert.equal(await button('Commit to thread').isEnabled(), true);
    }
    assert.equal((await lastPost(generateType)).writeDictionaryFirst, true);
    await progress('dictionary', 1240);
    await shot(3);
    await result(dictionary);
    await shot(5);
    await toggle.uncheck();
    await button('Regenerate all').click();
    assert.equal((await lastPost(generateType)).writeDictionaryFirst, false);
    await progress('menu', 310);
    await shot(4);
    await progress('checking-alternatives', 321);
    assert.match(await modal.getByRole('status').innerText(), /Checking the alternatives/);
    await result('');
    assert.equal(await modal.locator('.pm-ws-gesture-dictionary-shell').count(), 0);
    assert.equal(await share.getAttribute('aria-disabled'), 'true');
    assert.match(await description(share), /Not available: this run made alternatives only/);
    await shot(6);
    await button('Regenerate all').focus();
    await button('Regenerate all').press('Tab');
    assert.equal(await share.evaluate(el => el.matches(':focus-visible')), true);
    await share.press('Space');
    assert.equal(await share.isChecked(), false);
    await shot(7);
    const shareBox = await share.boundingBox();
    await page.mouse.click(shareBox.x + shareBox.width / 2, shareBox.y + shareBox.height / 2);
    assert.equal(await share.isChecked(), false);
    await toggle.check();
    await modal.getByText('Regenerate all will write the Gesture Dictionary too.', { exact: true }).waitFor();
    assert.equal(await modal.locator('[aria-pressed="true"].pm-ws-gesture-opt').count(), 2);
    await shot(8);
    await button('More gestures').click();
    const more = await lastPost(generateType);
    assert.equal(more.mode, 'more');
    assert.equal(more.dictionaryMarkdown, undefined);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await launch();
  try { for (const theme of ['dark', 'light']) for (const width of [900, 380]) await capture(browser, width, theme); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
