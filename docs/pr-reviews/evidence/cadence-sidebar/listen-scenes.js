const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

const model = 'Claude Sonnet 5';
const resultRegion = page => page.getByRole('region', { name: 'Cadence reading', exact: true });
const listenRegion = page => page.getByRole('region', { name: 'Listen', exact: true });
const latest = (host, type) => host.replies.findLast(message => message.type === type)?.payload;

async function providerStarted(host) {
  const deadline = Date.now() + 10000;
  while (host.providerCalls === 0 && Date.now() < deadline) { await delay(15); }
  assert.equal(host.providerCalls, 1, 'One call reached the recorded provider');
}

async function readyPrice(region, host) {
  const button = region.getByRole('button', { name: /^Start reading\. / });
  await button.waitFor();
  const estimate = latest(host, 'cadence_listen_estimate');
  assert.equal(estimate.status, 'ready');
  assert.ok(estimate.usd > 0);
  assert.equal(estimate.model, 'anthropic/claude-sonnet-5');
  assert.equal(await button.isEnabled(), true);
  const display = await region.locator('.pm-ps-estimate-line').innerText();
  assert.equal(display, `≈ $${estimate.usd.toFixed(2)} · 1 call`);
  const accessible = await button.getAttribute('aria-label');
  assert.equal(accessible, `Start reading. About ${Math.round(estimate.usd * 100)} cents, one call to ${model}.`);
  return { button, display, accessible };
}

async function checkClaims(page, host, count) {
  const region = resultRegion(page);
  await region.getByRole('heading', { name: count ? `${count} claims` : 'No claims', exact: true }).waitFor();
  const result = latest(host, 'cadence_listen_result');
  assert.equal(result.status, 'read');
  assert.equal(result.reading.claims.length, count);
  const { reading } = result;
  const cards = region.locator('.pm-cad-claim');
  assert.equal(await cards.count(), count);
  assert.equal(await region.getByText(/\$[\d.]+/).count(), 0, 'No billed cost appears on a reading');
  const stances = [];
  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    const claim = reading.claims[i];
    const who = claim.who.replace(/\p{L}/u, letter => letter.toUpperCase());
    const heading = /[.!?]$/.test(who) ? who : who + '.';
    const moment = card.locator('.pm-cad-moment');
    assert.equal(await moment.locator('b').innerText(), heading);
    assert.equal(await moment.innerText(), heading + ' ' + claim.moment);
    assert.equal(await card.locator('.pm-cad-measure').innerText(), claim.evidence);
    assert.equal(await card.locator('.pm-cad-reading').innerText(), claim.reading);
    assert.deepEqual(await card.locator('.pm-cad-chips button').allTextContents(), claim.sentences.map(id => id.split(':')[1]));
    const serves = claim.stance === 'serves';
    assert.equal(await card.locator('.pm-cad-claim-show').innerText(), serves ? 'Serves the moment' : 'Works against the moment');
    const { edge, diamond, ring } = await card.evaluate(node => {
      const mark = getComputedStyle(node.querySelector('.pm-cad-stance-mark'));
      return { edge: getComputedStyle(node).borderLeftStyle, diamond: mark.transform, ring: mark.borderLeftWidth };
    });
    assert.equal(edge, serves ? 'solid' : 'dashed');
    assert.notEqual(diamond, 'none');
    assert.equal(parseFloat(ring) > 0, !serves);
    stances.push(claim.stance);
  }
  return { region, reading, stances };
}

/** Each region is a locator inside the compiled sidebar. Only the editor and provider fixtures are controlled. */
async function prepareListenScene(id, { page, host }) {
  assert.ok(id >= 7 && id <= 14);
  host.releaseDictionary();
  await page.getByRole('button', { name: 'Measure', exact: true }).click();
  await page.getByRole('button', { name: 'Measure again', exact: true }).waitFor();
  const sourceActions = page.locator('.pm-cad-source-actions');
  const disclosure = sourceActions.getByRole('button', { name: 'Listen', exact: true });
  const regionsTabs = page.getByRole('tablist', { name: 'Cadence results' });
  const measuredTab = regionsTabs.getByRole('tab', { name: 'Measured', exact: true });
  const analysisTab = regionsTabs.getByRole('tab', { name: 'Analysis', exact: true });
  const metrics = page.getByRole('heading', { name: 'Prose Metrics', exact: true });
  const region = listenRegion(page);
  const togglePrice = async (open, key = 'Enter') => {
    const previousCalls = host.providerCalls;
    const previousRequests = host.requests.filter(message => message.type === 'cadence_listen_run').length;
    assert.equal(await disclosure.getAttribute('aria-expanded'), String(!open));
    await disclosure.focus();
    await disclosure.press(key);
    await region.waitFor({ state: open ? 'visible' : 'hidden' });
    assert.equal(await disclosure.getAttribute('aria-expanded'), String(open));
    assert.equal(host.providerCalls, previousCalls);
    assert.equal(host.requests.filter(message => message.type === 'cadence_listen_run').length, previousRequests);
  };
  assert.equal(await measuredTab.getAttribute('aria-selected'), 'true');
  await togglePrice(true);
  const modelPicker = region.getByRole('button', { name: /Browse cadence model \(listen\) options/ });
  await region.waitFor();
  const drawing = latest(host, 'cadence_measure_result').snapshot;
  const facts = { sentences: drawing.sentences.length, words: drawing.source.words, paidRequestsOnDisclosure: 0 };
  assert.equal(host.providerCalls, 0, 'Free measurement and pricing have no provider call');
  if (id === 14) {
    const reason = 'Listen reads a passage of up to about 1,500 words. This one is about 4,300. Measured covers the whole passage. Select a shorter passage to hear a reading.';
    await region.getByText(reason, { exact: true }).waitFor();
    assert.equal(drawing.source.words, 4300);
    assert.equal(await modelPicker.isEnabled(), true);
    const blocked = region.getByRole('button', { name: 'Start reading', exact: true });
    assert.equal(await blocked.getAttribute('aria-disabled'), 'true');
    assert.equal(await blocked.evaluate(node => document.getElementById(node.getAttribute('aria-describedby')).textContent), reason);
    await blocked.focus();
    await blocked.press('Enter');
    assert.equal(host.requests.some(message => message.type === 'cadence_listen_run'), false);
    assert.equal(await page.getByRole('button', { name: 'Copy the measures as text' }).isEnabled(), true);
    return { regions: [[metrics, regionsTabs]], facts: { ...facts, providerCalls: host.providerCalls, refusal: latest(host, 'cadence_listen_estimate').reason } };
  }
  assert.equal(drawing.sentences.length, 7);
  assert.equal(drawing.source.words, 57);
  const { button, display, accessible } = await readyPrice(region, host);
  await region.getByText('Sends the passage and its measures: 7 sentences, 57 words.', { exact: true }).waitFor();
  if (id === 7) {
    const picker = region.getByRole('button', { name: 'Browse cadence model (listen) options. Current model: Claude Sonnet 5', exact: true });
    await picker.waitFor();
    assert.equal(await picker.innerText(), model);
    const clipped = await picker.locator('.model-selector-current').evaluate(label => label.scrollWidth > label.clientWidth + 1);
    assert.equal(clipped, false, 'The effective model fits the narrow sidebar trigger');
    await togglePrice(false, 'Space');
    await togglePrice(true);
    await readyPrice(region, host);
    return { regions: [[metrics, regionsTabs]], facts: { ...facts, display, accessible, estimateExpanded: true, providerCalls: host.providerCalls } };
  }
  await button.focus();
  await button.press('Enter');
  await providerStarted(host);
  if (id === 8) {
    await region.getByText('Listening…', { exact: true }).waitFor();
    const stop = region.getByRole('button', { name: 'Stop', exact: true });
    assert.equal(await stop.isEnabled(), true);
    assert.equal(await modelPicker.isDisabled(), true);
    assert.equal(await page.getByRole('button', { name: 'Measure again' }).getAttribute('aria-disabled'), 'true');
    assert.equal(await page.getByRole('button', { name: 'Copy the measures as text' }).isEnabled(), true);
    return { regions: [[metrics, regionsTabs]], facts: { ...facts, providerCalls: host.providerCalls, progress: 'Listening…', canStop: true }, afterCapture: async () => {
      await stop.click();
      host.releaseRun();
      await region.getByText('Stopped. Nothing was read. The call may still be charged.', { exact: true }).waitFor();
      assert.equal(await resultRegion(page).count(), 0);
      assert.equal(latest(host, 'cadence_listen_result').status, 'stopped');
      return { stopped: true, providerCalls: host.providerCalls };
    } };
  }
  if (id === 12) {
    const alert = region.getByRole('alert');
    await alert.waitFor();
    assert.equal(await alert.innerText(), 'The reading didn’t come back: the provider returned an error. Nothing is shown, and the call may still be charged.');
    const retry = await readyPrice(region, host);
    assert.equal(await modelPicker.isEnabled(), true);
    assert.ok((await retry.button.getAttribute('class')).includes('btn-primary'));
    assert.equal(await resultRegion(page).count(), 0);
    return { regions: [[metrics, regionsTabs]], facts: { ...facts, providerCalls: host.providerCalls, retryPrice: retry.display, failure: latest(host, 'cadence_listen_result').reason } };
  }
  const count = { 9: 4, 10: 0, 11: 8, 13: 2 }[id];
  const { region: readingRegion, reading, stances } = await checkClaims(page, host, count);
  assert.equal(await analysisTab.getAttribute('aria-selected'), 'true');
  assert.equal(await disclosure.getAttribute('aria-expanded'), 'false');
  await togglePrice(true);
  await readyPrice(region, host);
  assert.equal(await modelPicker.isEnabled(), true);
  await togglePrice(false);
  Object.assign(facts, { providerCalls: host.providerCalls, claims: count, stances, dropped: reading.dropped });
  if (id === 10) {
    await readingRegion.getByText('The reading found no place in this passage where the rhythm stands out, for the moment or against it. That is a common answer: most sentences are simply sentences.').waitFor();
    assert.equal(await region.getByRole('alert').count(), 0);
    return { regions: [[metrics, readingRegion]], facts };
  }
  if (id === 11) {
    const tabs = readingRegion.getByRole('tablist', { name: 'Show claims' });
    assert.deepEqual(await tabs.getByRole('tab').allTextContents(), ['All 8', 'Serves 5', 'Works against 3']);
    await tabs.getByRole('tab', { name: 'Works against 3' }).click();
    assert.equal(await readingRegion.locator('.pm-cad-claim').count(), 3);
    await tabs.getByRole('tab', { name: 'All 8' }).click();
    await readingRegion.locator('.pm-cad-claim').nth(7).waitFor();
    return { regions: [[regionsTabs, readingRegion]], facts: { ...facts, filteredAgainst: 3 } };
  }
  if (id === 13) {
    assert.equal(reading.cutoff, true);
    assert.equal(reading.completeClaims, 2);
    await readingRegion.getByText('The reply was cut off at its length limit. 2 claims were read whole. Anything after them is missing.').waitFor();
    return { regions: [[regionsTabs, readingRegion]], facts: { ...facts, cutoff: true, completeClaims: reading.completeClaims } };
  }
  const third = readingRegion.getByRole('button', { name: 'Works against the moment, claim 3' });
  await third.focus();
  await third.press('Enter');
  assert.equal(await analysisTab.getAttribute('aria-selected'), 'true');
  const thirdCard = readingRegion.locator('.pm-cad-claim.is-lit');
  const line = reading.claims[2].line;
  assert.equal(line.text, 'Her name was on the front.');
  const beats = await thirdCard.locator('.pm-cad-suggest .pm-cad-line .pm-cad-b i').evaluateAll(nodes => nodes.map(node => node.className.slice(1)).join(''));
  assert.equal(beats, line.stress);
  assert.equal(beats, '011001');
  await thirdCard.getByRole('button', { name: 'S5', exact: true }).press('Enter');
  const measured = page.getByRole('tabpanel', { name: 'Measured', exact: true });
  await measured.waitFor();
  const lit = measured.locator('.pm-cad-s.is-lit');
  assert.equal(await lit.count(), 1);
  assert.equal(await lit.locator('[data-cadence-sentence-id]').getAttribute('data-cadence-sentence-id'), 'F1:S5');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cadenceSentenceId), 'F1:S5');
  await lit.getByRole('button', { name: 'works against · claim 3' }).press('Enter');
  assert.equal(await third.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cadenceClaim), '3');
  assert.equal(await analysisTab.getAttribute('aria-selected'), 'true');
  assert.equal(host.providerCalls, 1);
  return { regions: [[metrics, readingRegion]], facts: { ...facts, litSentence: 'F1:S5', litClaim: 3, suggestedStress: beats } };
}

module.exports = { prepareListenScene };
