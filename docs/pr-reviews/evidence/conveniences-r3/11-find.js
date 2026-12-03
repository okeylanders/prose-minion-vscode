/* VSCODE_PATH=/path/to/code node docs/pr-reviews/evidence/conveniences-r3/11-find.js
 * The real host searches the complete 826-turn named room; the initial webview snapshot contains its newest 200 turns. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { withNativeWorkshop } = require('./nativeWorkshop');
const { openWorkshop, launch, post, room } = require('./workshop');
const output = path.join(__dirname, '11-find');

async function manuscript(workspace) {
  const fixturePath = 'packages/core/src/__tests__/fixtures/workshop-session-v2-before-pin-preferences.json';
  const fixture = JSON.parse(await fs.readFile(fixturePath, 'utf8'));
  fixture.title = 'The garden notebooks';
  fixture.sessionId = 'garden-notebooks';
  const turns = fixture.workshop.turns;
  const start = Date.UTC(2026, 9, 12, 12);
  const parts = ['The **café** sign read “CAFÉ ORME” when Mara arrived.', 'She left the Café with a letter in her pocket.'];
  for (let i = 4; i <= 826; i++) {
    const template = turns[i % 2 === 0 ? 2 : 1];
    let content = i % 2 === 0 ? 'Leave a little room for the reader in this outline.' : 'I can make the outline quieter here.';
    if (i < 600) content = content.replace('outline', 'chapter');
    if (i === 4) content = 'The observatory roof opened onto a sky full of stars.';
    if (i === 620) content = 'Mara turned the compass until its needle steadied.';
    if (i === 826) content = parts.join('\n\n');
    turns.push({ ...template, content, id: 'turn-' + i + '-' + template.role + '-' + (start + i), timestamp: start + i,
      ...(i === 826 ? { replyPartStarts: [parts[0].length + 2] } : {}) });
  }
  fixture.summary.turnCount = turns.length;
  fixture.workshop.counters.turn = turns.length;
  const sessions = path.join(workspace, 'prose-minion/sessions');
  await fs.mkdir(sessions, { recursive: true });
  await fs.writeFile(path.join(sessions, 'garden.json'), JSON.stringify(fixture));
}

async function capture(width, theme) {
  await withNativeWorkshop({ width, height: 1400, theme, prepare: manuscript }, async ({ page, workshop }) => {
    const shot = name => path.join(output, name + '-' + theme + '-' + width + '.png');
    await workshop.getByRole('button', { name: 'Sessions', exact: true }).click();
    await workshop.getByRole('menuitem', { name: /The garden notebooks/ }).click();
    await workshop.getByRole('button', { name: 'Open session', exact: true }).click();
    const composer = workshop.locator('.pm-ws-comp-input');
    await workshop.getByText('She left the Café with a letter in her pocket.', { exact: true }).waitFor();
    await composer.click();
    await composer.fill('Return to this draft.');
    assert.equal(await composer.evaluate(el => document.hasFocus() && document.activeElement === el), true);
    await page.keyboard.press('Control+f');
    const input = workshop.getByRole('textbox', { name: 'Find in chat', exact: true });
    await input.waitFor();
    assert.equal(await input.evaluate(el => el === document.activeElement), true);
    const bar = workshop.getByRole('search', { name: 'Find in chat' });
    await bar.screenshot({ path: shot('open'), animations: 'disabled' });
    const frame = await workshop.locator('body').elementHandle().then(el => el.ownerFrame());
    async function active(query) {
      await frame.waitForFunction(query => [...(CSS.highlights.get('workshop-find-current') || [])].some(range =>
        range.toString().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() === query), query);
      return frame.evaluate(() => [...CSS.highlights.get('workshop-find-current')][0].toString());
    }
    async function showActive(name) {
      const rangeBox = await frame.evaluate(includeBoth => {
        const highlight = CSS.highlights.get(includeBoth ? 'workshop-find-match' : 'workshop-find-current');
        const rects = [...highlight].map(range => range.getBoundingClientRect());
        return { top: Math.min(...rects.map(rect => rect.top)), bottom: Math.max(...rects.map(rect => rect.bottom)) };
      }, name === 'split-first');
      const frameEl = await frame.frameElement();
      const frameBox = await frameEl.boundingBox();
      const box = await bar.boundingBox();
      const top = Math.max(frameBox.y, Math.min(box.y, frameBox.y + rangeBox.top) - 4);
      const bottom = Math.min(frameBox.y + frameBox.height, Math.max(box.y + box.height, frameBox.y + rangeBox.bottom + 45));
      await page.screenshot({ path: shot(name), clip: { x: frameBox.x, y: top, width: frameBox.width, height: bottom - top } });
    }
    await input.fill('cafe');
    assert.equal(await active('cafe'), 'café');
    assert.equal(await bar.getByRole('status').innerText(), '1 of 3 results');
    assert.equal(await frame.evaluate(() => CSS.highlights.get('workshop-find-match').size), 3);
    await showActive('split-first');
    await input.press('Enter');
    await frame.waitForFunction(() => [...CSS.highlights.get('workshop-find-current')][0].toString() === 'CAFÉ');
    await input.press('Enter');
    await frame.waitForFunction(() => [...CSS.highlights.get('workshop-find-current')][0].toString() === 'Café');
    assert.equal(await bar.getByRole('status').innerText(), '3 of 3 results');
    await showActive('split-next');
    await input.press('Shift+Enter');
    assert.equal(await active('cafe'), 'CAFÉ');
    await input.press('Shift+Enter');
    assert.equal(await active('cafe'), 'café');
    await bar.getByRole('button', { name: 'Next result' }).click();
    await bar.getByRole('button', { name: 'Previous result' }).click();
    await input.fill('compass');
    assert.equal(await active('compass'), 'compass');
    await showActive('earlier');
    await input.fill('outline');
    await workshop.getByText(/200\+ results/).waitFor();
    assert.equal(await workshop.getByRole('dialog').count(), 0);
    await bar.screenshot({ path: shot('bounded'), animations: 'disabled' });
    await input.fill('observatory');
    const reader = workshop.getByRole('dialog').filter({ hasText: /outside the thread/ });
    await reader.waitFor();
    await frame.waitForFunction(() => document.querySelector('[role="dialog"] textarea[readonly]')?.value.includes('observatory roof'));
    assert.match(await reader.locator('textarea[readonly]').inputValue(), /observatory roof/);
    await reader.screenshot({ path: shot('reader'), animations: 'disabled' });
    await page.keyboard.press('Escape');
    await reader.waitFor({ state: 'hidden' });
    await input.press('Escape');
    await input.waitFor({ state: 'hidden' });
    assert.equal(await composer.evaluate(el => el === document.activeElement), true);
    assert.equal(await composer.inputValue(), 'Return to this draft.');
    await composer.screenshot({ path: shot('focus-restored'), animations: 'disabled' });

    // A focused regular editor still owns its native Find shortcut.
    await page.getByRole('tab', { name: /The garden notebooks/ }).click();
    await page.keyboard.press('Control+n');
    await page.getByRole('tab', { name: /Untitled-1/ }).waitFor();
    await page.keyboard.press('Control+f');
    await page.locator('.editor-instance .find-widget.visible').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('tab', { name: /The garden notebooks/ }).click();
    await composer.waitFor();
    assert.equal(await input.isVisible(), false);
  });
}

async function macShortcut() {
  const browser = await launch();
  try {
    const { page, errors } = await openWorkshop(browser, { width: 440, theme: 'dark', platform: 'MacIntel' });
    await post(page, 'workshop_session_state', room());
    const composer = page.locator('.pm-ws-comp-input');
    await composer.focus();
    await page.keyboard.press('Meta+f');
    const input = page.getByRole('textbox', { name: 'Find in chat', exact: true });
    await input.waitFor();
    await input.press('Escape');
    assert.equal(await composer.evaluate(el => el === document.activeElement), true);
    assert.deepEqual(errors, []);
    await page.close();
    const { captureHelp } = require('./helpEvidence');
    for (const theme of ['dark', 'light']) for (const width of [300, 440]) {
      for (const [name, section, first, last] of [
        ['help-shortcut', 'workshop#start-a-conversation', /For a new line at the cursor/],
        ['help-find', 'workshop#earlier-turns-and-saved-sessions', /With the Workshop tab focused/, /An older match loads/]
      ]) {
        await captureHelp(browser, { width, theme, section, first, last,
          path: path.join(output, [name, theme, width].join('-') + '.png') });
      }
    }
  } finally { await browser.close(); }
}

(async () => {
  await fs.mkdir(output, { recursive: true });
  for (const theme of ['dark', 'light']) for (const width of [300, 440]) await capture(width, theme);
  await macShortcut();
})().catch(error => { console.error(error); process.exitCode = 1; });
