const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const claims = page => page.getByRole('list', { name: 'Reading claims' });
const sentences = page => page.getByRole('list', { name: 'Measured sentences' });
const quote = page => page.getByRole('region', { name: 'Listen', exact: true });
const disclosure = page => button(page, 'Listen');
const startReading = page => button(quote(page), /^Start reading\./);
const resultTab = (page, name) => page.getByRole('tablist', { name: 'Cadence results' }).getByRole('tab', { name, exact: true });
const sheet = page => page.getByRole('group', { name: /^How .* is stressed$/ });
const count = (host, type) => host.requests.filter(message => message.type === type).length;

async function focused(locator) {
  assert.ok(await locator.evaluate(node => node === document.activeElement), 'Unexpected keyboard focus on ' + await locator.textContent());
}

async function description(locator) {
  return locator.evaluate(node => (node.getAttribute('aria-describedby') || '').split(/\s+/)
    .map(id => document.getElementById(id)?.textContent || '').join(' '));
}

async function unavailable(locator, explanation) {
  await locator.focus();
  await focused(locator);
  assert.equal(await locator.getAttribute('aria-disabled'), 'true');
  assert.match(await description(locator), explanation);
  await locator.press('Enter');
}

async function tab(page, host, name) {
  const action = resultTab(page, name);
  const before = [host.providerCalls, count(host, 'cadence_listen_run')];
  await action.press('Enter');
  await page.getByRole('tabpanel', { name, exact: true }).waitFor();
  assert.equal(await action.getAttribute('aria-selected'), 'true');
  assert.deepEqual([host.providerCalls, count(host, 'cadence_listen_run')], before, 'A result tab dispatched a reading');
}

async function openQuote(page, host) {
  const before = [host.providerCalls, count(host, 'cadence_listen_run')];
  const opener = disclosure(page);
  if (await opener.getAttribute('aria-expanded') !== 'true') { await opener.press('Enter'); }
  await quote(page).waitFor();
  assert.equal(await opener.getAttribute('aria-expanded'), 'true');
  assert.deepEqual([host.providerCalls, count(host, 'cadence_listen_run')], before, 'Opening the price dispatched a reading');
}

async function measure(page, host, again = false) {
  await button(page, again ? 'Measure again' : 'Measure').press('Enter');
  host.releaseDictionary();
  await sentences(page).waitFor();
  await page.locator('[data-cadence-measure][aria-disabled="false"]').waitFor();
  assert.equal(await resultTab(page, 'Measured').getAttribute('aria-selected'), 'true');
}

async function open(ctx, width, theme, scene, check) {
  const side = await ctx.openSidebar(ctx.browser, ctx.fixture, ctx.createHost, { bundle: ctx.bundle, width, theme, scene });
  try {
    const result = await check(side, ctx.fixture);
    assert.deepEqual(side.errors, []);
    return result;
  } catch (error) {
    throw new Error(`${width}px ${theme}, ${check.name}: ${error.message}`, { cause: error });
  } finally {
    await side.close();
  }
}

async function observeAnnouncements(page) {
  await page.evaluate(() => {
    const region = document.querySelector('.pm-cad-panel [role="status"][aria-atomic="true"]');
    if (!region) { throw new Error('Missing atomic announcement region'); }
    window.cadenceAnnouncements = [];
    new MutationObserver(() => {
      if (region.textContent) { window.cadenceAnnouncements.push(region.textContent); }
    }).observe(region, { subtree: true, childList: true, characterData: true });
  });
}

async function statusOnce(page, text) {
  await page.locator('.pm-cad-panel [role="status"][aria-atomic="true"]').filter({ hasText: text }).waitFor({ state: 'attached' });
  assert.equal(await page.evaluate(value => window.cadenceAnnouncements.filter(s => s === value).length, text), 1, text);
}

async function markStyles(page) {
  const facts = await sentences(page).evaluate(list => {
    const style = selector => getComputedStyle(list.querySelector(selector));
    const pileups = [...list.querySelectorAll('.pm-cad-tie')].map(tie => ({
      count: parseInt(tie.title, 10), heavy: tie.classList.contains('heavy'), width: parseFloat(getComputedStyle(tie).borderBottomWidth)
    }));
    return {
      filled: style('.b1').backgroundColor, ring: style('.b2').borderStyle, ringFill: style('.b2').backgroundColor,
      filledWidth: parseFloat(style('.b1').width), weakWidth: parseFloat(style('.b0').width),
      unknown: style('.bq').borderStyle, unknownText: list.querySelector('.bq').textContent,
      twin: style('.is-twin').borderLeftStyle, sag: style('.in-sag').borderBottomColor,
      breath: getComputedStyle(list.querySelector('.breath-end .pm-cad-b'), '::after').borderRightStyle,
      hiddenBeats: [...list.querySelectorAll('.pm-cad-w .pm-cad-b')].every(node => node.getAttribute('aria-hidden') === 'true'), pileups
    };
  });
  assert.notEqual(facts.filled, 'rgba(0, 0, 0, 0)');
  assert.equal(facts.ring, 'solid');
  assert.equal(facts.ringFill, 'rgba(0, 0, 0, 0)');
  assert.ok(facts.weakWidth > 0 && facts.weakWidth < facts.filledWidth);
  assert.equal(facts.unknown, 'dashed');
  assert.equal(facts.unknownText, '?');
  assert.equal(facts.twin, 'double');
  assert.notEqual(facts.sag, 'rgba(0, 0, 0, 0)');
  assert.equal(facts.breath, 'solid');
  assert.ok(facts.hiddenBeats);
  for (const tie of facts.pileups) { assert.equal(tie.heavy, tie.count >= 5); }
  assert.ok(facts.pileups.some(tie => tie.heavy));
  assert.ok(Math.max(...facts.pileups.filter(tie => !tie.heavy).map(tie => tie.width), 0) < facts.pileups.find(tie => tie.heavy).width);
  return facts;
}

async function claimKeyboard({ page, host }, { passage }) {
  await measure(page, host);
  const marks = await markStyles(page);
  const idsInList = sentences(page).getByRole('button', { name: /^S\d+$/ });
  const firstSentence = idsInList.first();
  assert.equal(await idsInList.evaluateAll(nodes => nodes.filter(n => n.tabIndex === 0).length), 1);
  await firstSentence.press('End');
  await focused(idsInList.last());
  await page.keyboard.press('Home');
  await focused(firstSentence);
  await page.keyboard.press('ArrowDown');
  await focused(idsInList.nth(1));
  await page.keyboard.press('ArrowUp');
  await focused(firstSentence);
  const fourth = button(sentences(page), 'S4');
  const accessibleText = await description(fourth);
  await fourth.press('Space');
  const detail = sentences(page).getByRole('listitem').filter({ has: button(page, 'S4') }).locator('.pm-cad-details');
  for (const fact of [/Quillaby’s, 3 syllables, stress not known/, /Ends stressed/, /Sag:/, /Pileup:/, /Breath:/]) {
    assert.match(accessibleText, fact);
    assert.match(await detail.innerText(), fact);
  }
  await fourth.press('Enter');
  await detail.waitFor({ state: 'hidden' });
  await page.keyboard.press('Tab');
  await focused(button(sentences(page), 'Say how Quillaby’s is stressed'));
  const [measureBox, listenBox] = await Promise.all([button(page, 'Measure again').boundingBox(), disclosure(page).boundingBox()]);
  assert.ok(measureBox && listenBox && Math.abs(measureBox.y - listenBox.y) <= 2 && measureBox.x + measureBox.width <= listenBox.x,
    'Measure and Listen must share one row with Measure first');
  await openQuote(page, host);
  await startReading(page).waitFor();
  await disclosure(page).press('Space');
  await quote(page).waitFor({ state: 'hidden' });
  assert.equal(await disclosure(page).getAttribute('aria-expanded'), 'false');
  await tab(page, host, 'Analysis');
  assert.equal(await sentences(page).count(), 0);
  await tab(page, host, 'Measured');
  await tab(page, host, 'Analysis');

  // A and B contain the same words and complete sentences, in different order.
  // The live source well follows B while the pending paid request still belongs to A.
  const snapshot = host.replies.findLast(message => message.type === 'cadence_measure_result').payload.snapshot;
  const a = snapshot.source;
  const b = { fileName: 'second-draft.md', startLine: 73 };
  const [first, second, ...rest] = passage.split('\n');
  const otherPassage = [second, first, ...rest].join('\n');
  assert.notEqual(otherPassage, passage);
  host.setPassage(otherPassage, b);
  const liveLabel = `${b.fileName} · lines 73–79 · ${a.words} words selected`;
  await page.locator('.pm-cad-source-line').filter({ hasText: liveLabel }).waitFor();
  const preview = host.replies.findLast(message => message.type === 'cadence_source').payload.preview;
  assert.equal(preview.fileName, b.fileName);
  assert.equal(preview.words, a.words);
  assert.equal(preview.bytes, a.bytes);
  await openQuote(page, host);
  const sourceDescription = `Measured source: ${a.fileName} · lines ${a.startLine}–${a.endLine}`;
  await quote(page).getByText(sourceDescription, { exact: false }).waitFor();
  const costButton = startReading(page);
  const explains = await description(costButton);
  assert.ok(explains.includes(sourceDescription), 'The paid button does not identify its measured passage');
  assert.ok(explains.includes(`${snapshot.sentences.length} sentences, ${a.words} words`));
  assert.ok(!explains.includes(b.fileName));
  assert.match(await costButton.getAttribute('aria-label'), /^Start reading\. About .+, one call to /);
  assert.equal(await resultTab(page, 'Analysis').getAttribute('aria-selected'), 'true');
  assert.equal(host.lastProviderPassageHash, undefined);
  assert.equal(host.providerCalls, 0);
  assert.equal(count(host, 'cadence_listen_run'), 0);
  await observeAnnouncements(page);
  await startReading(page).press('Enter');
  const list = claims(page);
  const all = list.getByRole('button', { name: /the moment, claim \d+$/ });
  await list.waitFor();
  assert.equal(await resultTab(page, 'Analysis').getAttribute('aria-selected'), 'true');
  assert.equal(await disclosure(page).getAttribute('aria-expanded'), 'false');
  assert.equal(await sentences(page).count(), 0);
  await statusOnce(page, 'Reading complete. 8 claims.');
  const digest = value => createHash('sha256').update(value, 'utf8').digest('hex');
  assert.equal(host.providerCalls, 1);
  assert.equal(host.lastProviderPassageHash, digest(passage), 'Paid request did not contain the measured passage');
  assert.notEqual(host.lastProviderPassageHash, digest(otherPassage), 'Paid request contained the live preview');
  host.setPassage(passage, { fileName: a.fileName, startLine: a.startLine });
  assert.equal(await all.count(), 8);
  assert.deepEqual(await all.evaluateAll(nodes => nodes.map(n => n.tabIndex)), [0, -1, -1, -1, -1, -1, -1, -1]);
  await all.first().press('End');
  await focused(all.last());
  await page.keyboard.press('Home');
  await focused(all.first());
  await page.keyboard.press('ArrowDown');
  await focused(all.nth(1));
  await page.keyboard.press('ArrowUp');
  const claim = all.first();
  await focused(claim);
  const focus = await claim.evaluate(node => ({ outline: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth,
    color: getComputedStyle(node).outlineColor, visible: node.matches(':focus-visible') }));
  assert.ok(focus.visible && focus.outline !== 'none' && parseFloat(focus.width) > 0);
  const stances = await list.evaluate(el => ['serves', 'against'].map(stance => {
    const item = el.querySelector(`.pm-cad-claim.${stance}`);
    const mark = getComputedStyle(item.querySelector('.pm-cad-stance-mark'));
    return { name: item.querySelector('[aria-pressed]').textContent, edge: getComputedStyle(item).borderLeftStyle,
      transform: mark.transform, fill: mark.backgroundColor, border: mark.borderStyle };
  }));
  assert.match(stances[0].name, /Serves the moment/);
  assert.match(stances[1].name, /Works against the moment/);
  assert.deepEqual(stances.map(s => s.edge), ['solid', 'dashed']);
  assert.ok(stances.every(s => s.transform !== 'none'));
  assert.notEqual(stances[0].fill, stances[1].fill);
  assert.equal(stances[1].border, 'solid');

  const row = list.getByRole('listitem').first();
  const chips = row.getByRole('button', { name: /^S\d+$/ });
  const ids = await chips.allTextContents();
  assert.ok(ids.length);
  await claim.press('Enter');
  const announcement = `Claim 1. Showing ${ids.length === 1 ? 'sentence' : 'sentences'} ${ids.join(', ')}.`;
  await statusOnce(page, announcement);
  assert.equal(await claim.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Tab');
  await focused(chips.first());
  await page.keyboard.press('Enter');
  await focused(button(sentences(page), ids[0]));
  assert.equal(await resultTab(page, 'Measured').getAttribute('aria-selected'), 'true');
  assert.equal(await list.count(), 0);
  const back = sentences(page).getByRole('listitem').filter({ has: button(page, ids[0]) }).getByRole('button', { name: /claim 1$/ });
  await back.press('Enter');
  await focused(claim);
  assert.equal(await resultTab(page, 'Analysis').getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Space');
  assert.equal(await claim.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Space');
  assert.equal(await claim.getAttribute('aria-pressed'), 'true');

  await tab(page, host, 'Measured');
  const unknown = button(sentences(page), 'Say how Quillaby’s is stressed');
  await fourth.focus();
  await page.keyboard.press('Tab');
  await focused(unknown);
  await page.keyboard.press('Tab');
  const fourthRow = sentences(page).getByRole('listitem').filter({ has: button(page, 'S4') });
  await focused(fourthRow.getByRole('button', { name: /claim \d+$/ }).first());
  await page.keyboard.press('Shift+Tab');
  await focused(unknown);
  await page.keyboard.press('Enter');
  await sheet(page).waitFor();
  await page.keyboard.press('Escape');
  await sheet(page).waitFor({ state: 'hidden' });
  await focused(unknown);
  assert.ok(await sentences(page).locator('.is-lit').count() > 0, 'Closing the sheet also cleared the claim');
  await page.keyboard.press('Escape');
  assert.equal(await sentences(page).locator('.is-lit').count(), 0);
  await tab(page, host, 'Analysis');
  assert.equal(await claim.getAttribute('aria-pressed'), 'false');

  const filter = page.getByRole('tablist', { name: 'Show claims' });
  const against = filter.getByRole('tab', { name: /^Works against \d+$/ });
  await against.press('Enter');
  assert.equal(await against.getAttribute('aria-selected'), 'true');
  const filtered = await all.count();
  assert.ok(filtered > 0 && filtered < 8);
  assert.equal(await list.getByRole('button', { name: /^Serves the moment/ }).count(), 0);
  assert.equal(await all.evaluateAll(nodes => nodes.filter(n => n.tabIndex === 0).length), 1);
  await filter.getByRole('tab', { name: 'All 8' }).press('Space');
  await claim.press('Enter');

  await measure(page, host, true);
  await tab(page, host, 'Analysis');
  assert.equal(await row.getByRole('button', { name: /^S\d+$/ }).first().getAttribute('aria-disabled'), 'false');
  assert.equal(await claim.getAttribute('aria-pressed'), 'true', 'Same-text remeasurement lost its lit claim');
  await tab(page, host, 'Measured');
  await unknown.press('Enter');
  await button(sheet(page), 'Save for this project').press('Enter');
  await page.getByText('Pronunciation saved.', { exact: true }).waitFor();
  assert.equal(await sentences(page).getByRole('button', { name: /claim \d+$/ }).count(), 0);
  await tab(page, host, 'Analysis');
  const priorMeasurement = page.getByRole('region', { name: 'Cadence reading' }).getByText('Read from an earlier measurement of this text');
  await priorMeasurement.waitFor();
  await unavailable(chips.first(), /earlier measurement/);
  await unavailable(claim, /earlier measurement/);
  assert.equal(await resultTab(page, 'Analysis').getAttribute('aria-selected'), 'true');
  await tab(page, host, 'Measured');
  await button(page, 'Remove Quillaby').press('Enter');
  await page.getByText('Pronunciation removed.', { exact: true }).waitFor();
  await tab(page, host, 'Analysis');
  await priorMeasurement.waitFor({ state: 'hidden' });
  assert.equal(await chips.first().getAttribute('aria-disabled'), 'false');
  await chips.first().press('Enter');
  await focused(button(sentences(page), ids[0]));
  host.setPassage(passage + '\nAlice closed the letter.');
  await measure(page, host, true);
  assert.equal(await sentences(page).getByRole('button', { name: /claim \d+$/ }).count(), 0);
  await tab(page, host, 'Analysis');
  await list.getByRole('listitem').first().waitFor();
  const earlier = page.getByRole('region', { name: 'Cadence reading' }).getByText('Read from an earlier version of this text');
  await earlier.waitFor();
  await unavailable(chips.first(), /earlier version/);
  await unavailable(claim, /earlier version/);
  assert.equal(await claim.getAttribute('aria-pressed'), 'false');
  assert.equal(await resultTab(page, 'Analysis').getAttribute('aria-selected'), 'true');
  assert.equal(host.providerCalls, 1);
  assert.equal(count(host, 'cadence_listen_run'), 1);
  // Confirm the matching totals against a second real free scan only after the paid request is complete.
  host.setPassage(otherPassage, b);
  await measure(page, host, true);
  const other = host.replies.findLast(message => message.type === 'cadence_measure_result').payload.snapshot;
  assert.equal(other.source.fileName, b.fileName);
  assert.equal(other.source.startLine, b.startLine);
  assert.notEqual(other.id, snapshot.id);
  assert.deepEqual([other.source.words, other.sentences.length], [a.words, snapshot.sentences.length]);
  assert.equal(host.providerCalls, 1);
  return { marks, focus, stances, cited: ids, filtered, frozenConfirmation: {
    preview: liveLabel, measured: sourceDescription, words: a.words, sentences: snapshot.sentences.length,
    dispatchedMeasuredPassage: true
  }, callsBeforeStart: 0, sourceActionsOnOneRow: true, sameTextActive: true, earlierLinksDisabled: true, providerCalls: host.providerCalls };
}

async function billing({ page, host }) {
  host.setCredentials(false);
  await openQuote(page, host);
  await quote(page).getByText('Measure a passage first to see the price.').waitFor();
  assert.equal(await button(quote(page), /^Start reading/).count(), 0);
  assert.equal(count(host, 'cadence_measure'), 0);
  assert.equal(host.providerCalls, 0);
  await disclosure(page).press('Space');
  await quote(page).waitFor({ state: 'hidden' });
  await measure(page, host);
  await openQuote(page, host);
  const section = quote(page);
  await section.getByRole('alert').filter({ hasText: /Add an OpenRouter key/ }).waitFor();
  assert.equal(await section.getByRole('alert').count(), 1);
  await unavailable(button(section, 'Start reading'), /Add an OpenRouter key/);
  assert.equal(count(host, 'cadence_listen_run'), 0);
  host.setCredentials(true);
  host.setPrice(undefined);
  await measure(page, host, true);
  await section.getByText('No price is listed for this model.').waitFor();
  assert.match(await startReading(page).getAttribute('aria-label'), /No listed price, one call to/);
  assert.equal(host.providerCalls, 0);

  host.setPrice({ promptUsdPerToken: 0.000021, completionUsdPerToken: 0.000032 });
  await startReading(page).press('Enter');
  await section.getByText('The price changed. Check it, then start the reading.').waitFor();
  const newOffer = await startReading(page).getAttribute('aria-label');
  assert.doesNotMatch(newOffer, /No listed price/);
  assert.equal(host.providerCalls, 0, 'Out-of-date price incurred a provider call');
  assert.equal(count(host, 'cadence_listen_run'), 1);

  await observeAnnouncements(page);
  host.holdRun();
  await startReading(page).press('Space');
  await statusOnce(page, 'Listening.');
  const motion = await section.locator('.pm-ps-progress').evaluate(node => ({
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    animations: node.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length,
    name: getComputedStyle(node.querySelector('.pm-ps-bar-fill')).animationName
  }));
  assert.deepEqual(motion, { reduced: true, animations: 0, name: 'none' });
  const beforeMeasure = count(host, 'cadence_measure');
  await unavailable(button(page, 'Measure again'), /Wait for the reading, or Stop/);
  assert.equal(count(host, 'cadence_measure'), beforeMeasure);
  assert.equal(host.providerCalls, 1);
  await tab(page, host, 'Analysis');
  await tab(page, host, 'Measured');
  const unknown = button(sentences(page), 'Say how Quillaby’s is stressed');
  await unknown.press('Enter');
  await sheet(page).waitFor();
  const beforeSave = count(host, 'cadence_edit_pronunciation');
  await unavailable(button(sheet(page), 'Save for this project'), /Wait for the reading, or Stop/);
  assert.equal(count(host, 'cadence_edit_pronunciation'), beforeSave);
  assert.equal(host.rawList, undefined);
  await page.keyboard.press('Escape');
  await sheet(page).waitFor({ state: 'hidden' });
  await focused(unknown);
  await button(section, 'Stop').press('Enter');
  host.releaseRun();
  const stopped = 'Stopped. Nothing was read. The call may still be charged.';
  await section.getByText(stopped).waitFor();
  await statusOnce(page, stopped);
  assert.equal(count(host, 'cadence_listen_stop'), 1);
  assert.equal(await claims(page).count(), 0);
  assert.equal(host.providerCalls, 1);

  host.setResponse('cutoff');
  await startReading(page).press('Enter');
  await page.getByRole('region', { name: 'Cadence reading' }).getByText(/2 claims were read whole/).waitFor();
  assert.equal(await claims(page).getByRole('listitem').count(), 2);
  assert.equal(host.providerCalls, 2);
  assert.equal(await resultTab(page, 'Analysis').getAttribute('aria-selected'), 'true');
  await openQuote(page, host);
  host.setResponse('cutoffEmpty');
  await startReading(page).press('Enter');
  const failure = section.getByRole('alert');
  await failure.filter({ hasText: /cut off before a complete section or finding was returned/ }).waitFor();
  assert.match(await failure.textContent(), /provider may charge for this call/);
  assert.equal(await claims(page).count(), 0);
  assert.equal(host.providerCalls, 3);
  assert.equal(count(host, 'cadence_listen_run'), 4);
  return { missingKeyDispatched: false, unlistedPrice: true, repricedOffer: newOffer, callsOnPriceChange: 0,
    stoppedCalls: 1, completeClaimsOnCutoff: 2, emptyCutoffAlert: await failure.textContent(), motion, providerCalls: host.providerCalls };
}

async function workspaceEdits({ page, host }) {
  host.setWorkspace(false);
  await measure(page, host);
  const unknown = button(sentences(page), 'Say how Quillaby’s is stressed');
  await unknown.press('Enter');
  const save = button(sheet(page), 'Save for this project');
  await unavailable(save, /Open a folder/);
  await button(sheet(page), 'Cancel').press('Space');
  await sheet(page).waitFor({ state: 'hidden' });
  await focused(unknown);
  assert.equal(host.rawList, undefined);

  const values = { Rabbit: '1 0' };
  // Legal, distinct names with letters only. Include a dictionary word so its
  // detail control can replace an existing entry even at the 128-entry maximum.
  for (let i = 0; i < 127; i++) {
    const letters = String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26);
    values['Name' + letters] = '1';
  }
  host.setWorkspace(true);
  host.setRawList(values);
  await measure(page, host, true);
  await button(page, 'Edit Rabbit').waitFor();
  await unknown.press('Enter');
  await unavailable(save, /list is full \(128 words\)/);
  await page.keyboard.press('Escape');
  await sheet(page).waitFor({ state: 'hidden' });
  assert.equal(Object.keys(host.rawList).length, 128);

  const one = button(sentences(page), 'S1');
  await one.press('Enter');
  const row = sentences(page).getByRole('listitem').filter({ has: button(page, 'S1') });
  const picker = row.getByRole('combobox', { name: 'Change how a word is stressed' });
  assert.match(await description(one), /Rabbit, stressed, weak, from your pronunciation list/);
  assert.match(await row.locator('.pm-cad-details').innerText(), /Rabbit, stressed, weak, from your pronunciation list/);
  await picker.selectOption({ label: 'Rabbit' });
  await button(row, 'Edit pronunciation').press('Enter');
  const syllable = button(sheet(page), /^Syllable 1 of 2: stressed/);
  await focused(syllable);
  await syllable.press('Space');
  await save.press('Enter');
  await page.getByText('Pronunciation saved.', { exact: true }).waitFor();
  await focused(row.locator('[data-cadence-word]').filter({ hasText: /^Rabbit$/ }));
  assert.equal(host.rawList.Rabbit, '2 0');
  assert.equal(Object.keys(host.rawList).length, 128);
  await button(page, 'Remove Rabbit').press('Space');
  await page.getByText('Pronunciation removed.', { exact: true }).waitFor();
  assert.equal(host.rawList.Rabbit, undefined);
  assert.equal(Object.keys(host.rawList).length, 127);

  await button(page, 'Copy the measures as text').press('Enter');
  await page.getByText('Measures copied.', { exact: true }).waitFor();
  const measured = host.replies.filter(m => m.type === 'cadence_action_result' && m.payload.status === 'removed').at(-1).payload.snapshot;
  for (const sentence of measured.sentences) {
    assert.ok(host.copiedText.includes(`${sentence.id} · stress 1–${sentence.stress.length}: ${sentence.stress}`), `Missing clipboard stress for ${sentence.id}`);
  }
  assert.equal(host.providerCalls, 0);
  return { missingWorkspaceBlocked: true, fullListBlocked: true, existingWordEdited: 'Rabbit', countAfterRemoval: 127,
    copiedSentences: measured.sentences.length, providerCalls: host.providerCalls };
}

async function checkSupplemental(ctx) {
  const results = [];
  for (const width of [300, 440]) {
    for (const theme of ['dark', 'light']) {
      results.push({ width, theme,
        claims: await open(ctx, width, theme, 11, claimKeyboard),
        billing: await open(ctx, width, theme, 7, billing),
        workspace: await open(ctx, width, theme, 3, workspaceEdits) });
    }
  }
  return results;
}

module.exports = { checkSupplemental };
