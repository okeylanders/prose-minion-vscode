import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import { CadenceService } from '@services/measurement/CadenceService';
import { workshopCadenceRows } from '@services/measurement/WorkshopMeasureCadenceRows';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopMeasureRequest } from '@shared/types/workshopCapabilities';
import { createCadenceDictionaryLoader, type CadenceDictionary } from '@/tools/measure/cadence/CadenceDictionary';
import { scanCadenceSource } from '@/tools/measure/cadence/scanCadenceSource';
import { projectWorkshopMeasureHost } from '../../../../infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { buildCadenceTestAsset } from '../../../../tools/measure/cadence/cadenceTestAsset';
import { measurePersona } from './workshopMeasurePersonaFixture';

const excerpt = 'She sat with him. She sat with him.';
const manuscript = 'She sat with him. “Alice <&>,” the Hare said. Glimfelin, briefly.';
const changed = 'Steam rose. Steam rose.';
const first: WorkshopMeasureRequest = {
  capability: 'measure.cadence', view: 'words', sentences: ['F1:S1', 'F1:S2', 'F2:S1', 'F2:S2', 'F2:S3'],
  scopes: [{ kind: 'excerpt' }, { kind: 'file', file: { group: 'chapters', path: 'one.md' } }]
};
const windowOf = (freeInputTokens: number) => ({
  contextLength: freeInputTokens, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens
});

let table: Buffer;
let dictionary: CadenceDictionary;
beforeAll(async () => {
  table = await buildCadenceTestAsset();
  dictionary = await createCadenceDictionaryLoader(async () => table)();
}, 30000);

function directRows(file: string) {
  return ['F1 · Excerpt', 'F2 · "one.md"', ...[excerpt, file].flatMap((text, index) =>
    workshopCadenceRows(text, scanCadenceSource(text, index + 1, dictionary, new Map())))];
}

function setup() {
  const service = new CadenceService(async () => table, () => ({}));
  const scan = jest.spyOn(service, 'scan');
  const host = projectWorkshopMeasureHost(service);
  host.readFile.mockResolvedValue(Buffer.from(manuscript));
  const room = measurePersona({ excerpt });
  room.run.mockImplementation((ask, context) => host.measures.run(ask, context));
  return { ...room, read: host.readFile, scan };
}

type Room = ReturnType<typeof setup>;

function decodeHint(room: Room, content: string, evidence: string) {
  const hints = content.split('\n').filter(line => line.startsWith('<prose-minion-tool-call'));
  expect(hints).toHaveLength(1);
  // The provider sees this same XML call inside the escaped result frame.
  expect(evidence).toContain(hints[0].replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
  const decoded = room.capability.inspectRequest(hints[0]);
  if (decoded.kind !== 'request' || decoded.request.capability !== 'measure.cadence' || !('cursor' in decoded.request)) {
    throw new Error('Expected the delivered call to decode verbatim as a cadence continuation.');
  }
  return decoded.request;
}

async function page(room: Room, ask: WorkshopMeasureRequest, freeTokens: number) {
  const { evidence } = await room.capability.fulfill(ask, windowOf(freeTokens));
  const card = room.session.readRoomLedger().at(-1)!;
  const rows = card.content.split('\n').filter(line => /^F\d+(?: ·|:S\d+ ·)/.test(line));
  return { evidence, card, rows };
}

describe('Workshop cadence continuations', () => {
  it('fits escaped frames and follows every printed call across sentence and source boundaries from one scan', async () => {
    const room = setup();
    const expected = directRows(manuscript);
    const window = 600;
    let ask: WorkshopMeasureRequest = first;
    const received: string[] = [];
    const pageBySentence = new Map<string, number>();
    let pageNumber = 0;
    let sawEscapedProse = false;
    let firstHint: ReturnType<typeof decodeHint> | undefined;
    while (received.length < expected.length) {
      const { card, rows, evidence } = await page(room, ask, window);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.length).toBeLessThan(PROMPT_BUDGETS.workshopMeasure.rows);
      expect(estimateTextTokens(evidence)).toBeLessThanOrEqual(window / 2);
      expect(card.capability?.metadata).toMatchObject({ sources: 2, omitted: 0, rows: expected.length, shown: rows.length });
      expect(card.content).toContain(`Rows ${received.length + 1}–${received.length + rows.length} of ${expected.length}.`);
      for (const row of rows) {
        const id = /^(F\d+:S\d+) · syllables /.exec(row)?.[1];
        if (id) {
          pageBySentence.set(id, pageNumber);
        }
        if (row.includes('\\u003c\\u0026\\u003e')) {
          expect(evidence).toContain('\\u003c\\u0026\\u003e');
          expect(evidence).not.toContain('<&>');
          sawEscapedProse = true;
        }
      }
      received.push(...rows);
      if (received.length < expected.length) {
        expect(card.capability?.status).toBe('partial');
        ask = decodeHint(room, card.content, evidence);
        if (!firstHint) {
          firstHint = ask;
          room.read.mockResolvedValue(Buffer.from(changed));
        }
      } else {
        expect(card.capability?.status).toBe('success');
        expect(evidence).not.toContain('&lt;cursor&gt;');
      }
      pageNumber++;
    }
    expect(received).toEqual(expected);
    expect(sawEscapedProse).toBe(true);
    expect(received.find(row => row.startsWith('F1:S2 · syllables '))).toContain('twin F1:S1');
    expect(pageBySentence.get('F1:S2')!).toBeGreaterThan(pageBySentence.get('F1:S1')!);
    // The first sentence of F2 has the same words and beats as the last of F1.
    expect(received.find(row => row.startsWith('F2:S1 · syllables '))).toContain('twin none');
    expect(room.read).toHaveBeenCalledTimes(1);
    expect(room.scan).toHaveBeenCalledTimes(1);
    expect(room.run).toHaveBeenCalledTimes(1);

    const next = setup();
    next.read.mockResolvedValue(Buffer.from(changed));
    expect((await page(next, firstHint!, window)).card.capability?.status).toBe('rejected');
    expect(next.read).not.toHaveBeenCalled();
    expect(next.scan).not.toHaveBeenCalled();
    const freshExpected = directRows(changed);
    const newRows: string[] = [];
    ask = { ...first, sentences: ['F1:S1', 'F1:S2', 'F2:S1', 'F2:S2'] };
    while (newRows.length < freshExpected.length) {
      const { card, rows, evidence } = await page(next, ask, 100_000);
      expect(rows.length).toBeGreaterThan(0);
      newRows.push(...rows);
      if (newRows.length < freshExpected.length) {
        ask = decodeHint(next, card.content, evidence);
      }
    }
    expect(newRows).toEqual(freshExpected);
    expect(newRows.join('\n')).toContain('Steam');
    expect(newRows.join('\n')).not.toContain('Glimfelin');
    expect(next.scan).toHaveBeenCalledTimes(1);
  });

  it('rejects an undersized window and admits the next cursor only after its complete page is delivered', async () => {
    const room = setup();
    const free = 800;
    const tiny = await page(room, first, 1);
    expect(tiny.card.capability?.status).toBe('rejected');
    expect(tiny.evidence).toContain('too little context space');
    expect(tiny.evidence).not.toContain('&lt;cursor&gt;');
    expect(tiny.rows).toEqual([]);
    const start = await page(room, first, free);
    const second = decodeHint(room, start.card.content, start.evidence);
    const wrongOperation = await page(room, { capability: 'measure.stats', cursor: second.cursor }, free);
    expect(wrongOperation.card.capability?.status).toBe('rejected');
    expect(wrongOperation.rows).toEqual([]);
    const cramped = await page(room, second, 1);
    expect(cramped.card.capability?.status).toBe('rejected');
    expect(cramped.rows).toEqual([]);
    const pending = await room.capability.prepareEvidence(second, windowOf(free));
    const hidden = /&lt;cursor&gt;([^&]+)&lt;\/cursor&gt;/.exec(pending.evidence)?.[1];
    expect(hidden).toBeDefined();
    const guessed = { ...second, cursor: hidden! };
    expect((await page(room, guessed, free)).card.capability?.status).toBe('rejected');
    pending.settle('Page withheld because the request no longer fits.');
    expect((await page(room, guessed, free)).card.capability?.status).toBe('rejected');

    const admitted = await page(room, second, free);
    const expected = directRows(manuscript);
    expect(admitted.rows).toEqual(expected.slice(start.rows.length, start.rows.length + admitted.rows.length));
    const third = decodeHint(room, admitted.card.content, admitted.evidence);
    expect(third).toEqual(guessed);
    const continued = await page(room, third, free);
    expect(continued.rows[0]).toBe(expected[start.rows.length + admitted.rows.length]);
    expect(room.run).toHaveBeenCalledTimes(2);
    expect(room.read).toHaveBeenCalledTimes(2);
    expect(room.scan).toHaveBeenCalledTimes(2);
  });
});
