import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { parseWorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import { WorkshopRoomDeliveryService } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { createFakeFileSystem, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { projectWorkshopMeasureHost } from '@/__tests__/infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { measurePersona } from './workshopMeasurePersonaFixture';

const guest = { kind: 'personaGuest', personaId: 'felix' } as const;
const shared = (room: WorkshopSessionService) =>
  new WorkshopRoomDeliveryService(room).prepareJoinSnapshot(guest, 'invitation').filter(turn => turn.capability);

function statsRoom(selections: NonNullable<Parameters<typeof measurePersona>[0]>['selectedTexts']) {
  const room = measurePersona({ excerpt: 'The tea was cold.', selectedTexts: selections });
  const fileSystem = createFakeFileSystem();
  const workspace = createFakeWorkspace();
  const resolver = new ProjectScopeFiles({
    fileSystem, workspace, limits: PROMPT_BUDGETS.workshopMeasure,
    editor: { currentSelection: jest.fn() },
    listing: { listGroupFiles: jest.fn(), listPatternFiles: jest.fn(), matchPatterns: jest.fn() }
  });
  const measurements = new ProjectWorkshopMeasures(resolver, new ProseStatsService(fileSystem, workspace, room.log),
    { analyze: jest.fn() }, { analyze: jest.fn() }, { searchFrozenWords: jest.fn() }, { enrichWithStandards: async stats => stats });
  room.run.mockImplementation(measurements.run.bind(measurements));
  return room;
}

describe('the extent of the text a measure actually received', () => {
  it('keeps the pinned excerpt extent on every page and on the committed and restored cards', async () => {
    const sentenceCount = 26;
    const text = 'PrivateDormouse slept. '.repeat(sentenceCount).trim();
    const truncation = { pinnedWords: sentenceCount * 2, totalWords: 14000 };
    const host = projectWorkshopMeasureHost();
    const { capability, session, run, log } = measurePersona({
      excerpt: { text, truncation, source: { kind: 'file', sourceUri: 'file:///private/one.md', relativePath: 'one.md' } }
    });
    run.mockImplementation(host.measures.run.bind(host.measures));
    const window = { contextLength: 4000, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens: 750 };
    let page = await capability.fulfill({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'excerpt' }] }, window);
    const ids: string[] = [];
    for (let pages = 1; ; pages++) {
      expect(page.evidence).toContain('status="partial"');
      expect(page.evidence).toContain('use its catalog &lt;path&gt; alone');
      const card = session.readRoomLedger().at(-1)!;
      ids.push(...card.content.match(/^F1:S\d+/gm) ?? []);
      expect(card.content).toContain('only its pinned slice (the first 52 of 14000 words)');
      expect(card.capability?.metadata?.clippedExcerpt).toEqual(truncation);
      const hint = card.content.split('\n').find(line => line.startsWith('<prose-minion-tool-call'));
      if (!hint) {
        expect(pages).toBeGreaterThan(1);
        break;
      }
      expect(pages).toBeLessThan(sentenceCount);
      const decoded = capability.inspectRequest(hint);
      if (decoded.kind !== 'request') { throw new Error('Could not decode the printed excerpt continuation'); }
      page = await capability.fulfill(decoded.request, window);
    }
    expect(ids).toEqual(Array.from({ length: sentenceCount }, (_, index) => `F1:S${index + 1}`));
    expect(run).toHaveBeenCalledTimes(1);
    expect(host.readFile).not.toHaveBeenCalled();
    expect(shared(session)).toEqual([]);
    const reply = session.completeRun('measure-turn', 'I measured the pinned slice.', undefined, false, 'host-excerpt')!;
    const cards = shared(session);
    expect(cards).toHaveLength(session.readRoomLedger().filter(turn => turn.capability).length);
    for (const card of cards) {
      expect(card.capability).toMatchObject({ status: 'partial', publishedWithTurnId: reply.id, metadata: { clippedExcerpt: truncation } });
    }
    const state = parseWorkshopSessionStateV1(JSON.parse(JSON.stringify(session.exportCommittedState())));
    const restored = new WorkshopSessionService(() => 8);
    restored.hydrateCommittedState(state, { host: 'restored' }, session.getConversationBehavior());
    expect(shared(restored)).toEqual(cards);
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toMatch(/PrivateDormouse|one\.md/);
  });

  it('counts overlapping scopes separately and reports only the extents included in a call', async () => {
    const host = projectWorkshopMeasureHost();
    const truncation = { pinnedWords: 2, totalWords: 4 };
    const { capability, session, run } = measurePersona({
      excerpt: { text: 'Rabbit ran.', truncation, source: { kind: 'file', sourceUri: 'file:///private/one.md', relativePath: 'one.md' } },
      selectedTexts: [{ content: 'Rabbit', truncation: { keptWords: 1, totalWords: 3 } }]
    });
    host.readFile.mockResolvedValue(Buffer.from('Rabbit ran. Hare slept.'));
    run.mockImplementation(host.measures.run.bind(host.measures));
    const file = { kind: 'file', file: { group: 'chapters', path: 'one.md' } } as const;
    const mixed = await capability.fulfill({ capability: 'measure.stats', scopes: [{ kind: 'excerpt' }, { kind: 'selectedText' }, file] });
    expect(mixed.evidence).toContain('Words: 7');
    expect(mixed.evidence).toContain('the first 2 of 4 words');
    expect(mixed.evidence).toContain('attached slice (1 of 3 words)');
    expect(session.readRoomLedger().at(-1)!.capability?.metadata).toMatchObject({
      sources: 3, clippedExcerpt: truncation, clippedSelections: [{ selection: 1, keptWords: 1, totalWords: 3 }]
    });
    const whole = await capability.fulfill({ capability: 'measure.stats', scopes: [file], view: 'sentences' });
    expect(whole.evidence).toContain('status="success"');
    expect(whole.evidence).toContain('F1:S2');
    expect(whole.evidence).not.toMatch(/pinned slice|attached slice/);
    const metadata = session.readRoomLedger().at(-1)!.capability?.metadata;
    expect(metadata).not.toHaveProperty('clippedExcerpt');
    expect(metadata).not.toHaveProperty('clippedSelections');
  });

  it('publishes and restores the count for the attached slice with its original word extent', async () => {
    const kept = 'PrivateHare followed.';
    const { capability, session, log } = statsRoom([
      { content: 'Tea.' }, { content: kept, truncation: { keptWords: 2, totalWords: 17 } }
    ]);
    const { evidence } = await capability.fulfill({ capability: 'measure.stats', scopes: [{ kind: 'selectedText' }] });
    expect(evidence).toContain('Words: 3');
    expect(evidence).toContain('Selected Text 2 was clipped.');
    expect(evidence).toContain('attached slice (2 of 17 words)');
    expect(shared(session)).toEqual([]);
    const reply = session.completeRun('measure-turn', 'Three words were attached.', undefined, false, 'host-before')!;
    const cards = shared(session);
    expect(cards).toHaveLength(1);
    expect(cards[0].capability).toMatchObject({
      operation: 'measure.stats', status: 'partial', publishedWithTurnId: reply.id,
      metadata: { sources: 2, omitted: 0, clippedSelections: [{ selection: 2, keptWords: 2, totalWords: 17 }] }
    });
    expect(cards[0].content).toContain('attached slice (2 of 17 words)');
    expect(JSON.stringify(cards[0].capability!.metadata)).not.toContain('PrivateHare');
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toContain('PrivateHare');
    const state = parseWorkshopSessionStateV1(JSON.parse(JSON.stringify(session.exportCommittedState())));
    const restored = new WorkshopSessionService(() => 8);
    restored.hydrateCommittedState(state, { host: 'host-after' }, session.getConversationBehavior());
    expect(shared(restored)).toEqual(cards);
  });

  it('keeps the captured extent on later pages and leaves other scopes and complete selections alone', async () => {
    const count = 26; // The small window below forces paging independently of the family row cap.
    const clipped = { content: 'Tea. '.repeat(count), truncation: { keptWords: count, totalWords: count + 7 } };
    const { capability, session, run } = statsRoom([clipped]);
    const window = { contextLength: 4_000, requestTokens: 0, outputTokens: 0, headroomTokens: 0, freeInputTokens: 750 };
    let page = await capability.fulfill({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'selectedText' }] }, window);
    const sentenceIds: string[] = [];
    const hints = new Set<string>();
    for (;;) {
      expect(page.evidence).toContain(`attached slice (${count} of ${count + 7} words)`);
      expect(page.evidence).toContain('status="partial"');
      const content = session.readRoomLedger().at(-1)!.content;
      sentenceIds.push(...content.match(/^F1:S\d+/gm) ?? []);
      const hint = content.split('\n').find(line => line.startsWith('<prose-minion-tool-call'));
      if (!hint) {
        expect(page.evidence).not.toContain('&lt;cursor&gt;');
        break;
      }
      expect(hints.has(hint)).toBe(false);
      hints.add(hint);
      expect(hints.size).toBeLessThanOrEqual(count);
      const decoded = capability.inspectRequest(hint);
      if (decoded.kind !== 'request') { throw new Error('Could not decode the printed continuation'); }
      page = await capability.fulfill(decoded.request, window);
    }
    expect(hints.size).toBeGreaterThan(0);
    expect(sentenceIds).toEqual(Array.from({ length: count }, (_, index) => `F1:S${index + 1}`));
    expect(run).toHaveBeenCalledTimes(1);

    const unrelated = await capability.fulfill({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'excerpt' }] });
    expect(unrelated.evidence).toContain('status="success"');
    expect(session.readRoomLedger().at(-1)?.capability?.metadata).not.toHaveProperty('clippedSelections');
    const complete = statsRoom([{ content: 'Whole selection.' }]);
    const measured = await complete.capability.fulfill({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'selectedText' }] });
    expect(measured.evidence).toContain('status="success"');
    expect(measured.evidence).not.toContain('clipped');
  });
});
