// Exercise the mounted sidebar. Region pairs mark the first and last elements of
// one uninterrupted band in Fable's framing; all seven real rows stay mounted.
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

async function prepareMeasuredScene(id, { page, host, fixture, theme }) {
  assert.ok(Number.isInteger(id) && id >= 1 && id <= 6);
  const metrics = page.getByRole('heading', { name: 'Prose Metrics', exact: true });
  const resultTabs = page.getByRole('tablist', { name: 'Cadence results' });
  const measuredTab = resultTabs.getByRole('tab', { name: 'Measured', exact: true });
  const analysisTab = resultTabs.getByRole('tab', { name: 'Analysis', exact: true });
  const listen = page.locator('.pm-cad-source-actions').getByRole('button', { name: 'Listen', exact: true });
  const source = page.locator('.pm-cad-source-line');
  const measure = page.getByRole('button', { name: 'Measure', exact: true });
  const measuredPanel = page.getByRole('tabpanel', { name: 'Measured', exact: true });
  const quiet = measuredPanel.locator('.pm-cad-quiet');
  const measureCalls = () => host.requests.filter(message => message.type === 'cadence_measure').length;
  const result = (regions, facts) => {
    assert.equal(host.providerCalls, 0, 'Local Cadence actions must not call a model');
    return { regions, facts: { ...facts, dictionaryLoads: host.dictionaryLoads, measureCalls: measureCalls(), providerCalls: host.providerCalls } };
  };

  await metrics.waitFor();
  assert.equal(await listen.getAttribute('aria-expanded'), 'false');
  assert.equal(await measuredTab.getAttribute('aria-selected'), 'true');
  if (id === 6) {
    await page.getByRole('tab', { name: 'Read the active file' }).click();
    await source.filter({ hasText: 'the-long-tale.md · the whole file' }).waitFor();
    await measure.click();
    const refusal = page.getByRole('alert').filter({ hasText: 'This file is too long to measure' });
    await refusal.waitFor();
    const refusalText = await refusal.innerText();
    assert.match(refusalText, /14,200 words.*11,000 words \(64 KiB\)/);
    assert.equal(await quiet.locator('b').innerText(), 'Nothing measured.');
    assert.equal(await page.locator('.pm-cad-list').count(), 0);
    assert.equal(measureCalls(), 1);
    assert.equal(host.dictionaryLoads, 0);
    return result([[metrics, quiet]], { source: await source.innerText(), refusal: refusalText });
  }

  await source.filter({ hasText: 'tea-party.md · lines 41–47 · 57 words selected' }).waitFor();
  assert.equal(await page.getByRole('tab', { name: 'Read the selection' }).getAttribute('aria-selected'), 'true');
  const sourceLabel = await source.innerText();
  if (id === 1) {
    // An unopened editor is the actual blank source state. Observe the initial
    // selection first so the disappearance proves the new preview made it back.
    host.setPassage(undefined);
    await source.waitFor({ state: 'detached' });
    assert.equal(await quiet.locator('b').innerText(), 'Nothing measured yet.');
    assert.equal(await quiet.evaluate(node => getComputedStyle(node).textAlign), 'center');
    await page.getByText('Measuring is instant and free. It never calls a model.', { exact: true }).waitFor();
    assert.equal(measureCalls(), 0);
    assert.equal(host.dictionaryLoads, 0);
    return result([[page.locator('.app-header'), quiet]], { source: null });
  }

  await measure.click();
  const progress = page.getByRole('status').filter({ hasText: 'Loading the pronunciation table…' });
  await progress.waitFor();
  if (id === 2) {
    assert.equal(await progress.locator('.is-indeterminate').count(), 1);
    assert.equal(await progress.evaluate(node => node.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length), 0);
    // The webview paints the status as soon as the message is sent. Wait for
    // the held host loader to observe the request before recording its count.
    const deadline = Date.now() + 10000;
    while (!host.dictionaryLoads && Date.now() < deadline) { await delay(15); }
    assert.equal(measureCalls(), 1);
    assert.equal(host.dictionaryLoads, 1);
    return result([[metrics, progress]], { source: sourceLabel, reducedMotion: true });
  }

  host.releaseDictionary();
  await page.getByRole('button', { name: 'Measure again', exact: true }).waitFor();
  const snapshot = host.replies.find(message => message.type === 'cadence_measure_result')?.payload.snapshot;
  assert.ok(snapshot);
  const sentenceIds = snapshot.sentences.map(sentence => sentence.id);
  assert.deepEqual(sentenceIds, fixture.sentences.map(sentence => sentence.id));
  assert.equal(snapshot.sentences[0].stress, '01010101');
  assert.equal(snapshot.sentences[3].syllables, 32);
  const rows = page.getByRole('list', { name: 'Measured sentences' }).locator(':scope > li');
  assert.deepEqual(await rows.locator('[data-cadence-sentence-id]').evaluateAll(nodes =>
    nodes.map(node => node.dataset.cadenceSentenceId)), sentenceIds);
  const view = measuredPanel.locator('.pm-cad-view');
  const head = view.locator('.pm-cad-head');
  assert.equal(await view.evaluate(node => getComputedStyle(node).padding), '14px', 'Measured card uses the approved content inset');
  const syllables = snapshot.sentences.reduce((count, sentence) => count + sentence.syllables, 0);
  assert.equal(await head.locator('p').innerText(), '7 sentences · ' + syllables + ' syllables · 57 words');
  const key = page.locator('.pm-cad-key');
  assert.equal(await key.evaluate(node => node.open), true);
  for (const overlay of ['Sags', 'Pileups', 'Breaths', 'Twins']) {
    assert.equal(await key.getByRole('checkbox', { name: overlay, exact: true }).isChecked(), true);
  }
  const unknown = page.getByRole('button', { name: 'Say how Quillaby’s is stressed', exact: true });
  const wordId = await unknown.getAttribute('data-cadence-word');
  assert.equal(wordId, 'F1:S4/7');
  const unknownBeats = rows.nth(3).locator('.is-unknown .pm-cad-b .bq');
  assert.deepEqual(await unknownBeats.allTextContents(), ['?', '?', '?']);
  assert.equal(measureCalls(), 1);
  if (id === 3) {
    await measuredTab.focus();
    await measuredTab.press('ArrowRight');
    await page.getByRole('tabpanel', { name: 'Analysis', exact: true }).waitFor();
    assert.equal(await analysisTab.evaluate(node => node === document.activeElement), true);
    assert.equal(await rows.count(), 0, 'Measured sentences leave the accessible tree on Analysis');
    await analysisTab.press('ArrowLeft');
    await page.getByRole('tabpanel', { name: 'Measured', exact: true }).waitFor();
    assert.equal(await measuredTab.evaluate(node => node === document.activeElement), true);
    assert.equal(await rows.count(), 7);
    assert.equal(measureCalls(), 1);
    assert.equal(host.requests.filter(message => message.type === 'cadence_listen_run').length, 0);
    return result([[page.locator('.app-header'), view]], {
      source: sourceLabel, sentenceIds, syllables, unknown: wordId,
      keyboardTabOrder: ['Measured', 'Analysis', 'Measured'], estimateExpanded: false
    });
  }

  await key.locator('summary').click();
  assert.equal(await key.evaluate(node => node.open), false);
  await unknown.focus();
  await unknown.press('Enter');
  const sheet = rows.nth(3).getByRole('group', { name: 'How Quillaby is stressed' });
  await sheet.waitFor();
  const beats = sheet.locator('.pm-cad-syl');
  assert.deepEqual(await beats.allTextContents(), ['stressed', 'weak', 'weak']);
  assert.equal(await beats.first().evaluate(node => node === document.activeElement && node.matches(':focus-visible')), true);
  const activeWord = view.locator('[data-cadence-word][aria-current="true"]');
  assert.equal(await activeWord.count(), 1);
  assert.equal(await activeWord.getAttribute('data-cadence-word'), wordId);
  const outline = await activeWord.evaluate(el => {
    const style = getComputedStyle(el);
    return { color: style.outlineColor, style: style.outlineStyle, width: style.outlineWidth, offset: style.outlineOffset };
  });
  const focusRGB = fixture.themes[theme]['--vscode-focusBorder'].slice(1).match(/../g).map(value => parseInt(value, 16));
  assert.deepEqual(outline, { color: 'rgb(' + focusRGB.join(', ') + ')', style: 'solid', width: '2px', offset: '1px' });
  const regions = [[metrics, resultTabs], [view, key], [rows.nth(2), rows.nth(4)]];
  const facts = { sentenceIds, displayedIds: sentenceIds.slice(2, 5), word: wordId, baseWord: 'Quillaby' };
  if (id === 4) {
    return { ...result(regions, { ...facts, editStress: '100', markedWord: wordId, outline }), afterCapture: async () => {
      await beats.first().press('Escape');
      await sheet.waitFor({ state: 'detached' });
      assert.equal(await activeWord.count(), 0);
      assert.equal(await unknown.evaluate(el => el === document.activeElement), true);
      return { editMarkerClearedOnClose: true };
    } };
  }

  await sheet.getByRole('button', { name: 'Save for this project' }).click();
  const names = page.locator('.pm-cad-names');
  await names.getByText('Pronunciations in this project (1)', { exact: true }).waitFor();
  await sheet.waitFor({ state: 'detached' });
  assert.equal(await activeWord.count(), 0);
  const projectWord = rows.nth(3).locator('.is-project').filter({ has: page.locator('[data-cadence-word="F1:S4/7"]') });
  assert.equal(await projectWord.locator('[data-cadence-word]').innerText(), 'Quillaby’s');
  assert.deepEqual(await projectWord.locator('.pm-cad-b i').evaluateAll(nodes => nodes.map(node => node.className)), ['b1', 'b0', 'b0']);
  assert.equal(await projectWord.locator('[data-cadence-word]').evaluate(node => node === document.activeElement), true);
  assert.equal(await names.evaluate(node => node.open), true);
  assert.equal(await names.locator('[data-cadence-entry]').getAttribute('data-word'), 'Quillaby');
  assert.equal(await page.locator('.pm-cad-note').count(), 0);
  const saved = host.replies.find(message => message.type === 'cadence_action_result' && message.payload.status === 'saved');
  const savedSentence = saved.payload.snapshot.sentences[3];
  const savedPileups = savedSentence.pileups.map(boundary => ({
    left: fixture.passage.slice(boundary.leftStart, boundary.leftEnd),
    right: fixture.passage.slice(boundary.rightStart, boundary.rightEnd),
    consonants: boundary.consonants
  }));
  assert.deepEqual(savedPileups, [
    { left: 'cramped', right: 'script', consonants: 6 },
    { left: 'wax', right: 'had', consonants: 3 },
    { left: 'had', right: 'cracked', consonants: 3 }
  ]);
  return result([...regions, [names, view]], { ...facts, savedStress: '100', savedPileups, focusRestoredToProjectWord: true, editMarkerClearedOnSave: true });
}

module.exports = { prepareMeasuredScene };
