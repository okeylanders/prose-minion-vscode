import type { WorkshopTurn } from '@messages';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { workshopTrailerOutcomeLines } from '@shared/constants/workshopTrailerOutcomeWords';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { extractWorkshopReplyControls, stripWorkshopReplyTrailersForRetention } from '@/utils/workshopReplyControls';
import { completeWorkshopRun, workshopMessageCompletionCopy } from '@/application/services/workshop/WorkshopRunCompletion';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { parseWorkshopPersistedSession, decodeWorkshopPersistedSessionCheckpoint } from '@/application/services/workshop/WorkshopPersistedSession';

const frame = (ref: string) => `<prose-minion-go-to-turn>${ref}</prose-minion-go-to-turn>`;
const liveSessionId = '2026-12-03-room:1';
const address = (id: string) => `current@${liveSessionId}/${id}`;
const read = (reply: string) => extractWorkshopReplyControls(reply, { memoryOpen: false });
const host = { kind: 'host' } as const;
const guest = { kind: 'personaGuest', personaId: 'cliff' } as const;

function setup() {
  const session = new WorkshopSessionService(() => 54321);
  session.setExcerpt({ text: 'An excerpt.', source: { kind: 'manual' } });
  const log = jest.fn();
  function finish(requestId: string, content: string, principal: WorkshopCapabilityPrincipal, delivered: string[], revision = session.readRoomRevision()) {
    return completeWorkshopRun({
      session, requestId, label: 'Workshop', log, aborted: false, createsRetainedConversation: true,
      goTo: { principal, roomRevision: revision, liveSessionId: () => liveSessionId, wasDelivered: ref => delivered.includes(ref) },
      result: { toolName: 'test', timestamp: new Date(54321), content, conversationId: principal.kind, usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 } },
      copy: workshopMessageCompletionCopy('Workshop'), discardConversation: jest.fn(), readRetainedHistory: () => undefined,
      events: { status: jest.fn(), error: jest.fn(), streamCompleted: jest.fn(), turnCompleted: jest.fn(), widgetRecommendationRejected: jest.fn() }
    });
  }
  return { session, log, finish };
}

describe('go to a message named in a search result', () => {
  it('strips misplaced, malformed, nested, overlong, and duplicate controls from display, retention, and diagnostics', () => {
    const ref = address('turn-3-assistant-54321');
    const attempt = frame('private query and snippet') + '\nMore prose.\n' + frame(ref) + '\n' + frame(ref)
      + '\n' + frame('<ref>private text</ref>') + '\n' + frame(address('t'.repeat(257)));
    const controls = read(attempt);
    expect(controls.goTo).toEqual({ ref, rejections: ['misplaced', 'duplicate', 'malformed', 'malformed'] });
    expect(controls.rest).toBe('More prose.');
    expect(neutralizeReservedPersonaPromptDelimiters(frame(ref))).not.toMatch(/<\/?prose-minion-go-to-turn>/);
    expect(stripWorkshopReplyTrailersForRetention(attempt)).toBe('More prose.');
    expect(controls.redacted).not.toMatch(/private|current@|prose-minion-go-to/i);
    for (const broken of [frame(frame(ref)), frame(ref).replace('</prose-minion-go-to-turn>', ''), '</prose-minion-go-to-turn>', frame('saved/turn 1'),
      frame('saved/turn-1/again'), frame('/turn-1')]) {
      expect(read(broken).goTo).toEqual({ rejections: ['malformed'] });
    }
    // A saved session's ref is well formed now (ADR 2026-12-04 D12): its provenance is settlement's to check.
    expect(read(frame('saved/turn-1')).goTo).toEqual({ ref: 'saved/turn-1', rejections: [] });
    expect(parseWorkshopCurrentTurnRef(address('turn-3-user-54321'))).toEqual({ liveSessionId, turnId: 'turn-3-user-54321' });
    expect(parseWorkshopCurrentTurnRef('current@' + 'a'.repeat(101) + '/turn-1')).toBeUndefined();
    expect(parseWorkshopCurrentTurnRef(address('turn-1/turn-2'))).toBeUndefined();
  });

  it('commits one exact target through host, joining guest, and continuing guest replies, including a trailer-only reply', () => {
    const { session, finish, log } = setup();
    const writer = session.beginPersonaMessage('host-run', 'Find the opening.');
    const ref = address(writer.id);
    const turn = finish('host-run', 'Here it is.\n' + frame(ref) + frame(ref), host, [ref])!;
    expect(turn).toMatchObject({ participant: 'host', content: 'Here it is.', goToTurn: { ref },
      trailerOutcomes: { goTo: { kept: 1, dropped: [{ reason: 'duplicate', count: 1 }] } } });
    expect(workshopTrailerOutcomeLines(turn.trailerOutcomes!).join(' ')).toContain('1 shown as a message link');
    session.beginPersonaGuestJoin('cliff', 'join', 'Welcome.');
    const joined = finish('join', frame(ref), guest, [ref]);
    expect(joined).toMatchObject({ participant: 'guest', content: 'Pointed to a message.', goToTurn: { ref } });
    session.beginPersonaGuestMessage('cliff', 'again', 'Take me there again.');
    const again = finish('again', frame(ref), guest, [ref]);
    expect(again?.goToTurn).toEqual({ ref });
    expect(session.readRoomTurn(turn.id)?.goToTurn).toEqual({ ref });
    expect(JSON.stringify(log.mock.calls)).not.toContain(ref);
  });

  it.each(['not-delivered', 'turn-not-found', 'room-changed', 'not-visible'] as const)('counts %s without preserving target or control text', reason => {
    const { session, finish, log } = setup();
    const writer = session.beginPersonaMessage('send', 'Find a message.');
    const ref = reason === 'room-changed' ? 'current@old-room/' + writer.id
      : reason === 'turn-not-found' ? address('missing') : address(writer.id);
    if (reason === 'not-visible') {
      const actual = session.readRoomTurn(writer.id)!;
      jest.spyOn(session, 'readRoomTurn').mockReturnValue({ ...actual, participant: 'tool', artifact: 'direct_tool_response' } as WorkshopTurn);
    }
    const turn = finish('send', 'Answer.\n' + frame(ref), host, reason === 'not-delivered' ? [] : [ref])!;
    expect(turn.content).toBe('Answer.');
    expect(turn.goToTurn).toBeUndefined();
    expect(turn.trailerOutcomes?.goTo).toEqual({ kept: 0, dropped: [{ reason, count: 1 }] });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/current@|Find a message|Answer\./);
  });
});

describe('go-to turn persistence', () => {
  // Named and rolling v2 files captured in the native Workshop during slice 6, before this field existed.
  const prior = (suffix = '') => JSON.parse(JSON.stringify(require('../../../fixtures/workshop-session-v2-before-go-to' + suffix + '.json')));
  it.each(['', '-rolling'])('reads and reserializes the earlier %s fixture with no additional field', suffix => {
    const old = prior(suffix);
    expect(JSON.stringify(old)).not.toContain('goTo');
    expect(parseWorkshopPersistedSession(old)).toEqual(old);
    expect(decodeWorkshopPersistedSessionCheckpoint(old).session.workshop.turns).toEqual(old.workshop.turns);
  });

  it('round-trips only a one-ref object on a persona reply', () => {
    const saved = prior();
    const reply = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'assistant' && turn.participant === 'host');
    const ref = 'current@' + saved.sessionId + '/' + saved.workshop.turns[0].id;
    reply.goToTurn = { ref };
    reply.trailerOutcomes = { goTo: { kept: 1, dropped: [{ reason: 'not-delivered', count: 1 }] } };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    for (const target of [ref, {}, { ref, snippet: 'text' }, { ref: 'saved/turn-1' }, { ref: 3 }]) {
      reply.goToTurn = target;
      expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    }
    delete reply.goToTurn;
    const writer = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'user');
    writer.goToTurn = { ref };
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });
});
