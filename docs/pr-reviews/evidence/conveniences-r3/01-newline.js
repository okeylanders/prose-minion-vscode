/* From the repository root: node docs/pr-reviews/evidence/conveniences-r3/01-newline.js [webview.js] */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch, openWorkshop, post, room } = require('./workshop');

const out = path.join(__dirname, '01-newline');
const modelId = 'anthropic/claude-sonnet-4.5';
const composer = '.pm-ws-comp-input';

function session(cold) {
  const payload = room({ contextBudget: { label: 'Jill', cacheEstimate: {
    estimatedCacheExpiresAt: Date.now() + (cold ? -60_000 : 240_000), cacheRequestModelId: modelId,
    coldRead: { usd: 0.03, contextTokens: 10000, modelLabel: 'Claude Sonnet', serviceTier: 'standard' }
  } } });
  payload.effectiveModel = { modelId, label: 'Claude Sonnet', pinned: false, settingModelId: modelId, settingLabel: 'Claude Sonnet' };
  return payload;
}

async function checkEditing(page) {
  const input = page.locator(composer);
  await input.fill('Before after');
  await input.evaluate(el => el.setSelectionRange(7, 7));
  await input.press('Alt+Enter');
  assert.equal(await input.inputValue(), 'Before \nafter', 'Alt+Enter inserts at caret');
  await input.press('Control+z');
  assert.equal(await input.inputValue(), 'Before after', 'one native Undo restores original text');

  await input.evaluate(el => el.setSelectionRange(6, 8));
  await input.press('Alt+Enter');
  assert.equal(await input.inputValue(), 'Before\nfter', 'Alt+Enter replaces selection');
  await input.press('Control+z');
  assert.equal(await input.inputValue(), 'Before after', 'one native Undo restores the selected text');

  await input.fill('@');
  await post(page, 'workshop_context_catalog', { entries: [{ group: 'chapters', path: 'orchard.md', label: 'Orchard', sizeBytes: 52 }] });
  await page.getByRole('listbox').waitFor();
  await input.press('ArrowDown');
  await page.waitForFunction(() => document.querySelector('.pm-ws-comp-input').getAttribute('aria-activedescendant'));
  await input.press('Alt+Enter');
  assert.equal(await input.inputValue(), '@\n', 'modified Enter leaves the active file unselected');
  const prevented = await input.evaluate(el => {
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const event = new KeyboardEvent('keydown', { key: 'Enter', altKey: true, isComposing: true, bubbles: true, cancelable: true });
    el.dispatchEvent(event);
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    return event.defaultPrevented;
  });
  assert.equal(prevented, false, 'the IME retains ownership of Enter');
  assert.equal(await input.inputValue(), '@\n', 'composition did not insert text');
  assert.deepEqual(await page.evaluate(() => window.posted.filter(m =>
    ['workshop_send_message', 'workshop_attach_message_resources'].includes(m.type))), []);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  try {
    for (const width of [300, 440]) {
      for (const theme of ['dark', 'light']) {
        const mac = theme === 'light';
        const { page, errors } = await openWorkshop(browser, { width, theme, platform: mac ? 'MacIntel' : 'Linux x86_64' });
        for (const cold of [false, true]) {
          await post(page, 'workshop_session_state', session(cold));
          await page.locator(cold ? '.pm-ws-foot-stat-cold' : '.pm-ws-foot-stat-cache').waitFor();
          const hint = page.locator('.pm-ws-composer-hint');
          assert.match(await hint.innerText(), mac ? /Shift\+Enter.*⌥\+Enter/ : /Shift\+Enter.*Alt\+Enter/);
          const geometry = await hint.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const input = document.querySelector('.pm-ws-comp-input');
            const controls = document.querySelector('.pm-ws-comp-controls');
            return { inline: rect.left >= 0 && rect.right <= innerWidth, visible: rect.width > 4 && rect.height > 4,
              above: rect.bottom <= controls.getBoundingClientRect().top + 1,
              described: input.getAttribute('aria-describedby').split(' ').includes(el.id) };
          });
          assert.deepEqual(geometry, { inline: true, visible: true, above: true, described: true });
          await page.locator(composer).fill('What does the writer notice at the gate?');
          await page.locator(composer).blur();
          const composerBox = await page.locator('.pm-ws-composer-wrap').boundingBox();
          const y = Math.floor(composerBox.y);
          await page.screenshot({ clip: { x: 0, y, width, height: Math.ceil(composerBox.height) },
            path: path.join(out, `${theme}-${width}-${cold ? 'cold' : 'warm'}.png`), animations: 'disabled', caret: 'hide'
          });
        }
        if (width === 440 && theme === 'dark') await checkEditing(page);
        assert.deepEqual(errors, []);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
