import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { parseWorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import { WorkshopRoomDeliveryService } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { createFakeFileSystem, createFakeWorkspace } from '@/__tests__/mocks/platform';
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

describe('the extent of Selected Text a measure actually received', () => {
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
    const count = PROMPT_BUDGETS.workshopMeasure.rows + 2;
    const clipped = { content: 'Tea. '.repeat(count), truncation: { keptWords: count, totalWords: count + 7 } };
    const { capability, session, run } = statsRoom([clipped]);
    const { evidence } = await capability.fulfill({ capability: 'measure.stats', view: 'sentences', scopes: [{ kind: 'selectedText' }] });
    const cursor = /&lt;cursor&gt;([^&]+)&lt;\/cursor&gt;/.exec(evidence)?.[1];
    if (!cursor) { throw new Error('The first page must carry a continuation'); }
    const last = await capability.fulfill({ capability: 'measure.stats', cursor });
    expect(last.evidence).toContain(`attached slice (${count} of ${count + 7} words)`);
    expect(last.evidence).toContain('status="partial"');
    expect(last.evidence).not.toContain('&lt;cursor&gt;');
    expect(run).toHaveBeenCalledTimes(1);

    const unrelated = await capability.fulfill({ capability: 'measure.stats', scopes: [{ kind: 'excerpt' }] });
    expect(unrelated.evidence).toContain('status="success"');
    expect(session.readRoomLedger().at(-1)?.capability?.metadata).not.toHaveProperty('clippedSelections');
    const complete = statsRoom([{ content: 'Whole selection.' }]);
    const measured = await complete.capability.fulfill({ capability: 'measure.stats', scopes: [{ kind: 'selectedText' }] });
    expect(measured.evidence).toContain('status="success"');
    expect(measured.evidence).not.toContain('clipped');
  });
});
