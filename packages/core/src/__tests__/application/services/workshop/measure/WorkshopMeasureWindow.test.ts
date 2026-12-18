import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import { measureSentenceRows } from '@/tools/measure/measureSentences';
import { measurePersona } from './workshopMeasurePersonaFixture';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WorkshopMeasureCapability } from '@/application/services/workshop/measure/WorkshopMeasureCapability';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopCapabilityResult, WorkshopMeasureFirstRequest, WorkshopMeasureRequest } from '@shared/types/workshopCapabilities';

const first: WorkshopMeasureFirstRequest = { capability: 'measure.stats', scopes: [{ kind: 'excerpt' }], view: 'sentences' };
const room = { excerpt: 'Alice paused.', selectedTexts: [], signal: new AbortController().signal };
const codec = new WorkshopCapabilityXmlCodec();
const windowOf = (freeInputTokens: number) => ({ contextLength: freeInputTokens, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens });

function resume(result: Pick<WorkshopCapabilityResult, 'content'>) {
  const written = result.content?.split('\n').find(line => line.startsWith('<prose-minion-tool-call'));
  if (!written) throw new Error('Expected a complete continuation call');
  const parsed = codec.inspect(written);
  if (parsed.kind !== 'request' || parsed.request.capability !== 'measure.stats' || !('cursor' in parsed.request)) {
    throw new Error('The continuation did not decode exactly as printed');
  }
  return parsed.request;
}

describe('frozen measure result pages', () => {
  it('follows complete hints over every row in order after the source changes', async () => {
    const rows = Array.from({ length: 2 * PROMPT_BUDGETS.workshopMeasure.rows + 8 }, (_, i) => `F1:S${i + 1} “<Alice> & the Hare”`);
    const run = jest.fn(async () => ({ kind: 'rows' as const, rows: [...rows], sources: 1, omitted: 0 }));
    const reader = new WorkshopMeasureCapability({ run }, room);
    let page = await reader.fulfill(first, windowOf(100_000));
    const firstHint = resume(page);
    const expected = [...rows];
    rows.fill('edited');
    const seen: string[] = [];
    for (let i = 0; i < expected.length; i++) {
      seen.push(...(page.content ?? '').split('\n').filter(line => line.startsWith('F1:')));
      if (page.status === 'success') break;
      expect(page.status).toBe('partial');
      expect(page.metadata?.shown).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopMeasure.rows);
      page = await reader.fulfill(resume(page), windowOf(100_000));
    }
    expect(seen).toEqual(expected);
    expect(page.content).not.toContain('<cursor>');
    expect(run).toHaveBeenCalledTimes(1);
    const replay = await reader.fulfill(firstHint, windowOf(100_000));
    expect(replay.content).toContain(expected[PROMPT_BUDGETS.workshopMeasure.rows]);
    expect((await reader.fulfill({ ...firstHint, capability: 'measure.flags' })).status).toBe('rejected');
    expect((await new WorkshopMeasureCapability({ run }, room).fulfill(firstHint)).status).toBe('rejected');
  });

  it('admits only the row named by a delivered hint, including when the engine withholds a later page', async () => {
    const { capability, run } = measurePersona({ excerpt: 'Alice stepped outside.' });
    const size = PROMPT_BUDGETS.workshopMeasure.rows;
    run.mockResolvedValue({ kind: 'rows', sources: 1, omitted: 0, rows: Array.from({ length: 3 * size }, (_, i) => `Row ${i + 1}.`) });
    const window = windowOf(100_000);
    const start = await capability.fulfill(first, window);
    const cursor = /&lt;cursor&gt;([^&]+)&lt;\/cursor&gt;/.exec(start.evidence)?.[1];
    if (!cursor) { throw new Error('Missing first continuation'); }
    const second = { capability: 'measure.stats' as const, cursor };
    const guessed = { ...second, cursor: cursor.replace(/\.\d+$/, `.${2 * size + 1}`) };

    const pending = await capability.prepareEvidence(second, window);
    expect(pending.evidence).toContain(guessed.cursor);
    expect((await capability.fulfill(guessed, window)).evidence).toContain('status="rejected"');
    pending.settle('The next page was withheld.');
    expect((await capability.fulfill(guessed, window)).evidence).toContain('status="rejected"');

    // Replaying the admitted second-page hint can now deliver page two and issue its next hint.
    expect((await capability.fulfill(second, window)).evidence).toContain(guessed.cursor);
    expect((await capability.fulfill(guessed, window)).evidence).toContain(`Row ${2 * size + 1}.`);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('keeps concurrent measurements independent even when they finish in reverse order', async () => {
    const size = PROMPT_BUDGETS.workshopMeasure.rows;
    const outcome = (label: string) => ({
      kind: 'rows' as const, rows: Array.from({ length: size + 1 }, (_, i) => `${label} ${i + 1}`), sources: 1, omitted: 0
    });
    let finishFirst!: (result: ReturnType<typeof outcome>) => void;
    const waiting = new Promise<ReturnType<typeof outcome>>(resolve => { finishFirst = resolve; });
    const run = jest.fn().mockReturnValueOnce(waiting).mockResolvedValueOnce(outcome('Hare'));
    const reader = new WorkshopMeasureCapability({ run }, room);
    const window = windowOf(100_000);
    const firstPage = reader.fulfill(first, window);
    const hareHint = resume(await reader.fulfill(first, window));
    finishFirst(outcome('Alice'));
    const aliceHint = resume(await firstPage);
    expect(aliceHint.cursor).not.toBe(hareHint.cursor);
    const [alice, hare] = await Promise.all([reader.fulfill(aliceHint, window), reader.fulfill(hareHint, window)]);
    expect(alice.content).toContain(`Alice ${size + 1}`);
    expect(hare.content).toContain(`Hare ${size + 1}`);
    expect(alice.content).not.toContain('Hare');
    expect(hare.content).not.toContain('Alice');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('cancels an in-flight read and refuses further work, including continuations already in hand', async () => {
    const controller = new AbortController();
    const outcome = { kind: 'rows' as const, sources: 1, omitted: 0, rows: Array.from({ length: PROMPT_BUDGETS.workshopMeasure.rows + 1 }, () => 'Private row') };
    let finish!: (result: typeof outcome) => void;
    const pending = new Promise<typeof outcome>(resolve => { finish = resolve; });
    const run = jest.fn().mockResolvedValueOnce(outcome).mockReturnValueOnce(pending);
    const reader = new WorkshopMeasureCapability({ run }, { ...room, signal: controller.signal });
    const hint = resume(await reader.fulfill(first, windowOf(100_000)));
    const underway = reader.fulfill(first);
    controller.abort();
    finish(outcome);
    for (const result of [await underway, await reader.fulfill(hint), await reader.fulfill(first)]) {
      expect(result.status).toBe('cancelled');
      expect(result.content).toBeUndefined();
    }
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('fits real sentence rows through the escaped participant frame and follows each hint to the last sentence', async () => {
    const excerpt = Array.from({ length: 86 }, (_, i) => `Alice drew mark ${i + 1} <soft & slow>, then closed her book.`).join(' ');
    const expected = measureSentenceRows(excerpt, 1);
    expect(expected).toHaveLength(86);
    const { capability, run, session } = measurePersona({ excerpt });
    run.mockImplementation(async (_request, context) => ({
      kind: 'rows', rows: measureSentenceRows(context.excerpt!, 1), sources: 1, omitted: 0
    }));
    const window = windowOf(800);
    let ask: WorkshopMeasureRequest = first;
    const received: string[] = [];
    while (received.length < expected.length) {
      const { evidence } = await capability.fulfill(ask, window);
      expect(evidence).toContain('\\u003csoft \\u0026 slow\\u003e');
      expect(evidence).not.toContain('<soft & slow>');
      expect(estimateTextTokens(evidence)).toBeLessThanOrEqual(window.freeInputTokens / 2);
      const card = session.readRoomLedger().at(-1)!;
      const rows = card.content.split('\n').filter(line => line.startsWith('F1:S'));
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopMeasure.rows);
      received.push(...rows);
      if (received.length < expected.length) {
        expect(card.capability?.status).toBe('partial');
        expect(rows.length).toBeLessThan(PROMPT_BUDGETS.workshopMeasure.rows);
        expect(evidence).toContain('&lt;cursor&gt;');
        ask = resume(card);
      } else {
        expect(card.capability?.status).toBe('success');
        expect(card.content).not.toContain('<cursor>');
      }
    }
    expect(received).toEqual(expected);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('includes the next call in fit probes, refuses a whole row that cannot fit, and uses the unknown-window bound', async () => {
    const rows = Array.from({ length: 3 }, () => '<quoted & measured>');
    const run = async () => ({ kind: 'rows' as const, rows, sources: 1, omitted: 1 });
    const reader = new WorkshopMeasureCapability({ run }, room);
    const cost = (result: WorkshopCapabilityResult) => Number(result.metadata?.shown) * 500 + (result.content?.includes('<cursor>') ? 100 : 0);
    expect((await reader.fulfill(first, windowOf(1199), cost)).status).toBe('rejected');
    expect(await reader.fulfill(first, windowOf(1200), cost)).toMatchObject({ status: 'partial', metadata: { shown: 1 } });
    const firstPage = await reader.fulfill(first, undefined, cost);
    expect(firstPage.metadata?.shown).toBe(2);
    const last = await reader.fulfill(resume(firstPage), undefined, cost);
    expect(last).toMatchObject({ status: 'partial', metadata: { shown: 1, omitted: 1 } });
    expect(last.content).not.toContain('<cursor>');
  });
});

it('explains how to request omitted sections while keeping only a complete cursor call on a tight page', async () => {
  const { capability, run, session } = measurePersona({ excerpt: 'Alice poured tea.' });
  const rows = Array.from({ length: 100 }, (_, i) => `Tea · File ${i + 1} · 2 hits`);
  run.mockResolvedValue({ kind: 'rows', rows, sources: 100, omitted: 0 });
  const window = windowOf(800);
  const { evidence } = await capability.fulfill({
    capability: 'measure.search', scopes: [{ kind: 'group', group: 'chapters' }], targets: ['Tea']
  }, window);
  expect(estimateTextTokens(evidence)).toBeLessThanOrEqual(window.freeInputTokens / 2);
  const { content } = session.readRoomLedger().at(-1)!;
  expect(content).toContain(rows[0]);
  expect(content.split('\n').at(-1)).toBe('For omitted sections (context, clusters), start a new measure.search. ' +
    'List every section you want. An explicit list replaces the defaults.');
  const calls = content.split('\n').filter(line => line.includes('<'));
  expect(calls).toHaveLength(1);
  expect(codec.inspect(calls[0])).toMatchObject({
    kind: 'request', request: { capability: 'measure.search', cursor: expect.any(String) }
  });
});

it('freezes search sections and omission guidance across admission, replay and edits', async () => {
  const source = Array.from({ length: 201 }, (_, i) => `Tea · F1 hit ${i + 1}`);
  const run = jest.fn(async () => ({ kind: 'rows' as const, rows: [...source], sources: 1, omitted: 1 }));
  const reader = new WorkshopMeasureCapability({ run }, room);
  const request: WorkshopMeasureFirstRequest = { capability: 'measure.search', scopes: [{ kind: 'excerpt' }], targets: ['Tea'], sections: ['context'] };
  const window = windowOf(100_000);
  let grant!: () => void;
  const page = await reader.fulfill(request, window, undefined, accept => { grant = accept; });
  expect(page.metadata).toMatchObject({ sections: ['context'], shown: 200 });
  const call = page.content!.split('\n').find(line => line.startsWith('<prose-minion-tool-call'))!;
  const decoded = codec.inspect(call);
  if (decoded.kind !== 'request' || decoded.request.capability !== 'measure.search' || !('cursor' in decoded.request)) {
    throw new Error('Expected a cursor-only search call');
  }
  const next = decoded.request;
  expect((await reader.fulfill(next)).status).toBe('rejected');
  grant();
  source.fill('edited');
  request.sections![0] = 'files';
  const last = await reader.fulfill(next, window);
  expect(last.metadata).toMatchObject({ sections: ['context'], shown: 1 });
  expect(last.content).toContain('Tea · F1 hit 201');
  expect(last.content).not.toMatch(/edited|<cursor>|<section>context/);
  expect(last.content).toContain('Unreadable sources omitted: 1');
  const guidance = last.content!.split('\n').at(-1)!;
  expect(guidance).toContain('For omitted sections (summary, files, clusters), start a new measure.search.');
  expect(guidance).not.toContain('<');
  expect(page.content!.endsWith(guidance)).toBe(true);
  expect(await reader.fulfill(next, window)).toEqual(last);
  expect(run).toHaveBeenCalledTimes(1);
});
