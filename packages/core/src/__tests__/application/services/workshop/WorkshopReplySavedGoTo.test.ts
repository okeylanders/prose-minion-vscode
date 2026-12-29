/**
 * A go-to link that names a saved session (ADR 2026-12-04 D12): its form, the
 * pre-commit read (only of a delivered ref), settlement in the reply's own
 * commit with each reason, the record and its codec, and the words the
 * persona and the writer read.
 */

import type { WorkshopTurn } from '@messages';
import type { WorkshopRecallOpenTabLink } from '@/application/services/workshop/recall/WorkshopRecallOpenTabs';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import { parseWorkshopSavedTurnRef, workshopSavedMessageRef } from '@shared/utils/workshopSavedTurnRef';
import { workshopTrailerOutcomeLines } from '@shared/constants/workshopTrailerOutcomeWords';
import { workshopTrailerWarningText } from '@shared/constants/workshopTrailerWarningWords';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { completeWorkshopRun, workshopMessageCompletionCopy } from '@/application/services/workshop/WorkshopRunCompletion';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import {
  resolveWorkshopReplySavedGoTo,
  workshopSavedGoToVerdict,
  type WorkshopReplySavedGoTo,
  type WorkshopSavedGoToVerdict
} from '@/application/services/workshop/WorkshopReplyGoTo';
import { parseWorkshopPersistedSession, decodeWorkshopPersistedSessionCheckpoint } from '@/application/services/workshop/WorkshopPersistedSession';

const SESSION = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const MESSAGE = `${SESSION}/turn-7-assistant-1`;
const liveSessionId = '2026-12-04-room:1';
const frame = (ref: string) => `<prose-minion-go-to-turn>${ref}</prose-minion-go-to-turn>`;
const host = { kind: 'host' } as const;

function setup() {
  const session = new WorkshopSessionService(() => 54321);
  session.setExcerpt({ text: 'Alice follows the Rabbit.', source: { kind: 'manual' } });
  const log = jest.fn();
  function finish(
    requestId: string,
    content: string,
    options: { link?: WorkshopRecallOpenTabLink; delivered?: string[]; verdict?: WorkshopSavedGoToVerdict; readFor?: string; principal?: WorkshopCapabilityPrincipal } = {}
  ) {
    const ref = options.readFor ?? content.match(/<prose-minion-go-to-turn>([^<]*)</)?.[1] ?? '';
    const saved: WorkshopReplySavedGoTo | undefined = options.verdict ? { reply: content, ref, verdict: options.verdict } : undefined;
    return completeWorkshopRun({
      session, requestId, label: 'Workshop', log, aborted: false, createsRetainedConversation: true,
      goTo: {
        principal: options.principal ?? host, roomRevision: session.readRoomRevision(), liveSessionId: () => liveSessionId,
        wasDelivered: () => false,
        wasSavedDelivered: (candidate) => (options.delivered ?? []).includes(candidate),
        openTabLink: () => options.link ?? { kind: 'dropped', reason: 'tab-not-open' },
        ...(saved ? { saved } : {})
      },
      result: { toolName: 'test', timestamp: new Date(54321), content, conversationId: 'host', usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 } },
      copy: workshopMessageCompletionCopy('Workshop'), discardConversation: jest.fn(), readRetainedHistory: () => undefined,
      events: { status: jest.fn(), error: jest.fn(), streamCompleted: jest.fn(), turnCompleted: jest.fn(), widgetRecommendationRejected: jest.fn() }
    });
  }
  return { session, log, finish };
}

describe('the saved ref form (parseWorkshopSavedTurnRef)', () => {
  it('reads a message ref and a session alone, and nothing else', () => {
    expect(parseWorkshopSavedTurnRef(MESSAGE)).toEqual({ sessionId: SESSION, turnId: 'turn-7-assistant-1' });
    expect(parseWorkshopSavedTurnRef(SESSION)).toEqual({ sessionId: SESSION });
    for (const bad of ['', '/turn-1', `${SESSION}/`, `${SESSION}/a/b`, `current@room/turn-1`, `${SESSION} /turn-1`, 'a'.repeat(101), `${SESSION}/${'t'.repeat(257)}`, '-lead/turn']) {
      expect(parseWorkshopSavedTurnRef(bad)).toBeUndefined();
    }
    expect(workshopSavedMessageRef(SESSION, 'turn-7-assistant-1')).toBe(MESSAGE);
  });
});

describe('the pre-commit read (resolveWorkshopReplySavedGoTo)', () => {
  const reply = `Wren's reply is the one to reread.\n${frame(MESSAGE)}`;

  it('reads only a ref delivered to this participant: a guessed id never probes a session file', async () => {
    const savedSession = jest.fn();
    await expect(resolveWorkshopReplySavedGoTo(reply, { wasSavedDelivered: () => false, savedSession }, new AbortController().signal))
      .resolves.toBeUndefined();
    expect(savedSession).not.toHaveBeenCalled();
    // A live ref and a reply with no link are never read either.
    await expect(resolveWorkshopReplySavedGoTo('No link here.', { wasSavedDelivered: () => true, savedSession }, new AbortController().signal))
      .resolves.toBeUndefined();
    await expect(resolveWorkshopReplySavedGoTo(`Here.\n${frame('current@room/turn-1')}`, { wasSavedDelivered: () => true, savedSession }, new AbortController().signal))
      .resolves.toBeUndefined();
    expect(savedSession).not.toHaveBeenCalled();
  });

  it('reads a delivered message by session and turn, and a session alone by session', async () => {
    const savedSession = jest.fn(async () => ({ kind: 'found' as const, sessionId: SESSION, turn: 'found' as const }));
    await expect(resolveWorkshopReplySavedGoTo(reply, { wasSavedDelivered: () => true, savedSession }, new AbortController().signal))
      .resolves.toEqual({ reply, ref: MESSAGE, verdict: { kind: 'found' } });
    expect(savedSession).toHaveBeenLastCalledWith(SESSION, 'turn-7-assistant-1', expect.anything());
    const alone = `See that session.\n${frame(SESSION)}`;
    await resolveWorkshopReplySavedGoTo(alone, { wasSavedDelivered: () => true, savedSession }, new AbortController().signal);
    expect(savedSession).toHaveBeenLastCalledWith(SESSION, undefined, expect.anything());
  });

  it('answers a read that throws as sessions-unavailable', async () => {
    const savedSession = jest.fn(async () => { throw new Error('the disk said no'); });
    await expect(resolveWorkshopReplySavedGoTo(reply, { wasSavedDelivered: () => true, savedSession }, new AbortController().signal))
      .resolves.toEqual({ reply, ref: MESSAGE, verdict: { kind: 'dropped', reason: 'sessions-unavailable' } });
  });

  it('maps every read to one closed verdict', () => {
    expect(workshopSavedGoToVerdict({ available: false, reason: 'multi-root' } as never)).toEqual({ kind: 'dropped', reason: 'sessions-unavailable' });
    expect(workshopSavedGoToVerdict({ kind: 'found', sessionId: SESSION, turn: 'found' })).toEqual({ kind: 'found' });
    expect(workshopSavedGoToVerdict({ kind: 'found', sessionId: SESSION, turn: 'none' })).toEqual({ kind: 'found' });
    expect(workshopSavedGoToVerdict({ kind: 'found', sessionId: SESSION, turn: 'gone' })).toEqual({ kind: 'dropped', reason: 'turn-not-found' });
    expect(workshopSavedGoToVerdict({ kind: 'live-session' })).toEqual({ kind: 'live-session' });
    expect(workshopSavedGoToVerdict({ kind: 'unknown-session' })).toEqual({ kind: 'dropped', reason: 'session-not-found' });
    expect(workshopSavedGoToVerdict({ kind: 'ambiguous-session' })).toEqual({ kind: 'dropped', reason: 'ambiguous-session' });
    for (const kind of ['busy', 'recovery-required', 'unreadable'] as const) {
      expect(workshopSavedGoToVerdict({ kind })).toEqual({ kind: 'dropped', reason: 'session-unreadable' });
    }
  });
});

describe('settled in the reply\'s own commit', () => {
  it('keeps a delivered message ref that was read, as ids only, and counts it as a saved link', () => {
    const { session, finish, log } = setup();
    session.beginPersonaMessage('host-run', 'Didn\'t we decide which way the watch runs?');
    const turn = finish('host-run', `Wren's reply is the one to reread.\n${frame(MESSAGE)}`, { delivered: [MESSAGE], verdict: { kind: 'found' } })!;
    expect(turn).toMatchObject({
      content: 'Wren\'s reply is the one to reread.',
      goToSavedSession: { sessionId: SESSION, turnId: 'turn-7-assistant-1' },
      trailerOutcomes: { goTo: { kept: 1, dropped: [], saved: true } }
    });
    expect(turn.goToTurn).toBeUndefined();
    expect(session.readRoomTurn(turn.id)?.goToSavedSession).toEqual({ sessionId: SESSION, turnId: 'turn-7-assistant-1' });
    expect(workshopTrailerOutcomeLines(turn.trailerOutcomes!).join(' '))
      .toBe('Your last reply\'s saved-session link: 1 shown as a link to open a saved session.');
    expect(JSON.stringify(log.mock.calls)).not.toContain('watch');
  });

  it('keeps a session alone, and writes the trailers-only line for a saved session', () => {
    const { session, finish } = setup();
    session.beginPersonaMessage('host-run', 'Open that session.');
    const turn = finish('host-run', frame(SESSION), { delivered: [SESSION], verdict: { kind: 'found' } })!;
    expect(turn.goToSavedSession).toEqual({ sessionId: SESSION });
    expect(turn.content).toBe('Pointed to a saved session.');
  });

  it('drops a guessed id as not-delivered, never reading it, however well formed', () => {
    const { session, finish } = setup();
    session.beginPersonaMessage('host-run', 'Find it.');
    const turn = finish('host-run', `Here.\n${frame(MESSAGE)}`, { delivered: [] })!;
    expect(turn.goToSavedSession).toBeUndefined();
    expect(turn.trailerOutcomes?.goTo).toEqual({ kept: 0, dropped: [{ reason: 'not-delivered', count: 1 }], saved: true });
    // A bookmark's ref has the same shape; with only a message delivered, it is not that message.
    session.beginPersonaMessage('bookmark', 'That bookmark?');
    const other = finish('bookmark', `Here.\n${frame(`${SESSION}/bookmark-3-1759334400000`)}`, { delivered: [MESSAGE] })!;
    expect(other.trailerOutcomes?.goTo?.dropped).toEqual([{ reason: 'not-delivered', count: 1 }]);
  });

  it.each([
    ['session-not-found', { kind: 'dropped', reason: 'session-not-found' }],
    ['session-unreadable', { kind: 'dropped', reason: 'session-unreadable' }],
    ['sessions-unavailable', { kind: 'dropped', reason: 'sessions-unavailable' }],
    ['ambiguous-session', { kind: 'dropped', reason: 'ambiguous-session' }],
    ['turn-not-found', { kind: 'dropped', reason: 'turn-not-found' }]
  ] as const)('counts %s with no record and no link text', (reason, verdict) => {
    const { session, finish, log } = setup();
    session.beginPersonaMessage('host-run', 'Find it.');
    const turn = finish('host-run', `Answer.\n${frame(MESSAGE)}`, { delivered: [MESSAGE], verdict })!;
    expect(turn.content).toBe('Answer.');
    expect(turn.goToSavedSession).toBeUndefined();
    expect(turn.trailerOutcomes?.goTo).toEqual({ kept: 0, dropped: [{ reason, count: 1 }], saved: true });
    expect(JSON.stringify(log.mock.calls)).not.toContain(SESSION);
  });

  it('counts a delivered ref with no read before the commit as sessions-unavailable, and a read of another ref as not its own', () => {
    const { session, finish } = setup();
    session.beginPersonaMessage('host-run', 'Find it.');
    const unread = finish('host-run', `Answer.\n${frame(MESSAGE)}`, { delivered: [MESSAGE] })!;
    expect(unread.trailerOutcomes?.goTo?.dropped).toEqual([{ reason: 'sessions-unavailable', count: 1 }]);
    session.beginPersonaMessage('again', 'Again.');
    const misread = finish('again', `Answer.\n${frame(MESSAGE)}`, { delivered: [MESSAGE], verdict: { kind: 'found' }, readFor: SESSION })!;
    expect(misread.goToSavedSession).toBeUndefined();
  });

  it('checks a ref to the open room\'s own session against the room\'s ledger', () => {
    const { session, finish } = setup();
    const writer = session.beginPersonaMessage('host-run', 'Where did I say that?');
    const own = `${liveSessionId}/${writer.id}`;
    const kept = finish('host-run', `Here.\n${frame(own)}`, { delivered: [own], verdict: { kind: 'live-session' } })!;
    expect(kept.goToSavedSession).toEqual({ sessionId: liveSessionId, turnId: writer.id });
    session.beginPersonaMessage('gone', 'And this?');
    const missing = `${liveSessionId}/turn-404`;
    const gone = finish('gone', `Here.\n${frame(missing)}`, { delivered: [missing], verdict: { kind: 'live-session' } })!;
    expect(gone.trailerOutcomes?.goTo?.dropped).toEqual([{ reason: 'turn-not-found', count: 1 }]);
  });

  it('tells the writer the link to a saved session couldn\'t be shown, in the writer\'s words', () => {
    const { session, finish } = setup();
    session.beginPersonaMessage('host-run', 'Find it.');
    const turn = finish('host-run', `Answer.\n${frame(MESSAGE)}`, { delivered: [MESSAGE], verdict: { kind: 'dropped', reason: 'ambiguous-session' } })!;
    const view = workshopTrailerWarningView(turn)!;
    expect(view.rows).toEqual([{ kind: 'go-to', kept: 0, reasons: [{ reason: 'ambiguous-session', count: 1 }], saved: true }]);
    const text = workshopTrailerWarningText(view, 'Jill');
    expect(text.lead).toBe('Jill\'s link to a saved session couldn\'t be shown:');
    expect(text.why).toBe('more than one saved session file has the id it named.');
  });
});

describe('goToSavedSession persistence (ADR 2026-07-30)', () => {
  // The authentic v2 session captured before this epic.
  const prior = () => JSON.parse(JSON.stringify(require('../../../fixtures/workshop-session-v2-before-trailer-repair.json')));

  it('reads and reserializes the session saved before this epic with no new field', () => {
    const old = prior();
    expect(JSON.stringify(old)).not.toContain('goToSavedSession');
    expect(parseWorkshopPersistedSession(old)).toEqual(old);
    expect(decodeWorkshopPersistedSessionCheckpoint(old).session.workshop.turns).toEqual(old.workshop.turns);
  });

  it('round-trips a session and a message on a persona reply, with the go-to side\'s saved mark, and refuses anything else', () => {
    const saved = prior();
    const reply = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'assistant' && turn.participant === 'host');
    reply.goToSavedSession = { sessionId: SESSION, turnId: 'turn-7-assistant-1' };
    reply.trailerOutcomes = { ...reply.trailerOutcomes, goTo: { kept: 1, dropped: [], saved: true } };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    reply.goToSavedSession = { sessionId: SESSION };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    for (const target of [SESSION, {}, { sessionId: SESSION, title: 'The Rabbit' }, { sessionId: 'a/b' }, { sessionId: SESSION, turnId: 'a b' },
      { sessionId: SESSION, turnId: 3 }, { turnId: 'turn-1' }]) {
      reply.goToSavedSession = target;
      expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    }
    reply.goToSavedSession = { sessionId: SESSION };
    reply.trailerOutcomes.goTo.saved = false;
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    reply.trailerOutcomes.goTo.saved = true;
    const writer = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'user');
    writer.goToSavedSession = { sessionId: SESSION };
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });

  it('holds the saved mark to a counted frame: a dropped saved link keeps it, a side with no frame refuses it (PR #417 P3-7)', () => {
    const saved = prior();
    const reply = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'assistant' && turn.participant === 'host');
    // What the builder writes when a saved link is dropped: nothing kept, one frame dropped, and the mark the warning reads.
    reply.trailerOutcomes = { ...reply.trailerOutcomes, goTo: { kept: 0, dropped: [{ reason: 'not-delivered', count: 1 }], saved: true } };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    // A saved mark on a side that counts no frame at all is refused.
    reply.trailerOutcomes.goTo = { kept: 0, dropped: [], saved: true };
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });
});

describe('a link to an open tab (ADR 2026-10-05, amendment 2026-12-29 T6)', () => {
  const TAB = `tab@${SESSION}/turn-7-assistant-1`;
  const send = (content: string, options: Parameters<ReturnType<typeof setup>['finish']>[2]): WorkshopTurn => {
    const { session, finish } = setup();
    session.beginPersonaMessage('run', 'Show me.');
    return finish('run', content, options)!;
  };
  const linked = `There it is.\n${frame(TAB)}`;

  it('keeps an unsaved tab’s link by ids, and a saved tab’s as that saved session’s', () => {
    const unsaved = send(linked, { delivered: [TAB], link: { kind: 'open' } });
    expect(unsaved).toMatchObject({ content: 'There it is.', goToOpenTab: { sessionId: SESSION, turnId: 'turn-7-assistant-1' } });
    expect(unsaved.goToSavedSession).toBeUndefined();
    expect(unsaved.trailerOutcomes!.goTo).toEqual({ kept: 1, dropped: [], tab: true });
    expect(workshopTrailerOutcomeLines(unsaved.trailerOutcomes!)).toEqual(["Your last reply's open-tab link: 1 shown as a link to another tab."]);

    const saved = send(linked, { delivered: [TAB], link: { kind: 'open', savedSessionId: 'named-1' } });
    expect(saved.goToSavedSession).toEqual({ sessionId: 'named-1', turnId: 'turn-7-assistant-1' });
    expect(saved.goToOpenTab).toBeUndefined();
    expect(saved.trailerOutcomes!.goTo).toEqual({ kept: 1, dropped: [], saved: true });
  });

  it.each([
    ['not-delivered', [], { kind: 'open' }],
    ['tab-not-open', [TAB], undefined],
    ['turn-not-found', [TAB], { kind: 'dropped', reason: 'turn-not-found' }]
  ] as const)('drops a link as %s, and tells the writer it was a link to another tab', (reason, delivered, link) => {
    const turn = send(linked, { delivered: [...delivered], ...(link ? { link } : {}) });
    expect(turn.goToOpenTab).toBeUndefined();
    expect(turn.trailerOutcomes!.goTo).toEqual({ kept: 0, dropped: [{ reason, count: 1 }], tab: true });
    expect(JSON.stringify(workshopTrailerWarningText(workshopTrailerWarningView(turn)!, 'Jill'))).toContain('link to another tab');
  });

  it('says so when the link was the whole reply', () => {
    expect(send(frame(TAB), { delivered: [TAB], link: { kind: 'open' } }).content).toBe('Pointed to another tab.');
  });

  // Named and rolling v2 files from released builds, before this field and the `tab` mark existed.
  const prior = (suffix = '') => JSON.parse(JSON.stringify(require('../../../fixtures/workshop-session-v2-before-reply-billing' + suffix + '.json')));
  it.each(['', '-rolling'])('reads the earlier%s session unchanged, and round-trips only ids on a persona reply', (suffix) => {
    const saved = prior(suffix);
    expect(JSON.stringify(saved)).not.toContain('goToOpenTab');
    expect(decodeWorkshopPersistedSessionCheckpoint(prior(suffix)).session.workshop.turns).toEqual(saved.workshop.turns);
    const reply = saved.workshop.turns.find((turn: WorkshopTurn) => turn.role === 'assistant' && turn.participant === 'host');
    reply.goToOpenTab = { sessionId: SESSION, turnId: 'turn-7' };
    reply.trailerOutcomes = { goTo: { kept: 1, dropped: [], tab: true } };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    for (const bad of [{ sessionId: SESSION, name: 'Tea party' }, { turnId: 'turn-7' }, { sessionId: `tab@${SESSION}` }]) {
      reply.goToOpenTab = bad;
      expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    }
    reply.goToOpenTab = { sessionId: SESSION };
    expect(parseWorkshopPersistedSession(saved)).toEqual(saved);
    for (const other of [{ goToSavedSession: { sessionId: SESSION } }, { goToTurn: { ref: `current@${SESSION}/turn-7` } }]) {
      Object.assign(reply, other);
      expect(() => parseWorkshopPersistedSession(saved)).toThrow('the only link on its reply');
      Object.keys(other).forEach((field) => { delete reply[field as keyof WorkshopTurn]; });
    }
    reply.trailerOutcomes.goTo = { kept: 1, dropped: [], tab: true, saved: true };
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });
});
