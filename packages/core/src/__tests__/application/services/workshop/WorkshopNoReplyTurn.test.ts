/**
 * A turn whose words are the host's because its participant sent none (ADR
 * 2026-07-10, addendum 2026-12-22b T9): the cuts around a tool turn that
 * committed no history, what the rest of the room reads, and the codec.
 * Invented text: Alice.
 */
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, type WorkshopTurn } from '@messages';
import { clonePersistedJson } from '@/application/services/workshop/persistedJson';
import { projectWorkshopRoomTurns } from '@/application/services/workshop/WorkshopRoomDeliveryService';
import { buildWorkshopGuestTranscript, formatWorkshopRoomTurn } from '@/application/services/workshop/WorkshopRoomFrameRenderer';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { findInconsistentRetainedHistoryMarkKeys } from '@/application/services/workshop/session/WorkshopRetainedHistoryMarks';
import { rewindWorkshopSession, WorkshopRewindRefusedError } from '@/application/services/workshop/session/WorkshopSessionRewind';
import { projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { workshopSessionDraftStatus } from '@shared/utils/workshopSessionDraft';
import { isWorkshopReactableTurn } from '@shared/constants/workshopReactions';
import { ScriptedWorkshopRoom } from './session/ScriptedWorkshopRoom';

const LINE = 'The model spent 18,000 of its 18,000 output tokens thinking and reached its limit before it wrote a reply.';

/** A tool run that returned no report, as the side pass records it. */
function failedRun(room: ScriptedWorkshopRoom, id = 'failed-run'): WorkshopTurn {
  room.session.beginToolRun('prose', id);
  return room.session.completeToolReport(id, LINE, undefined, undefined, true, [], undefined, undefined, undefined,
    [{ purpose: 'reply', requestedModelId: 'test/model', billedCostUsd: 0.03 }])!.turn;
}
const cut = (room: ScriptedWorkshopRoom, kind: 'afterTurn' | 'beforeTurn', turnId: string) =>
  rewindWorkshopSession({ workshop: room.session.exportCommittedState(), conversations: room.archive(), cut: { kind, turnId } });

describe('a tool run that returned no report', () => {
  it('keeps the line and its cost, and leaves an earlier report\'s sidecar and marks as they were', () => {
    const room = new ScriptedWorkshopRoom().start();
    const { report } = room.toolRun('prose');
    const before = room.session.exportCommittedState();
    const failed = failedRun(room);
    const state = room.session.exportCommittedState();
    expect(failed).toMatchObject({ content: LINE, noMessage: true, truncated: true, inferenceCalls: [{ billedCostUsd: 0.03 }] });
    expect(state.participants.toolSidecars).toEqual([expect.objectContaining({ latestReportTurnId: report.id })]);
    expect(state.retainedHistoryMarks).toEqual(before.retainedHistoryMarks);
    expect(findInconsistentRetainedHistoryMarkKeys(state).size).toBe(0);
  });

  it.each([true, false])('rewinds before it, at it and after it (an earlier report: %s)', (earlier) => {
    const room = new ScriptedWorkshopRoom().start();
    const opening = room.hostMessage('Does Alice hurry?');
    const report = earlier ? room.toolRun('prose').report : undefined;
    const failed = failedRun(room);
    const next = room.hostMessage('And at the door?');
    room.hostMessage('And after that?');
    const sidecars = report ? [expect.objectContaining({ latestReportTurnId: report.id })] : [];
    const histories = (result: ReturnType<typeof cut>) => Object.fromEntries(result.conversations.map(entry => [entry.key, entry.messages.length]));

    const beforeIt = cut(room, 'afterTurn', opening.id);
    expect(beforeIt.workshop.turns.some(turn => turn.noMessage)).toBe(false);
    expect(histories(beforeIt)).toEqual({ host: 2 });

    const atIt = cut(room, 'afterTurn', failed.id);
    expect(atIt.workshop.turns.at(-1)?.id).toBe(failed.id);
    expect(histories(atIt)).toEqual({ host: earlier ? 4 : 2, ...(earlier && { 'tool:prose': 2 }) });
    expect(atIt.workshop.participants.toolSidecars).toEqual(sidecars);

    const afterIt = cut(room, 'afterTurn', next.id);
    expect(histories(afterIt)).toEqual({ host: earlier ? 6 : 4, ...(earlier && { 'tool:prose': 2 }) });
    expect(afterIt.workshop.participants.toolSidecars).toEqual(sidecars);
    expect(afterIt.unverifiedConversationKeys).toEqual([]);
  });

  it('refuses a cut inside its run as any other', () => {
    const room = new ScriptedWorkshopRoom().start();
    room.hostMessage('Does Alice hurry?');
    failedRun(room);
    const request = room.session.readRoomLedger().find(turn => turn.artifact === 'tool_request')!;
    expect(() => cut(room, 'afterTurn', request.id)).toThrow(WorkshopRewindRefusedError);
  });

  it('is told to the host as the app\'s words, never as the tool\'s report, and is no report to draft a name from', () => {
    const room = new ScriptedWorkshopRoom().start();
    const failed = failedRun(room);
    const [told] = projectWorkshopRoomTurns(room.session.readRoomLedger(), { kind: 'host' }).filter(turn => turn.id === failed.id);
    expect(formatWorkshopRoomTurn(told)).toBe('Workshop:\nProse returned no report.');
    expect(projectWorkshopTranscriptTurn(failed)).toMatchObject({ kind: 'event', text: `Prose · ${LINE}` });
    expect(workshopSessionDraftStatus(room.session.readRoomLedger())).toBe('runs-only');
  });
});

describe('a persona\'s turn with no reply', () => {
  const room = () => {
    const scripted = new ScriptedWorkshopRoom().start();
    const reply = scripted.hostMessage('Does Alice hurry?');
    return { scripted, turn: scripted.session.recordHostWrittenReply(reply.id)! };
  };

  it('is told to guests as the app\'s words, shown as an event, and takes no reaction', () => {
    const { scripted, turn } = room();
    expect(buildWorkshopGuestTranscript(scripted.session.readRoomLedger()).message).toContain('Workshop:\nJill sent no reply here.');
    expect(buildWorkshopGuestTranscript(scripted.session.readRoomLedger()).message).not.toContain(turn.content);
    expect(projectWorkshopTranscriptTurn(turn)?.kind).toBe('event');
    expect(isWorkshopReactableTurn(turn, { kind: 'writer' })).toBe(false);
  });
});

describe('the saved session', () => {
  const reopen = (state: ReturnType<WorkshopSessionService['exportCommittedState']>) => {
    const session = new WorkshopSessionService(() => 2);
    session.hydrateCommittedState(clonePersistedJson(state), {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    return session;
  };

  it('reads the mark back on a tool\'s turn, and refuses it on a card', () => {
    const room = new ScriptedWorkshopRoom().start();
    const failed = failedRun(room);
    const state = room.session.exportCommittedState();
    expect(reopen(state).readRoomLedger().find(turn => turn.id === failed.id)?.noMessage).toBe(true);
    const bad = clonePersistedJson(state);
    bad.turns.find(turn => turn.artifact === 'tool_request')!.noMessage = true;
    expect(() => reopen(bad)).toThrow(/noMessage/);
  });
});
