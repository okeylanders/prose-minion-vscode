import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WorkshopMeasureCapability } from '@/application/services/workshop/measure/WorkshopMeasureCapability';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopCapabilityResult, WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';

const first: WorkshopMeasureFirstRequest = { capability: 'measure.stats', scopes: [{ kind: 'excerpt' }], view: 'sentences' };
const room = { excerpt: 'Alice paused.', selectedTexts: [], signal: new AbortController().signal };
const codec = new WorkshopCapabilityXmlCodec();
const windowOf = (freeInputTokens: number) => ({ contextLength: freeInputTokens, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens });

function resume(result: WorkshopCapabilityResult) {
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
    const rows = Array.from({ length: 56 }, (_, i) => `F1:S${i + 1} “<Alice> & the Hare”`);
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
