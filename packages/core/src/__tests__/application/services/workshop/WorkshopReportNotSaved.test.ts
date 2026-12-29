/** Why a Workshop report has no saved copy (ADR 2026-12-15 D4b): the writer's own Tools run, the turn's field, the file and the transcript. */
import { TextEncoder } from 'node:util';
import { MessageType, type WorkshopTurn } from '@messages';
import { SavedReports } from '@/application/services/savedReports/SavedReports';
import { SavedReportStore } from '@/infrastructure/storage/SavedReportStore';
import { projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';
import {
  decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import { SavedReportFileSystem } from '@/__tests__/mocks/SavedReportFileSystem';
import { createFakeEditorContext, createFakeSettings, createFakeShellService, createFakeWorkspace } from '@/__tests__/mocks/platform';
import { createWorkshopRouteTestHarness, message } from '@/__tests__/application/handlers/domain/workshop/WorkshopRouteTestHarness';

const path = '/novel/alice.md';
const sourceUri = 'file:///novel/alice.md';
const text = 'Alice waited by the door.';

async function room(excerptText = text) {
  const fileSystem = new SavedReportFileSystem();
  const write = (value: string) => { fileSystem.files.set(path, new TextEncoder().encode(value)); };
  write(text);
  const workspace = createFakeWorkspace({ workspaceFolders: () => [{ name: 'Novel', path: '/novel' }] });
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const settings = createFakeSettings();
  const shell = createFakeShellService({ showWarningMessage: jest.fn().mockResolvedValue(undefined) });
  const reports = new SavedReports(new SavedReportStore(fileSystem, workspace, log),
    { fileSystem, workspace, editor: createFakeEditorContext(), shell, settings, log }, () => undefined);
  const harness = createWorkshopRouteTestHarness({ toolReports: reports });
  harness.service.analyzeProse.mockImplementation(async () => ({
    toolName: 'prose_analysis', content: 'A measured pause.', timestamp: new Date('2026-12-29T12:00:00Z'), conversationId: 'tool-conv',
    model: { scope: 'assistant', requestedModelId: 'requested', servedModelIds: ['served'] }, replySource: 'provider', finishReason: 'stop'
  }) as never);
  harness.session.setExcerpt({ text: excerptText, source: { kind: 'file', sourceUri, relativePath: 'alice.md' } } as never);
  const run = async () => {
    await harness.router.route(message(MessageType.WORKSHOP_RUN_TOOL, { toolId: 'prose' }) as never);
    await reports.list(path);
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  const report = () => harness.session.readRoomLedger().find(turn => turn.artifact === 'tool_report');
  return { ...harness, reports, settings, write, run, report };
}

describe('a tool the writer runs from the Workshop', () => {
  it('saves its report on the excerpt’s file, and says nothing', async () => {
    const { run, reports, report } = await room();
    await run();
    expect((await reports.list(path))?.entries).toMatchObject([{ toolId: 'prose', origin: 'workshop', standing: 'current' }]);
    expect(report()).not.toHaveProperty('reportNotSaved');
  });

  it('says why when the excerpt is an earlier version, and shows it with the room', async () => {
    const { run, write, reports, report, postMessage } = await room();
    write('Alice opened the door.');
    await run();
    expect((await reports.list(path))?.total).toBe(0);
    expect(report()?.reportNotSaved).toBe('text-mismatch');
    const state = postMessage.mock.calls.map(([posted]) => posted).filter(posted => posted.type === MessageType.WORKSHOP_SESSION_STATE).at(-1);
    expect(JSON.stringify(state)).toContain('"reportNotSaved":"text-mismatch"');
  });

  it('sends nothing when the run is stopped while its file is checked', async () => {
    const { run, reports, service, report, router, posted } = await room();
    const workshop = reports.workshop.bind(reports);
    jest.spyOn(reports, 'workshop').mockImplementationOnce(async (...input) => {
      const { requestId } = posted(MessageType.STREAM_STARTED)[0].payload;
      await router.route(message(MessageType.CANCEL_WORKSHOP_REQUEST, { requestId, domain: 'workshop' }) as never);
      return workshop(...input);
    });
    await run();
    expect(service.analyzeProse).not.toHaveBeenCalled();
    expect(report()).toBeUndefined();
    expect(posted(MessageType.STREAM_COMPLETE).map(each => each.payload.cancelled)).toEqual([true]);
  });

  it('saves nothing for a run that returned no report, and says nothing about it', async () => {
    const { run, reports, service, session } = await room();
    service.analyzeProse.mockImplementationOnce(async () => ({
      toolName: 'prose_analysis', content: 'The model spent it all thinking.', timestamp: new Date(), replySource: 'host-fallback', finishReason: 'length'
    }) as never);
    const completed = jest.spyOn(reports, 'completed');
    await run();
    expect(completed).not.toHaveBeenCalled();
    expect(session.readRoomLedger().some(turn => turn.reportNotSaved)).toBe(false);
  });

  it('saves nothing for a report the room no longer waits for', async () => {
    const { run, reports, service, session, report, posted } = await room();
    const answer = service.analyzeProse.getMockImplementation()!;
    service.analyzeProse.mockImplementationOnce(async (...input) => {
      session.abandonRun(posted(MessageType.STREAM_STARTED)[0].payload.requestId);
      return answer(...input);
    });
    await run();
    expect((await reports.list(path))?.total).toBe(0);
    expect(report()).toBeUndefined();
  });

  it('leaves another room’s turn alone when a save settles late', async () => {
    const { run, session, report } = await room();
    await run();
    const { id } = report()!;
    expect(session.recordReportNotSaved(session.readRoomRevision() + 1, id, 'save-failed')).toBe(false);
    expect(session.recordReportNotSaved(session.readRoomRevision(), 'turn-99', 'save-failed')).toBe(false);
    expect(report()).not.toHaveProperty('reportNotSaved');
    expect(session.recordReportNotSaved(session.readRoomRevision(), id, 'save-failed')).toBe(true);
    expect(report()?.reportNotSaved).toBe('save-failed');
  });
});

describe('the field in a session file (ADR 2026-07-30)', () => {
  const prior = (suffix: string) => JSON.parse(JSON.stringify(require('../../../fixtures/workshop-session-v2-before-description' + suffix + '.json')));

  it.each(['', '-rolling'])('reads and reserializes the earlier%s session, and round-trips the field on its report alone', suffix => {
    const saved = prior(suffix);
    expect(JSON.stringify(saved)).not.toContain('reportNotSaved');
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    const turns: WorkshopTurn[] = saved.workshop.turns;
    const report = turns.find(turn => turn.artifact === 'tool_report')!;
    report.reportNotSaved = 'text-mismatch';
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    expect(decodeWorkshopPersistedSessionCheckpoint(saved).session.workshop.turns).toEqual(turns);
    for (const bad of ['', 'no-source', 'saving-off', 'toString', true, { reason: 'text-mismatch' }]) {
      report.reportNotSaved = bad as never;
      expect(() => parseWorkshopPersistedSession(saved)).toThrow(/reportNotSaved/);
    }
    delete report.reportNotSaved;
    turns.find(turn => turn.role === 'user')!.reportNotSaved = 'text-mismatch';
    expect(() => parseWorkshopPersistedSession(saved)).toThrow(/reportNotSaved/);
  });
});

it('stays out of the transcript, so export and recall never carry it', () => {
  const turn = { id: 'turn-1', role: 'assistant', kind: 'tool_run', participant: 'tool', artifact: 'tool_report', toolId: 'prose',
    toolLabel: 'Prose', content: 'A measured pause.', timestamp: 1, excerptVersion: 1 } as WorkshopTurn;
  expect(projectWorkshopTranscriptTurn({ ...turn, reportNotSaved: 'text-mismatch' })).toEqual(projectWorkshopTranscriptTurn(turn));
});
