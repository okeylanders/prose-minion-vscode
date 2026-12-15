import { createRecallRunHarness, recallCall as call } from '../recall/workshopRecallRunHarness';
import { groupListingOver } from '../resource/groupListingFixtures';
import { isWorkshopPublishableCapabilityEvidence, workshopTurnAudience } from '@/application/services/workshop/WorkshopRoomAudience';
import { projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { savedReportReference } from '@/application/services/workshop/saved/WorkshopSavedXmlCodec';

const uuid = '0a1b2c3d-0000-4000-8000-000000000001';
const path = 'author-marker.md';
const file = { group: 'chapters' as const, path, absolutePath: '/novel/' + path, sizeBytes: 200 };
const entry = { id: 'dict-hist-1797300000000-' + uuid, createdAt: new Date(0).toISOString(),
  request: { word: 'guest-marker', sourceUri: 'file:///secret' }, result: 'entry-marker' };
const report = { id: uuid, createdAt: entry.createdAt, toolId: 'continuity', markdown: 'host-marker <em>original</em>', origin: 'workshop' };

it('keeps saved reads private through a host and guest run, transcript, checkpoint and reopen', async () => {
  const dictionaryHistory = {
    record: jest.fn(), get: jest.fn().mockResolvedValue(entry),
    snapshot: jest.fn().mockResolvedValue({ entries: [{ ...entry, word: entry.request.word }] }),
    searchDefinitions: jest.fn().mockResolvedValue({ matches: [{ id: entry.id }] })
  };
  const reports = {
    count: jest.fn(), workshop: jest.fn(), completed: jest.fn(), open: jest.fn().mockResolvedValue({ report, standing: 'current' }),
    list: jest.fn().mockResolvedValue({ entries: [{ ...report, standing: 'current' }], total: 1 })
  };
  const room = createRecallRunHarness({
    dictionaryHistory, reports, sources: { ...groupListingOver(() => [file]),
      createProvider: jest.fn().mockResolvedValue({ listResources: () => [file] }) }
  });
  try {
    const { session, coordinator, manager, log } = room;
    await coordinator.initialize();
    session.setSessionScope('open');
    const id = savedReportReference(file.group, file.path, report.id);
    const reply = await room.host('h1', 'Review the existing report.', [
      call('reports.catalog', '<path group="chapters">' + path + '</path>'),
      call('reports.read', '<id>' + id + '</id>'),
      'I checked the saved report.'
    ]);
    await room.join('cliff', 'g1', 'Check the existing lookup.', [
      call('dictionary.history', '<query>guest-marker</query>'),
      call('dictionary.entry', '<id>' + entry.id + '</id>'),
      'I checked the entry.'
    ]);

    const cards = () => session.readRoomLedger().filter(turn => turn.capability);
    const summarize = () => cards().map(turn => [turn.artifact, turn.capability!.status, turn.capability!.invokedBy.kind]);
    const expected = [
      ['reports_catalog', 'success', 'host'], ['reports_read', 'success', 'host'],
      ['dictionary_history', 'success', 'personaGuest'], ['dictionary_entry', 'success', 'personaGuest']
    ];
    expect(summarize()).toEqual(expected);
    for (const card of cards()) {
      expect(card.model).toBeUndefined();
      expect(card.capability!.publishedWithTurnId).toBeUndefined();
      expect(isWorkshopPublishableCapabilityEvidence(card.capability!)).toBe(false);
      expect(workshopTurnAudience({ ...card, capability: { ...card.capability!, publishedWithTurnId: reply.id } }))
        .toEqual({ kind: 'private', principal: card.capability!.invokedBy });
    }
    const host = session.getHostConversationId()!;
    const guest = session.getPersonaGuestConversationId('cliff')!;
    for (const conversation of [host, guest]) { expect(manager.getContextSources(conversation)).toEqual([]); }
    expect(JSON.stringify(manager.getMessages(host))).toContain('host-marker &lt;em&gt;original&lt;/em&gt;');
    expect(JSON.stringify(manager.getMessages(host))).not.toContain('entry-marker');
    expect(JSON.stringify(manager.getMessages(guest))).toContain('entry-marker');
    expect(JSON.stringify(manager.getMessages(guest))).not.toContain('host-marker');
    expect(room.sent.join(' ')).not.toMatch(/file:\/\/\/secret|\/novel/);
    expect(JSON.stringify(cards().map(turn => projectWorkshopTranscriptTurn(turn)))).not.toContain('-marker');
    expect(JSON.stringify((log.appendLine as jest.Mock).mock.calls)).not.toMatch(/-marker|dict-hist-|file:\/\/|\/novel/);

    const saved = await coordinator.saveNamed('Private checks');
    await coordinator.resetSession({ start: 'full-reset' });
    expect(cards()).toEqual([]);
    await coordinator.openNamed(saved.sessionId);
    expect(summarize()).toEqual(expected);
    expect(reports.workshop).not.toHaveBeenCalled();
    expect(reports.completed).not.toHaveBeenCalled();
    expect(dictionaryHistory.record).not.toHaveBeenCalled();
    expect(dictionaryHistory.get).toHaveBeenCalledTimes(1);
    expect(reports.open).toHaveBeenCalledTimes(1);
  } finally { room.dispose(); }
});
