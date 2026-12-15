/** Both real runs, a live editor double and controlled passes. No provider or file access. */
jest.mock('@prose-minion/core', () => ({
  ...jest.requireActual('@/domain/models/DraftEdit'),
  ...jest.requireActual('@/domain/models/CraftFlag'),
  ...jest.requireActual('@/domain/models/ReasoningLevel'),
  ...jest.requireActual('@/utils/proofread/proofreadWordList'),
  ...jest.requireActual('@/application/services/draftEdit/DraftEditUseCase'),
  ...jest.requireActual('@/application/services/draftEdit/DraftEditApplier'),
  ...jest.requireActual('@/application/services/draftEdit/CraftFlagsUseCase')
}));

import {
  CraftFlagsUseCase, DraftEditApplier, DraftEditUseCase, type DraftEditModelEstimate, type DraftEditRunRequest
} from '@prose-minion/core';
import { PricedDraftEditRuns } from '@app/application/commands/pricedDraftEditRuns';

const uri = 'file:///alice/chapter.md';
const text = 'Alice saw teh rabbit.\n\nTime stood still.';
const proof = { pass: 'proofread', uri } as const;
const craft = { pass: 'craft-flags', uri, categories: ['register', 'cliche'] } as const;
const selection = { start: 0, end: 21, text: text.slice(0, 21) };

function setup() {
  const live = { uri, text, label: 'chapter.md', languageId: 'markdown', version: 1, selection: { start: 22, end: text.length } };
  const quote = {
    model: 'alice/model', serviceTier: 'economy', requestedServiceTier: 'fast', reasoningBudgeted: true,
    calls: 1, inputTokens: 100, outputTokens: 200,
    rates: { promptUsdPerToken: 0.0001, completionUsdPerToken: 0.0002 }, usd: 0.05
  } satisfies DraftEditModelEstimate;
  const settings = {
    spelling: 'british', list: ['Alice'], reasoning: 'light', categories: ['cliche', 'gesture'],
    current: true, authorized: true, lifetime: 'first'
  };
  const events: string[] = [];
  const dispose = jest.fn();
  const documents = {
    watch: jest.fn(() => {
      const lifetime = settings.lifetime;
      events.push('watch');
      const ended = () => lifetime !== settings.lifetime;
      return {
        ended, dispose,
        settle: () => ended() ? { kind: 'closed' as const } : { kind: 'open' as const, snapshot: live, edits: [] }
      };
    }),
    applyEdits: jest.fn()
  };
  const annotations = () => ({ show: jest.fn(() => true), current: jest.fn(), remove: jest.fn(), clear: jest.fn() });
  const proofs = annotations();
  const crafts = annotations();
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const proofPass = {
    estimate: jest.fn(async () => ({ kind: 'ready' as const, estimate: { ...quote } })),
    proofread: jest.fn(async (): ReturnType<ConstructorParameters<typeof DraftEditUseCase>[0]['proofread']> => ({
      kind: 'completed' as const, chunks: [{ kind: 'read' as const, malformed: 0, findings: [{
        anchor: { quote: 'teh' }, category: 'spelling' as const, replacement: 'the', explanation: 'A typo.'
      }] }]
    }))
  };
  const craftPass = {
    estimate: jest.fn(async () => ({ ...quote })),
    flag: jest.fn(async (): ReturnType<ConstructorParameters<typeof CraftFlagsUseCase>[0]['flag']> => ({
      kind: 'completed' as const, calls: [{ kind: 'read' as const, malformed: 0, notesWithheld: 0, findings: [{
        anchor: { quote: 'Time stood still' }, category: 'cliche' as const, kind: 'cliche' as const, why: 'A stock phrase.'
      }] }]
    }))
  };
  const proofread = new DraftEditUseCase(proofPass, documents, proofs, new DraftEditApplier(documents), log);
  const flags = new CraftFlagsUseCase(craftPass, documents, crafts, log);
  const progress: { title: string; notification: AbortController }[] = [];
  const host = {
    activeEditor: jest.fn(() => ({ ...live, uri: 'file:///other.md' })),
    canonicalUri: (value: string) => value,
    openBuffer: jest.fn(async () => ({
      lifetime: settings.lifetime,
      read: () => {
        events.push('read');
        queueMicrotask(() => events.push('next'));
        return { ...live };
      }
    })),
    priceCurrent: jest.fn(() => settings.current),
    spellingConvention: () => settings.spelling, wordList: () => settings.list, proofreadReasoning: () => settings.reasoning,
    craftFlagCategories: () => settings.categories, craftFlagsReasoning: () => settings.reasoning,
    document: jest.fn(), fixReview: jest.fn(), confirm: jest.fn(),
    withProgress: <T>(title: string, task: (signal: AbortSignal, report: (message: string) => void) => Promise<T>) => {
      const notification = new AbortController();
      progress.push({ title, notification });
      return task(notification.signal, () => undefined);
    },
    showInformation: jest.fn(), showWarning: jest.fn(), executeCommand: jest.fn()
  };
  const controller = new AbortController();
  const starter = new PricedDraftEditRuns(host, proofread, flags);
  const dispatched = jest.fn();
  const approval = async (request: DraftEditRunRequest) => {
    const price = await starter.estimate(request);
    if (price.kind !== 'ready') {
      throw new Error(price.kind);
    }
    return { planKey: price.planKey, signal: controller.signal, stop: jest.fn(() => controller.abort()),
      stillAuthorized: () => settings.authorized, revalidate: jest.fn(async () => true), dispatched };
  };
  return {
    live, settings, quote, events, dispose, documents, proofs, crafts, proofPass, craftPass, proofread,
    host, controller, starter, approval, dispatched, log, progress
  };
}

describe('a priced flag gesture', () => {
  it.each([proof, craft])('keeps Cancel for a detached $pass and targets the paid call already in flight', async request => {
    const s = setup();
    const approval = await s.approval(request);
    expect(s.progress).toHaveLength(0);
    s.dispatched.mockImplementation(() => { s.settings.authorized = false; });
    const cancelled = async () => {
      await new Promise<void>(resolve => approval.signal.addEventListener('abort', () => resolve(), { once: true }));
      return { kind: 'cancelled' as const };
    };
    s.proofPass.proofread.mockImplementationOnce(cancelled);
    s.craftPass.flag.mockImplementationOnce(cancelled);
    const pending = s.starter.run(request, approval);
    await new Promise(resolve => setImmediate(resolve));
    expect(s.dispatched).toHaveBeenCalledTimes(1);
    expect(s.progress).toHaveLength(1);
    const pass = request.pass === 'proofread' ? s.proofPass.proofread : s.craftPass.flag;
    expect(pass).toHaveBeenCalledTimes(1);
    expect(pass).toHaveBeenCalledWith(expect.objectContaining({ signal: approval.signal }));
    expect(s.progress[0].title).toContain('chapter.md');
    expect(s.controller.signal.aborted).toBe(false);
    s.progress[0].notification.abort();
    await expect(pending).resolves.toMatchObject({ kind: 'ran', outcome: { kind: 'cancelled' } });
    expect(approval.stop).toHaveBeenCalledTimes(1);
    expect(s.proofs.show).not.toHaveBeenCalled();
    expect(s.crafts.show).not.toHaveBeenCalled();
    expect(s.dispose).toHaveBeenCalledTimes(2);
  });

  it('removes Cancel after completion and observes the run even if progress fails', async () => {
    const s = setup();
    const approval = await s.approval(proof);
    await s.starter.run(proof, approval);
    expect(s.progress).toHaveLength(1);
    s.progress[0].notification.abort();
    expect(approval.stop).not.toHaveBeenCalled();
    s.host.withProgress = () => { throw new Error('Notification unavailable'); };
    await expect(s.starter.run(proof, await s.approval(proof))).resolves.toMatchObject({ kind: 'ran', outcome: { kind: 'completed' } });
    expect(s.proofPass.proofread).toHaveBeenCalledTimes(2);
    expect(s.dispose).toHaveBeenCalledTimes(4);
  });

  it('does not wait for the notification or let a delayed Cancel reach a finished call', async () => {
    const s = setup();
    const approval = await s.approval(proof);
    let open!: () => Promise<unknown>;
    s.host.withProgress = (_title, task) => new Promise(resolve => {
      open = async () => resolve(await task(AbortSignal.abort(), () => undefined));
    });
    const result = await s.starter.run(proof, approval);
    expect(result).toMatchObject({ kind: 'ran', outcome: { kind: 'completed' } });
    await open();
    expect(approval.stop).not.toHaveBeenCalled();
    expect(s.proofPass.proofread).toHaveBeenCalledTimes(1);
  });

  it('starts synchronously on the returned whole buffer, reuses the approved route and keeps paths out of logs', async () => {
    const s = setup();
    const approval = await s.approval(proof);
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
    expect(s.dispose).toHaveBeenCalledTimes(1);
    s.events.length = 0;
    await expect(s.starter.run(proof, approval)).resolves.toMatchObject({
      kind: 'ran', pass: 'proofread', outcome: { kind: 'completed', flagged: 1, byCategory: { spelling: 1 } }
    });
    expect(s.events.slice(0, 3)).toEqual(['read', 'watch', 'next']);
    expect(s.host.openBuffer.mock.calls).toEqual([[uri, false], [uri, true]]);
    expect(s.host.activeEditor).not.toHaveBeenCalled();
    expect(s.host.confirm).not.toHaveBeenCalled();
    expect(s.proofPass.proofread).toHaveBeenCalledWith(expect.objectContaining({
      chunks: [text], spelling: 'british', wordList: ['Alice'], signal: s.controller.signal,
      approval: { model: s.quote.model, serviceTier: 'economy', requestedServiceTier: 'fast' }
    }));
    expect(s.dispatched).toHaveBeenCalledTimes(1);
    expect(s.documents.applyEdits).not.toHaveBeenCalled();
    expect(s.crafts.show).not.toHaveBeenCalled();
    expect(s.dispose).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(s.log.appendLine.mock.calls)).not.toMatch(/chapter\.md|Alice|teh/);
  });

  it('prices only enabled categories and carries the exact approved speed and reasoning to Craft Flags', async () => {
    const s = setup();
    await expect(s.starter.estimate(craft)).resolves.toMatchObject({ kind: 'ready', categories: ['cliche'], excluded: 1, calls: 1 });
    const approval = await s.approval(craft);
    await expect(s.starter.run(craft, approval)).resolves.toMatchObject({ kind: 'ran', outcome: { flagged: 1, byCategory: { cliche: 1 } } });
    expect(s.craftPass.flag).toHaveBeenCalledWith(expect.objectContaining({
      model: s.quote.model, serviceTier: 'economy', requestedServiceTier: 'fast', reasoningBudgeted: true,
      categories: ['cliche'], signal: s.controller.signal, passage: text
    }));
    expect(s.proofs.show).not.toHaveBeenCalled();
    expect(s.documents.applyEdits).not.toHaveBeenCalled();
    s.settings.categories = [];
    await expect(s.starter.run(craft, approval)).resolves.toEqual({ kind: 'no-categories', excluded: 2 });
    expect(s.craftPass.flag).toHaveBeenCalledTimes(1);
  });

  it.each(['lifetime', 'text', 'version', 'model', 'rates', 'reasoning', 'tier', 'list', 'spelling', 'categories'])(
    'requires a fresh approval after a %s change at the same total', async field => {
      const s = setup();
      const request = field === 'categories' ? craft : proof;
      const approval = await s.approval(request);
      switch (field) {
        case 'lifetime': s.settings.lifetime = 'reopened'; break;
        case 'text': s.live.text += ' Alice waved.'; break;
        case 'version': s.live.version++; break;
        case 'model': s.quote.model += '-other'; break;
        case 'rates': s.quote.rates = { promptUsdPerToken: 0.0003, completionUsdPerToken: 0.0001 }; break;
        case 'reasoning': s.settings.reasoning = 'deep'; break;
        case 'tier': Object.assign(s.quote, { serviceTier: 'fast' }); break;
        case 'list': s.settings.list.push('Rabbit'); break;
        case 'spelling': s.settings.spelling = 'american'; break;
        case 'categories': s.settings.categories.push('register'); break;
      }
      await expect(s.starter.run(request, approval)).resolves.toMatchObject({
        kind: 'price-changed', estimate: { usd: 0.05, planKey: expect.not.stringMatching(approval.planKey) }
      });
      expect(s.proofPass.proofread).not.toHaveBeenCalled();
      expect(s.craftPass.flag).not.toHaveBeenCalled();
      expect(s.dispatched).not.toHaveBeenCalled();
      expect(s.progress).toHaveLength(0);
      expect(s.dispose).toHaveBeenCalledTimes(2);
    }
  );

  it.each([
    ['file:///C:/project/Alice.md', 'file:///c%3A/project/Alice.md'],
    ['file:///project/Tea%20&%20Cakes%20(2).md', 'file:///project/Tea%20%26%20Cakes%20%282%29.md']
  ])('uses the editor URI for %s and refuses a returned document with a different spelling', async (input, canonical) => {
    const s = setup();
    s.host.canonicalUri = value => value === input ? canonical : value;
    s.live.uri = canonical;
    const request = { ...proof, uri: input };
    const approval = await s.approval(request);
    expect(s.host.openBuffer.mock.calls).toEqual([[canonical, false]]);
    s.live.uri = canonical.toLowerCase();
    await expect(s.starter.run(request, approval)).resolves.toEqual({ kind: 'unavailable' });
    expect(s.documents.watch).toHaveBeenCalledTimes(1);
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
  });

  it.each([proof, craft])('checks file authority again after pricing a $pass run and dispatches nothing when revoked', async request => {
    const s = setup();
    const approval = await s.approval(request);
    approval.revalidate.mockResolvedValueOnce(false);
    await expect(s.starter.run(request, approval)).resolves.toEqual({ kind: 'withdrawn' });
    expect(approval.revalidate).toHaveBeenCalledTimes(1);
    expect(s.dispatched).not.toHaveBeenCalled();
    expect(s.progress).toHaveLength(0);
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
    expect(s.craftPass.flag).not.toHaveBeenCalled();
  });

  it('uses only a unique match across the verified lines and checks again at Run', async () => {
    const s = setup();
    s.live.text = 'Before.\r\nHe ran.\r\nShe waited.\r\nAfter.';
    const lines = { ...proof, selection: { startLine: 2, endLine: 3, text: 'ran.\r\nShe' } };
    const approval = await s.approval(lines);
    s.live.text = 'Extra.\r\n' + s.live.text;
    await expect(s.starter.run(lines, approval)).resolves.toEqual({ kind: 'selection-changed' });
    s.live.text = 'Before.\nAlice Alice';
    await expect(s.starter.estimate({ ...proof, selection: { startLine: 2, endLine: 2, text: 'Alice' } }))
      .resolves.toEqual({ kind: 'selection-changed' });
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
  });

  it('never widens a stale selection or takes the selection left in the editor', async () => {
    const s = setup();
    const approval = await s.approval(proof);
    const lines = { ...proof, selection };
    await expect(s.starter.run(lines, approval)).resolves.toMatchObject({ kind: 'price-changed', estimate: { reads: 'selection' } });
    const selected = await s.approval(lines);
    s.live.text = 'A different opening.';
    await expect(s.starter.run(lines, selected)).resolves.toEqual({ kind: 'selection-changed' });
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
  });

  it('releases before repricing when editing mid-plan, then allows one fresh press', async () => {
    const s = setup();
    const approval = await s.approval(proof);
    s.proofPass.estimate.mockImplementationOnce(async () => {
      s.live.version++;
      return { kind: 'ready', estimate: s.quote };
    });
    await expect(s.starter.run(proof, approval)).resolves.toMatchObject({ kind: 'price-changed' });
    expect(s.dispose).toHaveBeenCalledTimes(3);
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
    await s.starter.run(proof, await s.approval(proof));
    expect(s.proofPass.proofread).toHaveBeenCalledTimes(1);
  });

  it.each(['close', 'stop', 'replacement', 'rates'])('does not dispatch after %s during Craft Flags pricing', async change => {
    const s = setup();
    const approval = await s.approval(craft);
    s.craftPass.estimate.mockImplementationOnce(async () => {
      if (change === 'close') {s.settings.lifetime = 'next';}
      if (change === 'stop') {s.controller.abort();}
      if (change === 'replacement') {s.settings.authorized = false;}
      if (change === 'rates') {s.settings.current = false;}
      return s.quote;
    });
    await s.starter.run(craft, approval);
    expect(s.craftPass.flag).not.toHaveBeenCalled();
    expect(s.dispatched).not.toHaveBeenCalled();
    expect(s.progress).toHaveLength(0);
    expect(s.dispose.mock.calls.length).toBe(s.documents.watch.mock.calls.length);
  });

  it('keeps the document alive after dispatch and drops late flags if the document closes', async () => {
    for (const closed of [false, true]) {
      const s = setup();
      const approval = await s.approval(proof);
      s.dispatched.mockImplementation(() => {
        s.settings.authorized = false;
        if (closed) {
          s.settings.lifetime = 'reopened';
        }
      });
      const result = await s.starter.run(proof, approval);
      expect(result).toMatchObject({ kind: 'ran', outcome: { kind: closed ? 'closed' : 'completed' } });
      expect(s.proofs.show).toHaveBeenCalledTimes(closed ? 0 : 1);
      expect(s.dispose).toHaveBeenCalledTimes(2);
    }
  });

  it('refuses an unknown price, releases on failures and keeps the command available', async () => {
    const s = setup();
    const approval = await s.approval(proof);
    s.proofPass.estimate.mockRejectedValueOnce(new Error('no prompt'));
    await expect(s.starter.run(proof, approval)).rejects.toThrow('no prompt');
    Object.assign(s.quote, { usd: undefined, rates: undefined });
    await expect(s.starter.run(proof, approval)).resolves.toEqual({ kind: 'price-unavailable' });
    expect(s.proofPass.proofread).not.toHaveBeenCalled();
    expect(s.dispose).toHaveBeenCalledTimes(3);
  });
});
