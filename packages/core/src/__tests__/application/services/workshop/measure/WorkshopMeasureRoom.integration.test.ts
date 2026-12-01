import { projectWorkshopJoinSnapshotTurns } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { projectWorkshopMeasureHost } from '@/__tests__/infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { measurePersona } from './workshopMeasurePersonaFixture';

describe('real measurements in a Workshop room', () => {
  it('fits quoted rows, follows the frozen table, and shares admitted pages with the next guest on commit', async () => {
    const host = projectWorkshopMeasureHost();
    const term = 'TeacupPrivate';
    const excerpt = `Alice & the Hare, carrying a ${term}, left.`;
    const sentences = Array.from({ length: 30 }, (_, index) => `The Rabbit watched the hidden clock tick ${index + 1} times.`);
    const { capability, session, run, log, tally } = measurePersona({ excerpt, selectedTexts: [{ content: sentences.join(' ') }] });
    run.mockImplementation((request, context) => host.measures.run(request, context));
    const guest = { kind: 'personaGuest', personaId: 'cliff' } as const;
    const guestCards = () => projectWorkshopJoinSnapshotTurns(session.readRoomLedger(), guest).filter(turn => turn.capability);
    const scopes = '<excerpt/><selectedText/><group>chapters</group><path group="chapters">one.md</path>';
    const requestOf = (xml: string) => {
      const parsed = capability.inspectRequest(xml);
      if (parsed.kind !== 'request') throw new Error('Expected a valid measurement request');
      return parsed.request;
    };
    const window = { contextLength: 4_000, requestTokens: 2_000, outputTokens: 500, headroomTokens: 100, freeInputTokens: 1_400 };
    const allowance = Math.floor(window.freeInputTokens / 2);
    const stats = requestOf(`<prose-minion-tool-call name="measure.stats">${scopes}<view>sentences</view></prose-minion-tool-call>`);
    const first = await capability.fulfill(stats, window);
    expect(first.evidence).toContain('Alice \\u0026 the Hare');
    expect(first.evidence).toContain('&lt;prose-minion-tool-call');
    expect(first.evidence).toContain('quoted project text');
    expect(first.evidence).toContain('Unreadable sources omitted: 1');
    expect(first.inferenceCalls).toBeUndefined();
    expect(tally.snapshot()['requested.measure']).toBe(estimateTextTokens(first.evidence));
    expect(guestCards()).toEqual([]);

    let page = first;
    let cards = session.readRoomLedger().filter(turn => turn.capability);
    const ids: string[] = [];
    for (;;) {
      expect(estimateTextTokens(page.evidence)).toBeLessThanOrEqual(allowance);
      const card = cards[cards.length - 1];
      expect(card.capability?.metadata?.shown).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopMeasure.rows);
      const pageIds = [...card.content.matchAll(/^F\d+:S\d+\b/gm)].map(match => match[0]);
      expect(pageIds.length).toBeGreaterThan(0);
      ids.push(...pageIds);
      const hint = card.content.split('\n').find(line => line.startsWith('<prose-minion-tool-call'));
      if (!hint) break;
      expect(cards.length).toBeLessThan(sentences.length + 2);
      page = await capability.fulfill(requestOf(hint), window);
      cards = session.readRoomLedger().filter(turn => turn.capability);
    }
    expect(ids).toEqual(['F1:S1', ...sentences.map((_, index) => `F2:S${index + 1}`), 'F3:S1']);
    expect(host.listGroupFiles).toHaveBeenCalledTimes(1);
    expect(host.readFile).toHaveBeenCalledTimes(2);

    const search = requestOf(`<prose-minion-tool-call name="measure.search">${scopes}<target>${term}</target></prose-minion-tool-call>`);
    const counted = await capability.fulfill(search, window);
    expect(counted.evidence).toContain(`${term}: 1 occurrence`);
    expect(counted.usage).toBeUndefined();
    expect(guestCards()).toEqual([]);
    const reply = session.completeRun('measure-turn', 'I found one.', undefined, false, 'host-conversation')!;
    const shared = guestCards();
    expect(shared).toHaveLength(cards.length + 1);
    expect(shared.every(turn => turn.capability?.publishedWithTurnId === reply.id)).toBe(true);
    expect(shared.map(turn => turn.content)).toEqual(session.exportCommittedState().turns.filter(turn => turn.capability).map(turn => turn.content));
    expect(shared[0].content).toContain('Alice \\u0026 the Hare');
    const logs = JSON.stringify([host.logs.appendLine.mock.calls, log.appendLine.mock.calls]);
    expect(logs).toContain('measureMetrics=');
    for (const privateText of [term, 'hidden clock', 'Alice &', 'one.md', 'broken.md', host.secretRoot]) {
      expect(logs).not.toContain(privateText);
    }
    expect(host.editor.currentSelection).not.toHaveBeenCalled();
  });
});
