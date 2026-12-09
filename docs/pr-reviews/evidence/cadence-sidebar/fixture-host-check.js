// Exercise the fixture through its production message routes without opening a browser.
// Optionally pass the extracted VSIX's extension/resources directory.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { buildHost, readFixture } = require('./sidebar-harness');

async function main() {
  const resourcesDir = path.resolve(process.argv[2] ?? 'apps/vscode-extension/resources');
  const dictionary = path.join(resourcesDir, 'cadence/pronunciations.v2.tsv.gz');
  const fixture = await readFixture();
  const out = await fs.mkdtemp(path.join(os.tmpdir(), 'cadence-host-check-'));
  const hosts = [];
  let networkCalls = 0;
  const fetch = global.fetch;
  global.fetch = async () => { networkCalls++; throw new Error('The fixture attempted a network request'); };
  try {
    const { createHost } = await buildHost(out);
    const make = scene => {
      const host = createHost(fixture.passage, dictionary, async () => {}, { fixture, resourcesDir, scene });
      hosts.push(host);
      return host;
    };
    let serial = 0;
    const request = async (host, type, data) => {
      const requestId = String(++serial);
      await host.dispatch({ type, timestamp: Date.now(), source: 'webview.metrics', payload: { requestId, ...data } });
      const reply = host.replies.filter(msg => msg.payload.requestId === requestId).at(-1);
      assert.ok(reply, 'Missing response to ' + type);
      return reply.payload;
    };
    const short = make(9);
    const measure = (host, source = 'selection') => request(host, 'cadence_measure', { source });
    const gate = measure(short);
    assert.equal(short.dictionaryLoads, 0); // the loader enters its first microtask after capture
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(short.dictionaryLoads, 1);
    assert.equal(short.replies.length, 0);
    short.releaseDictionary();
    const { snapshot } = await gate;
    assert.equal(snapshot.source.words, 57);
    assert.equal(snapshot.sentences.length, 7);
    const snapshotId = snapshot.id;
    const plan = () => request(short, 'cadence_listen_plan', { snapshotId });
    const run = async offer => request(short, 'cadence_listen_run', { snapshotId, planKey: offer.planKey, runId: 'run-' + serial });
    short.holdPlan();
    const pending = plan();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(short.replies.some(msg => msg.type === 'cadence_listen_estimate'), false);
    short.releasePlan();
    const first = await pending;
    assert.equal(first.status, 'ready');
    assert.equal(short.providerCalls, 0);
    const reading = (await run(first)).reading;
    assert.equal(reading.claims.length, 4);
    assert.equal(reading.claims[2].line.stress, '011001');
    assert.equal(reading.dropped, 0);
    short.setResponse('eight');
    const eight = (await run(await plan())).reading;
    assert.equal(eight.claims.length, 8);
    assert.equal(eight.claims.filter(claim => claim.stance === 'serves').length, 5);
    assert.equal(eight.dropped, 0);
    short.setResponse('cutoff');
    const cut = (await run(await plan())).reading;
    assert.equal(cut.cutoff, true);
    assert.equal(cut.completeClaims, 2);
    assert.equal(cut.claims.length, 2);
    short.setResponse('empty');
    assert.equal((await run(await plan())).reading.claims.length, 0);
    for (const [mode, reason] of [['failure', 'provider'], ['cutoffEmpty', 'cutoffEmpty'], ['unreadable', 'unreadable']]) {
      short.setResponse(mode);
      assert.equal((await run(await plan())).reason, reason);
    }
    const calls = short.providerCalls;
    const stale = await plan();
    short.setPrice(undefined);
    assert.equal((await run(stale)).status, 'priceChanged');
    assert.equal((await plan()).usd, undefined);
    short.setCredentials(false);
    assert.equal((await plan()).reason, 'noKey');
    assert.equal(short.providerCalls, calls);
    assert.equal((await request(short, 'cadence_copy', { snapshotId })).status, 'copied');
    assert.match(short.copiedText, /F1:S4/);
    short.setPassage(fixture.passage + '\n' + fixture.sentences[0].text);
    assert.equal((await request(short, 'cadence_show_sentence', { snapshotId, sentenceId: 'F1:S1' })).reason, 'changed');
    const oversized = make(6);
    const refusal = await measure(oversized, 'file');
    assert.equal(refusal.source.words, 14200);
    assert.equal(refusal.reason, 'tooLong');
    assert.equal(oversized.dictionaryLoads, 0);
    const long = make(14);
    long.releaseDictionary();
    const chapter = (await measure(long)).snapshot;
    assert.equal(chapter.source.words, 4300);
    assert.equal((await request(long, 'cadence_listen_plan', { snapshotId: chapter.id })).reason, 'tooLong');
    assert.equal(long.providerCalls, 0);
    assert.equal(networkCalls, 0);
    console.log(JSON.stringify({ sourceWords: snapshot.source.words, sourceSentences: snapshot.sentences.length,
      priceUsd: first.usd, claims: reading.claims.length, many: eight.claims.length, cutoff: cut.completeClaims,
      providerCalls: calls, networkCalls, oversizeBytes: refusal.source.bytes, longWords: chapter.source.words }));
  } finally {
    for (const host of hosts) { host.dispose(); }
    global.fetch = fetch;
    await fs.rm(out, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
