import { gzipSync } from 'node:zlib';
import { decodeWorkshopPersistedSessionCheckpoint } from '@/application/services/workshop/WorkshopPersistedSession';
import { WorkshopRoomDeliveryService } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { parseWorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import { projectWorkshopMeasureHost } from '@/__tests__/infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import releasedRoom from '@/__tests__/fixtures/workshop-session-v2-before-category-search.json';
import { estimateTextTokens } from '@orchestration/RequestContextPreflight';
import { CadenceService } from '@services/measurement/CadenceService';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR } from '@messages/workshop/settings';
import type { WorkshopMeasureRequest } from '@shared/types/workshopCapabilities';
import { measurePersona } from './workshopMeasurePersonaFixture';

const guest = { kind: 'personaGuest', personaId: 'felix' } as const;
const name = 'Quennera';
const passage = name + ' glides.';
const path = 'Drafts/PrivateCadenceChapter.md';
const missingPath = 'Drafts/UnlistedCadenceChapter.md';
const table = gzipSync('PM-CADENCE\t2\t1\nglides\t1:2:2:Z\n');

function room(readAsset: (() => Promise<Uint8Array>) | null = async () => table) {
  const cadence = readAsset ? new CadenceService(readAsset, () => ({ [name]: 'K W EH1 N ER0 AH0' })) : undefined;
  const host = projectWorkshopMeasureHost(cadence);
  host.listGroupFiles.mockResolvedValue([{
    group: 'chapters', relativePath: path, absolutePath: host.secretRoot + '/' + path,
    workspaceFolderPath: host.secretRoot, sizeBytes: Buffer.byteLength(passage)
  }]);
  host.readFile.mockResolvedValue(Buffer.from(passage));
  const persona = measurePersona({ excerpt: passage });
  persona.run.mockImplementation((request, context) => host.measures.run(request, context));
  return { ...persona, host };
}

const fileScan = (catalogPath: string, view?: 'words'): WorkshopMeasureRequest => ({
  capability: 'measure.cadence', scopes: [{ kind: 'file', file: { group: 'chapters', path: catalogPath } }],
  ...(view ? { view, sentences: ['F1:S1'] } : {})
});
const guestCards = (session: WorkshopSessionService) =>
  new WorkshopRoomDeliveryService(session).prepareJoinSnapshot(guest, 'invitation').filter(turn => turn.capability);

function reopen(session: WorkshopSessionService) {
  const saved = parseWorkshopSessionStateV1(JSON.parse(JSON.stringify(session.exportCommittedState())));
  const reopened = new WorkshopSessionService(() => 10);
  reopened.hydrateCommittedState(saved, { host: 'host-reopened' }, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
  return reopened;
}

function completion(outcome: 'success' | 'rejected' | 'failed' | 'cancelled', metrics: string) {
  const header = '[WorkshopPersonaCapability] request=measure-turn persona=jill owner=host conversation=fresh ' +
    'capability=measure.cadence input=operation=measure.cadence scopes=1 targets=0 ';
  return header + 'outcome=' + outcome + ' capabilityOutcome=' + outcome +
    ' durationMs=<duration> partialFailures=0 measureMetrics=' + metrics;
}

function expectLogs(context: ReturnType<typeof room>, expected: string[]) {
  const lines = [...context.log.appendLine.mock.calls, ...context.host.logs.appendLine.mock.calls]
    .map(([line]) => String(line).replace(/durationMs=\d+/, 'durationMs=<duration>'));
  expect(lines).toEqual(expected);
  for (const secret of [name, passage, path, missingPath, context.host.secretRoot]) {
    expect(lines.join('\n')).not.toContain(secret);
  }
}

const emptyCounts = 'sources=n/a;omitted=n/a;rows=n/a;shown=n/a';

describe('measured cadence in a committed Workshop room', () => {
  it.each([undefined, 'words'] as const)('tallies the admitted %s view once and publishes its exact rows to the joining guest, including after reopen', async view => {
    const context = room();
    const { capability, session, tally } = context;
    const record = jest.spyOn(tally, 'add');
    const prepared = await capability.prepareEvidence(fileScan(path, view));
    expect(tally.snapshot()).toEqual({});
    expect(session.readRoomLedger().filter(turn => turn.capability)).toEqual([]);

    const admitted = prepared.settle();
    expect(admitted.evidence).toContain('status="success"');
    expect(admitted.evidence).toContain('F1:S1 · syllables 4');
    expect(admitted.evidence).toContain('<metadata>');
    expect(admitted.deliveredSources).toEqual([]);
    expect(record.mock.calls).toEqual([['requested.measure', admitted.evidence]]);
    expect(Object.entries(tally.snapshot())).toEqual([['requested.measure', estimateTextTokens(admitted.evidence)]]);

    const refused = await capability.fulfill(fileScan(missingPath));
    expect(refused.evidence).toContain('status="rejected"');
    expect(guestCards(session)).toEqual([]);
    const reply = session.completeRun('measure-turn', 'The sentence has four syllables.', undefined, false, 'host-saved')!;
    const shared = guestCards(session);
    expect(shared).toHaveLength(1);
    const [card] = shared;
    expect(card).toMatchObject({
      artifact: 'measure_cadence',
      capability: { operation: 'measure.cadence', status: 'success', publishedWithTurnId: reply.id, invokedBy: { kind: 'host' } }
    });
    expect(card.content).toContain('F1:S1 · syllables 4');
    if (view === 'words') {
      expect(card.content).toContain(name);
    } else {
      expect(card.content).not.toContain(name);
    }
    const ledgerCard = session.readRoomLedger().find(turn => turn.id === card.id)!;
    expect(card.content).toBe(ledgerCard.content);
    expect(guestCards(reopen(session))).toEqual(shared);
    const rows = card.capability!.metadata!.rows;
    expect(rows).toEqual(expect.any(Number));
    expectLogs(context, [
      completion('success', `sources=1;omitted=0;rows=${rows};shown=${rows}`),
      completion('rejected', emptyCounts)
    ]);
  });

  it('explains a missing sentence selection in both the model correction and the private receipt', async () => {
    const context = room();
    const { capability, session } = context;
    const rejection = capability.inspectRequest('<prose-minion-tool-call name="measure.cadence"><excerpt/><view>words</view></prose-minion-tool-call>');
    if (rejection.kind !== 'invalid') { throw new Error('The words view requires an explicit sentence selection'); }
    const correction = 'For the words view, include at least one sentence ID from the same sources.';
    expect(await capability.invalidRequestInstruction(rejection)).toContain(correction);
    expect(capability.handleInvalidRequest(rejection)).toHaveLength(1);
    const card = session.readRoomLedger().at(-1)!;
    expect(card.capability?.status).toBe('rejected');
    expect(card.content).toContain(correction);
    expect(context.run).not.toHaveBeenCalled();
    expect(guestCards(session)).toEqual([]);
  });

  it('keeps a settled result private when its run is superseded before the reply commits', async () => {
    const { capability, session } = room();
    const delivered = await capability.fulfill(fileScan(path));
    expect(delivered.evidence).toContain('status="success"');
    session.abandonRun('measure-turn');
    session.beginPersonaMessage('replacement', 'What else?');
    expect(session.completeRun('measure-turn', 'A stale answer.')).toBeUndefined();
    expect(session.completeRun('replacement', 'A different reply.', undefined, false, 'host-saved')).toBeDefined();
    const card = session.readRoomLedger().find(turn => turn.artifact === 'measure_cadence');
    expect(card?.capability?.status).toBe('success');
    expect(card?.capability?.publishedWithTurnId).toBeUndefined();
    expect(guestCards(session)).toEqual([]);
    expect(guestCards(reopen(session))).toEqual([]);
  });

  it.each(['failed', 'cancelled'] as const)('keeps a %s dictionary read out of guest evidence and logs only the outcome and counts', async outcome => {
    const read = jest.fn<Promise<Uint8Array>, []>();
    const context = room(read);
    read.mockImplementation(async () => {
      if (outcome === 'cancelled') {
        context.controller.abort();
      }
      throw new Error(`${context.host.secretRoot}/${path}: ${passage}`);
    });
    const delivered = await context.capability.fulfill(fileScan(path));
    expect(read).toHaveBeenCalledTimes(1);
    expect(delivered.evidence).toContain(`status="${outcome}"`);
    expect(delivered.evidence).toContain(outcome === 'failed' ? 'The host could not complete this measurement.' : 'Measurement cancelled.');
    for (const secret of [path, name, passage, context.host.secretRoot]) {
      expect(delivered.evidence).not.toContain(secret);
    }
    expect(context.session.readRoomLedger().find(turn => turn.artifact === 'measure_cadence')?.capability?.status).toBe(outcome);
    context.session.completeRun('measure-turn', 'No scan available.', undefined, false, 'host-saved');
    expect(guestCards(context.session)).toEqual([]);
    expectLogs(context, [completion(outcome, emptyCounts)]);
  });

  it('reports an unavailable cadence engine before any project file is listed or read', async () => {
    const context = room(null);
    const delivered = await context.capability.fulfill(fileScan(path));
    expect(delivered.evidence).toContain('status="failed"');
    expect(delivered.evidence).not.toContain(path);
    expect(context.host.listGroupFiles).not.toHaveBeenCalled();
    expect(context.host.readFile).not.toHaveBeenCalled();
    expectLogs(context, [completion('failed', emptyCounts)]);
  });

  it('reopens the historical Brass lamp checkpoint with its original evidence', () => {
    const state = decodeWorkshopPersistedSessionCheckpoint(releasedRoom).session.workshop;
    const restored = new WorkshopSessionService(() => 10);
    restored.hydrateCommittedState(state, { host: 'host-reopened' }, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    const turns = restored.readRoomLedger();
    expect(turns.map(turn => turn.content)).toEqual(releasedRoom.workshop.turns.map(turn => turn.content));
    expect(turns.some(turn => turn.capability?.operation === 'measure.cadence')).toBe(false);
    expect(turns).toHaveLength(4);
  });
});
