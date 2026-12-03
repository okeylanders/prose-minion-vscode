import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { CadenceRoute } from '@/application/handlers/domain/CadenceRoute';
import { MessageRouter } from '@/application/handlers/MessageRouter';
import { CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
import { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { PromptLoader } from '@/tools/shared/prompts';
import type { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { CadenceListenService } from '@services/cadenceListen/CadenceListenService';
import { CadenceService } from '@services/measurement/CadenceService';
import {
  MessageType, type ExtensionToWebviewMessage, type WebviewToExtensionMessage,
  type CadenceListenEstimatePayload, type CadenceListenRunPayload
} from '@messages';

const { CADENCE_MEASURE, CADENCE_MEASURE_RESULT, CADENCE_LISTEN_PLAN, CADENCE_LISTEN_ESTIMATE,
  CADENCE_LISTEN_RUN, CADENCE_LISTEN_STOP, CADENCE_LISTEN_RESULT } = MessageType;
const emptyReading = '===CADENCE_LISTEN_V1===\n{"version":1,"claims":[]}\n===END_CADENCE_LISTEN_V1===';

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(done => { release = done; });
  return { promise, release };
}

function setup(projectPronunciations?: Record<string, string>) {
  let text = 'Tea.';
  let model = 'model/priced';
  const loaded = gzipSync('PM-CADENCE\t2\t1\ntea\t1:1:0:IY1\n');
  const settings = createFakeSettings({}, { 'cadence.pronunciations': projectPronunciations });
  const writer = new CadencePronunciationWriter(settings, createFakeWorkspace({ workspaceFolders: () => [{ path: '/test', name: 'Test' }] }));
  const editor = {
    onDidChangeSelection: () => ({ dispose: jest.fn() }),
    cadenceFileMetadata: jest.fn(),
    captureCadenceSource: () => ({ text, uriString: 'file:///test.md', fileRevision: 'revision-1', version: 1, fileName: 'test.md',
      startUtf16: 0, endUtf16: text.length, startLine: 1, endLine: 1, dispose: jest.fn(), reveal: async () => true })
  };
  const snapshots = new CadenceSnapshots(editor, new CadenceService(async () => loaded, () => writer.readRaw()));
  const provider = jest.fn(async (_request: Parameters<AgentRunEngine['runInitial']>[0]) => ({ content: emptyReading }));
  const lifetime = new AbortController();
  const engine = {
    getModel: () => model, isProviderAvailable: () => true, providerDetached: lifetime.signal,
    runInitial: async (request: Parameters<AgentRunEngine['runInitial']>[0]) => {
      if (!request.options?.admitProviderRequest?.()) { throw new Error('No provider dispatch'); }
      return provider(request);
    }
  };
  const manager = { ensureInitialized: async () => {}, cachedRunPreferences: () => ({}), getEngine: () => engine as unknown as AgentRunEngine };
  const prices = { facts: jest.fn(async (_model: string) => ({ completion: {} })) };
  const prompts = new PromptLoader(path.resolve('packages/core'), createFakeFileSystem({ readFile }));
  const listen = new CadenceListenService(snapshots, manager, prompts, prices, () => undefined);
  let seq = 0;
  function view() {
    const sent: ExtensionToWebviewMessage[] = [];
    const router = new MessageRouter();
    const route = new CadenceRoute({ snapshots, writer, listen, editor, shell: { copyToClipboard: async () => {} } },
      async message => { sent.push(message); });
    route.registerRoutes(router);
    const send = (type: MessageType, payload: object) => router.route({
      type, payload, source: 'webview.metrics.cadence', timestamp: 1
    } as WebviewToExtensionMessage);
    async function measure(source: 'selection' | 'file' = 'selection') {
      const requestId = 'measure-' + ++seq;
      await send(CADENCE_MEASURE, { requestId, source });
      const msg = sent.find(m => m.type === CADENCE_MEASURE_RESULT && m.payload.requestId === requestId);
      if (msg?.type !== CADENCE_MEASURE_RESULT || msg.payload.status !== 'measured') { throw new Error('Measurement missing'); }
      return msg.payload.snapshot.id;
    }
    async function plan(snapshotId: string): Promise<CadenceListenEstimatePayload> {
      const requestId = 'plan-' + ++seq;
      await send(CADENCE_LISTEN_PLAN, { requestId, snapshotId });
      const msg = sent.find(m => m.type === CADENCE_LISTEN_ESTIMATE && m.payload.requestId === requestId);
      if (msg?.type !== CADENCE_LISTEN_ESTIMATE) { throw new Error('Estimate missing'); }
      return msg.payload;
    }
    async function prepare(snapshotId: string): Promise<CadenceListenRunPayload> {
      const estimate = await plan(snapshotId);
      if (estimate.status !== 'ready') { throw new Error('Price unavailable'); }
      return { snapshotId, planKey: estimate.planKey, requestId: 'run-request-' + ++seq, runId: 'run-' + seq };
    }
    async function openFirstWord(snapshotId: string) {
      await send(MessageType.CADENCE_EDIT_PRONUNCIATION, { requestId: 'open-word', snapshotId, intent: 'open',
        target: { kind: 'word', sentenceId: 'F1:S1', wordOrdinal: 1 } });
      const reply = sent.at(-1);
      if (reply?.type !== MessageType.CADENCE_ACTION_RESULT || reply.payload.status !== 'editing') { throw new Error('No open sheet'); }
      return reply.payload.sheet;
    }
    return { sent, route, send, measure, plan, prepare, openFirstWord };
  }
  return { view, prices, provider, lifetime, editor, snapshots, writer, setText: (s: string) => { text = s; }, setModel: (s: string) => { model = s; } };
}

it('keeps the opening report for a 691-word file when generation stops inside its first detailed finding', async () => {
  const host = setup();
  const view = host.view();
  host.setText([...Array<string>(55).fill('We wait for morning light.'),
    ...Array<string>(104).fill('We wait for dawn.')].join(' '));
  const snapshotId = await view.measure('file');
  const measured = host.snapshots.lookup(snapshotId)!;
  expect(measured.source).toMatchObject({ choice: 'activeFile', words: 691 });
  expect(measured.sentences).toHaveLength(159);
  const ids = await view.prepare(snapshotId);
  const verdict = { kind: 'verdict', text: 'The repeated waiting holds the scene still.', sentences: ['F1:S1', 'F1:S159'] };
  host.provider.mockImplementationOnce(async () => ({
    content: '===CADENCE_LISTEN_V1===\n{"version":1,"sections":[' + JSON.stringify(verdict) + '],"claims":[{"sentences":["F1:S',
    finishReason: 'length'
  }));
  await view.send(CADENCE_LISTEN_RUN, ids);
  expect(view.sent.at(-1)?.payload).toMatchObject({ ...ids, status: 'read', reading: {
    cutoff: true, sections: [verdict], claims: []
  } });
  expect(host.provider).toHaveBeenCalledTimes(1);
});

it('admits one provider call from the owning measured sidebar and preserves its priced text as the editor moves', async () => {
  const host = setup();
  const first = host.view();
  const other = host.view();
  const snapshotId = await first.measure();
  const ids = await first.prepare(snapshotId);
  expect(await other.plan(snapshotId)).toMatchObject({ status: 'refused', reason: 'expired' });
  await other.send(CADENCE_LISTEN_RUN, ids);
  host.setText('Later private selection.');
  await first.send(MessageType.CADENCE_SOURCE_REQUEST, { requestId: 'source', source: 'file' });
  expect(host.provider).not.toHaveBeenCalled();
  const done = deferred();
  host.provider.mockImplementationOnce(async () => { await done.promise; return { content: emptyReading }; });
  const running = first.send(CADENCE_LISTEN_RUN, ids);
  await first.send(CADENCE_LISTEN_RUN, ids);
  await first.send(CADENCE_LISTEN_RUN, { ...ids, runId: 'other-run', requestId: 'other-request' });
  await first.send(CADENCE_MEASURE, { requestId: 'rogue-measure', source: 'file' });
  expect(first.sent.at(-1)?.payload).toMatchObject({ requestId: 'rogue-measure', status: 'superseded' });
  done.release();
  await running;
  expect(host.provider).toHaveBeenCalledTimes(1);
  const actual = host.provider.mock.calls[0][0];
  expect(JSON.parse(actual.userMessage).passage).toBe('Tea.');
  expect(actual.options?.model).toBe('model/priced');
  expect(first.sent.at(-1)?.payload).toMatchObject({ ...ids, status: 'read', reading: { claims: [], model: 'model/priced' } });
  expect(first.sent.filter(m => m.type === CADENCE_LISTEN_RESULT && m.payload.requestId === ids.requestId)).toHaveLength(1);
  await first.send(CADENCE_LISTEN_RUN, ids);
  expect(first.sent.at(-1)?.payload).toMatchObject({ ...ids, status: 'priceChanged' });
  expect(host.provider).toHaveBeenCalledTimes(1);
});

it('discards stale asynchronous prices and rejects model drift and old displayed snapshots without a charge', async () => {
  const host = setup();
  const screen = host.view();
  const id = await screen.measure();
  const gate = deferred();
  const started = deferred();
  host.prices.facts.mockImplementationOnce(async () => { started.release(); await gate.promise; return { completion: {} }; });
  const stale = screen.send(CADENCE_LISTEN_PLAN, { requestId: 'superseded-estimate', snapshotId: id });
  await started.promise;
  const ids = await screen.prepare(id);
  gate.release();
  await stale;
  expect(screen.sent.some(m => m.type === CADENCE_LISTEN_ESTIMATE && m.payload.requestId === 'superseded-estimate')).toBe(false);
  host.setModel('model/changed');
  await screen.send(CADENCE_LISTEN_RUN, ids);
  expect(screen.sent.at(-1)?.payload).toMatchObject({ ...ids, status: 'priceChanged' });
  const replacement = await screen.prepare(id);
  host.setText('Another passage.');
  await screen.measure();
  await screen.send(CADENCE_LISTEN_RUN, replacement);
  expect(screen.sent.at(-1)?.payload).toMatchObject({ ...replacement, status: 'priceChanged' });
  expect(await screen.plan(id)).toMatchObject({ status: 'refused', reason: 'expired' });
  expect(host.provider).not.toHaveBeenCalled();
});

it('cannot spend the old offer during a fresh measurement or publish a canceled measurement after switching source', async () => {
  const host = setup();
  const view = host.view();
  const original = await view.measure();
  const offer = await view.prepare(original);
  const gate = deferred();
  const measure = host.snapshots.measure.bind(host.snapshots);
  jest.spyOn(host.snapshots, 'measure').mockImplementationOnce(async source => {
    await gate.promise;
    return measure(source);
  });
  const pending = view.send(CADENCE_MEASURE, { source: 'selection', requestId: 'pending-measure' });
  await view.send(CADENCE_LISTEN_RUN, offer);
  expect(view.sent.at(-1)?.payload).toMatchObject({ ...offer, status: 'priceChanged' });
  await view.send(MessageType.CADENCE_SOURCE_REQUEST, { source: 'file', requestId: 'choose-file' });
  expect(await view.plan(original)).toMatchObject({ status: 'ready' });
  gate.release();
  await pending;
  expect(view.sent.at(-1)?.payload).toMatchObject({ requestId: 'pending-measure', status: 'superseded' });
  expect(await view.plan(original)).toMatchObject({ status: 'ready' });
  expect(host.provider).not.toHaveBeenCalled();
});

it.each(['stop', 'retire', 'dispose'] as const)('fences a paid late reply after %s, preserving the exact run identity', async mode => {
  const host = setup();
  const view = host.view();
  const snapshotId = await view.measure();
  const ids = await view.prepare(snapshotId);
  const gate = deferred();
  host.provider.mockImplementationOnce(async () => { await gate.promise; return { content: emptyReading }; });
  const running = view.send(CADENCE_LISTEN_RUN, ids);
  expect(host.provider).toHaveBeenCalledTimes(1);
  await view.send(CADENCE_LISTEN_STOP, { snapshotId, runId: 'other', requestId: 'stop' });
  expect(host.provider.mock.calls[0][0].options?.signal?.aborted).toBe(false);
  if (mode === 'stop') { await view.send(CADENCE_LISTEN_STOP, { snapshotId, runId: ids.runId, requestId: 'stop' }); }
  if (mode === 'retire') { host.lifetime.abort(); }
  if (mode === 'dispose') { view.route.dispose(); }
  expect(host.provider.mock.calls[0][0].options?.signal?.aborted).toBe(true);
  gate.release();
  await running;
  const results = view.sent.filter(m => m.type === CADENCE_LISTEN_RESULT);
  if (mode === 'dispose') { expect(results).toHaveLength(0); }
  else {
    expect(results).toHaveLength(1);
    expect(results[0].payload).toMatchObject(mode === 'stop' ? { ...ids, status: 'stopped' } : { ...ids, status: 'failed', reason: 'keyChanged' });
  }
});

it.each(['save', 'remove'] as const)('refuses a pronunciation %s after provider dispatch, finishes the same paid run and preserves the edit handle', async intent => {
  const host = setup({ tea: '1' });
  const view = host.view();
  const snapshotId = await view.measure();
  const { editId, canRemove } = await view.openFirstWord(snapshotId);
  expect(canRemove).toBe(true);
  const ids = await view.prepare(snapshotId);
  const write = jest.spyOn(host.writer, intent);
  const dispatched = deferred();
  const finish = deferred();
  host.provider.mockImplementationOnce(async () => { dispatched.release(); await finish.promise; return { content: emptyReading }; });
  const running = view.send(CADENCE_LISTEN_RUN, ids);
  await dispatched.promise;
  const edit = { snapshotId, editId, intent, ...(intent === 'save' ? { pattern: '0' } : {}) };
  await view.send(MessageType.CADENCE_EDIT_PRONUNCIATION, { requestId: 'during-paid-call', ...edit });
  expect(view.sent.at(-1)?.payload).toEqual({ requestId: 'during-paid-call', status: 'refused', reason: 'listenRunning', message: 'Wait for the reading, or Stop.' });
  expect(write).not.toHaveBeenCalled();
  expect(host.writer.readRaw()).toEqual({ tea: '1' });
  expect(host.provider.mock.calls[0][0].options?.signal?.aborted).toBe(false);
  finish.release();
  await running;
  const results = view.sent.filter(m => m.type === CADENCE_LISTEN_RESULT);
  expect(results).toHaveLength(1);
  expect(results[0].payload).toMatchObject({ ...ids, status: 'read' });

  await view.send(MessageType.CADENCE_EDIT_PRONUNCIATION, { requestId: 'after-paid-call', ...edit });
  expect(view.sent.at(-1)?.payload).toMatchObject({ status: intent === 'save' ? 'saved' : 'removed' });
  expect(write).toHaveBeenCalledTimes(1);
  expect(host.provider).toHaveBeenCalledTimes(1);
});

it('admits no provider while an earlier pronunciation write refreshes the same figures', async () => {
  const host = setup({ tea: '1' });
  const view = host.view();
  const snapshotId = await view.measure();
  const ids = await view.prepare(snapshotId);
  const { editId } = await view.openFirstWord(snapshotId);
  const refreshing = deferred();
  const finish = deferred();
  const refresh = host.snapshots.remeasure.bind(host.snapshots);
  jest.spyOn(host.snapshots, 'remeasure').mockImplementationOnce(async id => {
    refreshing.release();
    await finish.promise;
    return refresh(id);
  });
  const writing = view.send(MessageType.CADENCE_EDIT_PRONUNCIATION, { requestId: 'first', snapshotId, editId, intent: 'save', pattern: '1' });
  await refreshing.promise;
  await view.send(CADENCE_LISTEN_RUN, ids);
  expect(view.sent.at(-1)?.payload).toMatchObject({ ...ids, status: 'priceChanged' });
  expect(host.provider).not.toHaveBeenCalled();
  finish.release();
  await writing;
  expect(view.sent.at(-1)?.payload).toMatchObject({ status: 'saved' });
});
