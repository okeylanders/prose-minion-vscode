/**
 * Which dropped frames a reply keeps for a Try again (ADR 2026-12-04 D4),
 * through the real run completion and session: the text as written,
 * bounded, host-only; a kind of one card keeps every frame but the one it
 * kept; a kind of several cards keeps its frames only when none landed.
 */

import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { workshopTurnForWebview } from '@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView';
import { projectWorkshopTranscript, projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { workshopDroppedTrailerFrames } from '@/application/services/workshop/trailerOutcomes/WorkshopDroppedTrailerFrames';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { memoryFrame } from '@/__tests__/application/services/workshop/memory/memoryProposalFixtures';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';

const SEARCH = (question: string) => `<prose-minion-passage-search>\n<question>${question}</question>\n<excerpt/>\n</prose-minion-passage-search>`;
const MISSPELLED = '<passage-search>\n<question>Where is the light?</question>\n<excerpt/>\n</passage-search>';
const MEMORY_OPEN = { open: true, mode: 'ask', listed: new Map() } as const;
const room = () => new ScriptedWorkshopRoom().start('Alice was beginning to get very tired of sitting by her sister on the bank.');

describe('the kept frames (D4)', () => {
  it('keeps a dropped passage search as the persona wrote it, on the reply only', () => {
    const scripted = room();
    const reply = scripted.hostMessage('Find the light.', { reply: `I will look.\n\n${SEARCH('Where does the light come from?')}` });
    expect(reply.droppedTrailerFrames).toEqual([{ kind: 'passage-search', text: SEARCH('Where does the light come from?') }]);
  });

  it('keeps a misspelled frame too, as written', () => {
    const scripted = room();
    const reply = scripted.hostMessage('Find the light.', { reply: MISSPELLED });
    expect(reply.droppedTrailerFrames).toEqual([{ kind: 'passage-search', text: MISSPELLED }]);
  });

  it('keeps nothing for a reply with nothing dropped', () => {
    const scripted = room();
    scripted.memoryContext = MEMORY_OPEN;
    expect(scripted.hostMessage('Note it.', { reply: memoryFrame() }).droppedTrailerFrames).toBeUndefined();
  });

  it('keeps a several-card kind\'s frames only when none of it landed', () => {
    const scripted = room();
    scripted.memoryContext = MEMORY_OPEN;
    const broken = '<prose-minion-memory-proposal><title>No kind</title></prose-minion-memory-proposal>';
    expect(scripted.hostMessage('Note both.', { reply: `${memoryFrame()}\n${broken}` }).droppedTrailerFrames).toBeUndefined();
    expect(scripted.hostMessage('Note it.', { reply: broken }).droppedTrailerFrames).toEqual([{ kind: 'memory', text: broken }]);
  });

  it('keeps every frame of a one-card kind but the one it kept', () => {
    const reply = `${SEARCH('First?')}\n${SEARCH('Second?')}`;
    const controls = extractWorkshopReplyControls(reply, { memoryOpen: false });
    const frames = workshopDroppedTrailerFrames(reply, controls.trailerFrames, { passageSearch: { cards: 1, dropped: [{ reason: 'extra', count: 1 }] } });
    expect(frames).toEqual([{ kind: 'passage-search', text: SEARCH('Second?') }]);
  });

  it('cuts a frame at its bound and says so, and keeps at most framesPerReply', () => {
    const { frameCharacters, framesPerReply } = PROMPT_BUDGETS.workshopTrailerRepair;
    const long = SEARCH('a'.repeat(frameCharacters));
    const reply = Array.from({ length: framesPerReply + 2 }, () => long).join('\n');
    const controls = extractWorkshopReplyControls(reply, { memoryOpen: false });
    const frames = workshopDroppedTrailerFrames(reply, controls.trailerFrames, { passageSearch: { cards: 0, dropped: [{ reason: 'extra', count: framesPerReply + 2 }] } });
    expect(frames).toHaveLength(framesPerReply);
    expect(frames?.every((frame) => frame.cut === true && frame.text.length === frameCharacters)).toBe(true);
  });

  it('never leaves the host: the webview, the transcript and recall never carry it', () => {
    const scripted = room();
    const reply = scripted.hostMessage('Find the light.', { reply: SEARCH('Where does the light come from?') });
    expect(reply.droppedTrailerFrames).toBeDefined();
    expect(workshopTurnForWebview(reply)).not.toHaveProperty('droppedTrailerFrames');
    expect(JSON.stringify(projectWorkshopTranscriptTurn(reply))).not.toContain('Where does the light');
  });

  it('is not recorded on a turn without outcomes', () => {
    const session = new WorkshopSessionService(() => 1);
    expect(session.recordDroppedTrailerFrames('turn-404', [{ kind: 'go-to', text: 'x' }])).toBeUndefined();
  });
});

describe('a Try again in the transcript (D6)', () => {
  it('exports the ask as one event line, and the answer as the reply it is', () => {
    const scripted = room();
    const source = scripted.hostMessage('Find the light.', { reply: SEARCH('Where does the light come from?') });
    const answer = scripted.hostMessage('Asked Jill to send the passage search again.', { reply: `Here it is.\n\n${SEARCH('Where is the light?')}` });
    const ask = scripted.session.readRoomLedger().find((turn) => turn.role === 'user' && turn.content === 'Asked Jill to send the passage search again.')!;
    scripted.session.markTrailerRetryRequestTurn(ask.id, source.id);
    scripted.session.recordTrailerRetryAnswer(answer.id, { sourceTurnId: source.id, trailersOnly: false });
    const transcript = projectWorkshopTranscript(scripted.session.readRoomLedger(), { title: 'Alice', exportedAt: 0, timezone: 'UTC' } as never);
    const asked = transcript.entries.filter((entry) => JSON.stringify(entry).includes('Asked Jill to send the passage search again.'));
    expect(asked).toEqual([expect.objectContaining({ kind: 'event', text: 'Asked Jill to send the passage search again.' })]);
    expect(JSON.stringify(transcript)).not.toMatch(/trailerRetry|droppedTrailerFrames|Where does the light/);
  });
});
