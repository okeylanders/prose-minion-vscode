import { projectWorkshopJoinSnapshotTurns } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ConversationManager } from '@orchestration/ConversationManager';
import type { OpenRouterMessage } from '@providers/OpenRouterChatContracts';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { projectWorkshopMeasureHost } from '@/__tests__/infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { measurePersona } from './workshopMeasurePersonaFixture';

describe('real measurements in a Workshop room', () => {
  it('reads all 280 sentences of a 4,200-word chapter through a single 200k-window Workshop turn', async () => {
    const sentences = Array.from({ length: 280 }, (_, index) =>
      `At dawn the curious hare carried parcel ${index + 1} through the garden and waited for Alice.`);
    const chapter = sentences.join(' ');
    expect(chapter.split(/\s+/)).toHaveLength(4200);
    const host = projectWorkshopMeasureHost();
    host.readFile.mockResolvedValue(Buffer.from(chapter));
    const { capability, run, session, log } = measurePersona();
    run.mockImplementation(host.measures.run.bind(host.measures));

    const pageFrames: string[] = [];
    const first = '<prose-minion-tool-call name="measure.stats"><path group="chapters">one.md</path><view>sentences</view></prose-minion-tool-call>';
    // The model double copies only a continuation it actually received as evidence.
    const createChatCompletion = jest.fn(async (messages: OpenRouterMessage[]) => {
      const evidence = messages[messages.length - 1].content;
      pageFrames.push(evidence);
      const hint = /&lt;prose-minion-tool-call name="measure.stats"&gt;&lt;cursor&gt;[^&]+&lt;\/cursor&gt;&lt;\/prose-minion-tool-call&gt;/.exec(evidence);
      return { content: hint ? hint[0].replace(/&lt;/g, '<').replace(/&gt;/g, '>') : 'Finished the chapter.' };
    }).mockResolvedValueOnce({ content: first });
    const modelWindow = jest.spyOn(OpenRouterModels, 'getCachedContextLength').mockReturnValue(200_000);
    const reads = jest.spyOn(capability, 'prepareEvidence');
    const engine = new AgentRunEngine({ createChatCompletion } as never, new ConversationManager(), undefined, log);
    try {
      const result = await engine.runInitial({ toolName: 'host', systemMessage: 'Workshop', userMessage: 'Count every sentence.',
        policy: AGENT_RUN_POLICIES.workshopHost, capability });
      expect(result.content).toBe('Finished the chapter.');
      const pages = session.readRoomLedger().filter(turn => turn.capability);
      expect(pages.map(page => page.capability?.status)).toEqual(['partial', 'success']);
      expect(pages.map(page => page.capability?.metadata?.shown)).toEqual([200, 81]);
      expect(pages.map(page => page.capability?.metadata?.rows)).toEqual([281, 281]);
      expect(pages[0].content).toContain('Rows 1–200 of 281.');
      expect(pages[1].content).toContain('Rows 201–281 of 281.');
      expect(pages[1].content).not.toContain('<cursor>');
      const idsAndWordCounts = pages.flatMap(page => [...page.content.matchAll(/^F1:S(\d+) · words (\d+) ·/gm)]
        .map(match => [Number(match[1]), Number(match[2])]));
      expect(idsAndWordCounts).toEqual(sentences.map((_, index) => [index + 1, 15]));
      expect(host.readFile).toHaveBeenCalledTimes(1);
      expect(run).toHaveBeenCalledTimes(1);
      expect(reads).toHaveBeenCalledTimes(2);
      expect(pageFrames).toHaveLength(2);
      for (const [index, frame] of pageFrames.entries()) {
        const window = reads.mock.calls[index][1]!;
        expect(window.contextLength).toBe(200_000);
        expect(estimateTextTokens(frame)).toBeLessThanOrEqual(Math.floor(window.freeInputTokens / 2));
      }
    } finally {
      engine.dispose();
      modelWindow.mockRestore();
    }
  });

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
