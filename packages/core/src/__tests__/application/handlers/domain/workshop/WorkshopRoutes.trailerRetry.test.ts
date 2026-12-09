/**
 * Try again on a reply whose trailers were dropped, through the real router,
 * room handler, session and completion (ADR 2026-12-04 D4–D6; #71 slice 2).
 * The provider is the harness's mock, and the helper is off
 * (`workshop.toolCallRepair` is `off` in the harness's helper port), so no
 * model is called and no correction is asked for.
 *
 * - A reply's dropped passage-search frame is kept host-only
 *   (`droppedTrailerFrames`), and its webview projection carries the warning
 *   with Try again offered.
 * - A press carries ids only; the run goes to the author's own conversation
 *   with a `<workshop-trailer-retry>` frame quoting the dropped frame as
 *   neutralized evidence, and never the outcomes line, the reaction invite or
 *   the edit-offer reminder.
 * - The writer turn records `trailerRetryRequest`, the reply
 *   `trailerRetryAnswer` (whether it held trailers only), and the answer
 *   names the reply and whether its requests landed.
 * - A refusal runs nothing and adds no turn; a malformed press is answered
 *   with nothing.
 * - A failed or stopped run leaves no turns, and the source still offers Try
 *   again.
 * Made-up text: Alice.
 */

import { MessageType, type WorkshopTurn } from '@messages';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { WORKSHOP_TRAILER_RETRY_MESSAGE, WORKSHOP_TRAILER_RETRY_TAG } from '@/utils/workshopTrailerRetryFrame';
import { WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS } from '@shared/constants/workshopTrailerWarningWords';
import { WORKSHOP_TRAILER_OUTCOMES_FRAME_TAG } from '@shared/constants/workshopTrailerOutcomeWords';
import { WORKSHOP_REACTION_INVITE_TAG } from '@/application/services/workshop/reactions/WorkshopReactionInvite';
import { WORKSHOP_EDIT_OFFER_REMINDER_TAG } from '@/application/services/workshop/fileEdits/WorkshopEditOfferReminder';
import { analysisResult, createWorkshopRouteTestHarness, message, type WorkshopRouteTestHarness } from './WorkshopRouteTestHarness';
import { fakePassageSearch } from './passageSearchRouteFixtures';

const QUESTION_SENTINEL = 'ZZQ-WATCH-QUESTION';
const QUESTION = `Where does the White Rabbit take out his watch ${QUESTION_SENTINEL}?`;
const searchFrame = (scope: string): string =>
  `<prose-minion-passage-search>\n<question>${QUESTION}</question>\n${scope}\n</prose-minion-passage-search>`;
/** A group the room does not have: settled as `unknown-group`, before any listing is read. */
const MISSPELLED_GROUP = 'chaptrs';
const DROPPED = searchFrame(`<group>${MISSPELLED_GROUP}</group>`);
/** The same request, naming a configured group the fake listing holds: a card. */
const LANDS = searchFrame('<group>chapters</group>');
const SAID = 'I am running the passage search for every watch now.';
const PROSE = 'Here it is again, with the group named properly.';

describe('Workshop routes — Try again on a reply whose trailers were dropped', () => {
  let harness: WorkshopRouteTestHarness;
  let source: WorkshopTurn;
  let presses = 0;

  const route = (type: MessageType, payload: unknown) => harness.router.route(message(type, payload) as never);
  const settle = async () => {
    for (let round = 0; round < 10; round += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  };
  const ledger = () => harness.session.readRoomLedger();
  const lastReply = () => [...ledger()].reverse().find((turn) => turn.role === 'assistant' && !turn.capability)!;
  const continued = () => harness.service.continueConversation as unknown as jest.Mock;
  const answerWith = (content: string) =>
    harness.service.continueConversation.mockResolvedValueOnce(analysisResult(content, { conversationId: 'host-conv' }) as never);
  const resultsOf = (requestId: string) => harness.posted(MessageType.WORKSHOP_TRAILER_RETRY_RESULT)
    .map((entry) => entry.payload).filter((payload) => payload.requestId === requestId);
  /** The turn as the webview last drew it. */
  const viewOf = (turnId: string): WorkshopTurn | undefined => harness.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!
    .payload.session.turns.find((turn: WorkshopTurn) => turn.id === turnId);
  const press = async (overrides: Record<string, unknown> = {}) => {
    presses += 1;
    const requestId = `retry-${presses}`;
    await route(MessageType.WORKSHOP_TRAILER_RETRY, {
      requestId, roomRevision: harness.session.readRoomRevision(), turnId: source.id, ...overrides
    });
    await settle();
    const answers = resultsOf(requestId);
    expect(answers).toHaveLength(1);
    return answers[0];
  };
  const send = async (text: string) => {
    await route(MessageType.WORKSHOP_SEND_MESSAGE, { text });
    await settle();
  };
  const logs = () => (harness.log.appendLine as jest.Mock).mock.calls.map(([line]) => String(line)).join('\n');

  beforeEach(async () => {
    presses = 0;
    // The fake listing holds `chapters`, so a corrected request lands as a card.
    harness = createWorkshopRouteTestHarness({ passageSearch: fakePassageSearch().ports, sessionNow: () => Date.UTC(2026, 11, 4, 14, 2) });
    await harness.pin();
    harness.service.startWorkshopPersonaConversation.mockResolvedValueOnce(
      analysisResult(`${SAID}\n\n${DROPPED}`, { conversationId: 'host-conv' }) as never
    );
    await send('Find every place the Rabbit checks his watch.');
    source = lastReply();
    continued().mockClear();
  });

  describe('the warning on the reply', () => {
    it('keeps the dropped frame host-only, and draws a warning that offers Try again', () => {
      expect(source.participant).toBe('host');
      expect(source.trailerOutcomes).toEqual({ passageSearch: { cards: 0, dropped: [{ reason: 'unknown-group', count: 1 }] } });
      expect(source.droppedTrailerFrames).toEqual([{ kind: 'passage-search', text: DROPPED }]);
      expect(source.passageSearchRequest).toBeUndefined();

      const view = viewOf(source.id)!;
      expect(view.trailerWarning).toEqual({
        rows: [{ kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] }],
        retry: 'offered'
      });
      expect(view.droppedTrailerFrames).toBeUndefined();
      expect(view.trailerOutcomes).toBeUndefined();
      // The frame's text never reaches the webview.
      const shown = JSON.stringify(harness.postMessage.mock.calls);
      expect(shown).not.toContain(MISSPELLED_GROUP);
      expect(shown).not.toContain(QUESTION_SENTINEL);
    });
  });

  describe('a press that runs', () => {
    it('asks the author once, with the retry frame and no other per-turn frame, and records a trailers-only answer that landed', async () => {
      answerWith(LANDS);
      const revision = harness.session.readRoomRevision();
      const before = ledger().length;

      const result = await press();

      // One run, in the author's own conversation.
      expect(continued()).toHaveBeenCalledTimes(1);
      const [conversationId, sent] = continued().mock.calls[0] as [string, string];
      expect(conversationId).toBe('host-conv');
      expect(sent).toContain(`<${WORKSHOP_TRAILER_RETRY_TAG}`);
      expect(sent).toContain(`</${WORKSHOP_TRAILER_RETRY_TAG}>`);
      // The dropped frame as written, quoted as evidence: its reserved tags neutralized, so it can't be read as a request.
      expect(sent).toContain(neutralizeReservedPersonaPromptDelimiters(DROPPED));
      expect(sent).toContain(`<group>${MISSPELLED_GROUP}</group>`);
      expect(sent).not.toContain(DROPPED);
      // The persona's own reason line, and the host's nearest names (D7), with the helper off.
      expect(sent).toContain('Your last reply\'s passage-search request');
      expect(sent).toMatch(/Nearest configured names: chapters[.,]/);
      expect(sent).not.toContain('<checked-correction');
      expect(sent).toContain(WORKSHOP_TRAILER_RETRY_MESSAGE);
      // Never the outcomes line (its own frame says what dropped), the reaction invite or the edit-offer reminder.
      expect(sent).not.toContain(`<${WORKSHOP_TRAILER_OUTCOMES_FRAME_TAG}`);
      expect(sent).not.toContain(`<${WORKSHOP_REACTION_INVITE_TAG}`);
      expect(sent).not.toContain(`<${WORKSHOP_EDIT_OFFER_REMINDER_TAG}`);

      // The thread: the ask and the answer, each naming the reply pressed.
      const added = ledger().slice(before);
      expect(added.map((turn) => [turn.role, turn.participant])).toEqual([['user', 'writer'], ['assistant', 'host']]);
      const [request, answer] = added;
      expect(request.trailerRetryRequest).toEqual({ sourceTurnId: source.id });
      expect(request.content).toBe('Asked Jill to send the passage search again.');
      expect(answer.trailerRetryAnswer).toEqual({ sourceTurnId: source.id, trailersOnly: true });
      expect(answer.passageSearchRequest).toEqual({ question: QUESTION, scopes: [{ kind: 'group', group: 'chapters' }] });
      expect(answer.droppedTrailerFrames).toBeUndefined();

      expect(result).toEqual({
        requestId: 'retry-1',
        roomRevision: revision,
        turnId: source.id,
        outcome: 'answered',
        answerTurnId: answer.id,
        landed: true,
        announcement: 'Jill\'s passage search is ready, under the reply.',
        message: ''
      });
      // The answer's projection carries the stamp the drawing reads, and no warning of its own.
      expect(viewOf(answer.id)?.trailerRetryAnswer).toEqual({ sourceTurnId: source.id, trailersOnly: true });
      expect(viewOf(answer.id)?.trailerWarning).toBeUndefined();
      expect(viewOf(request.id)?.trailerRetryRequest).toEqual({ sourceTurnId: source.id });
      // The room has moved on: the source's warning no longer offers Try again.
      expect(viewOf(source.id)?.trailerWarning?.retry).toBe('not-latest');
    });

    it('records an answer with prose beside its trailer as not trailers-only', async () => {
      answerWith(`${PROSE}\n\n${LANDS}`);

      const result = await press();

      const answer = lastReply();
      expect(answer.trailerRetryAnswer).toEqual({ sourceTurnId: source.id, trailersOnly: false });
      expect(answer.content).toContain(PROSE);
      expect(answer.passageSearchRequest).toEqual(expect.objectContaining({ scopes: [{ kind: 'group', group: 'chapters' }] }));
      expect(result).toEqual(expect.objectContaining({ outcome: 'answered', answerTurnId: answer.id, landed: true }));
    });

    it('answers landed: false when the answer drops its request again, and that answer offers Try again in turn', async () => {
      answerWith(DROPPED);

      const result = await press();

      const answer = lastReply();
      expect(answer.trailerRetryAnswer).toEqual({ sourceTurnId: source.id, trailersOnly: true });
      expect(answer.trailerOutcomes).toEqual({ passageSearch: { cards: 0, dropped: [{ reason: 'unknown-group', count: 1 }] } });
      expect(answer.droppedTrailerFrames).toEqual([{ kind: 'passage-search', text: DROPPED }]);
      expect(result).toEqual(expect.objectContaining({ outcome: 'answered', answerTurnId: answer.id, landed: false, message: '' }));
      expect(viewOf(answer.id)?.trailerWarning).toEqual(expect.objectContaining({ retry: 'offered' }));
      // A second press on the answer runs again (no automatic retry, one attempt per press).
      source = answer;
      answerWith(LANDS);
      expect(await press()).toEqual(expect.objectContaining({ outcome: 'answered', landed: true }));
      expect(lastReply().trailerRetryAnswer).toEqual({ sourceTurnId: answer.id, trailersOnly: true });
    });

    it('records an answer with no trailer at all as answered, not trailers-only', async () => {
      answerWith(PROSE);

      const result = await press();

      const answer = lastReply();
      expect(answer.trailerRetryAnswer).toEqual({ sourceTurnId: source.id, trailersOnly: false });
      expect(answer.passageSearchRequest).toBeUndefined();
      // Prose alone sent nothing again: answered, but nothing landed, and nothing to announce.
      expect(result).toEqual(expect.objectContaining({ outcome: 'answered', answerTurnId: answer.id, landed: false }));
      expect(result.announcement).toBeUndefined();
    });

    it('logs turn ids, kinds and counts: never the frame, the group or the question', async () => {
      answerWith(DROPPED);
      await press();
      const written = logs();
      expect(written).toContain(`[WorkshopTrailerRetryHandler] press taken turn=${source.id} kinds=passage-search frames=1 corrections=0`);
      expect(written).toContain('[WorkshopTrailerRetryHandler] press answered');
      for (const secret of [MISSPELLED_GROUP, QUESTION_SENTINEL, 'prose-minion-passage-search>']) {
        expect(written).not.toContain(secret);
      }
    });
  });

  describe('a press that is refused runs nothing and adds no turn', () => {
    it.each([
      ['another room\'s press', () => ({ roomRevision: harness.session.readRoomRevision() + 1 }), 'room-changed'],
      ['a turn the room does not hold', () => ({ turnId: 'turn-404' }), 'no-turn'],
      ['a writer turn', () => ({ turnId: ledger().find((turn) => turn.participant === 'writer')!.id }), 'not-offered']
    ] as const)('refuses %s', async (_name, overrides, reason) => {
      const turns = ledger().length;
      expect(await press(overrides())).toEqual(expect.objectContaining({
        outcome: 'refused', reason, message: WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS[reason]
      }));
      expect(ledger()).toHaveLength(turns);
      expect(continued()).not.toHaveBeenCalled();
    });

    it('refuses a reply that is no longer the room\'s latest message, whose next message carried every per-turn frame', async () => {
      await send('And what of the Queen?');
      // The control: an ordinary message to the host carries the frames a retry never does.
      const ordinary = continued().mock.calls.at(-1)![1] as string;
      expect(ordinary).toContain(`<${WORKSHOP_TRAILER_OUTCOMES_FRAME_TAG}`);
      expect(ordinary).toContain(`<${WORKSHOP_REACTION_INVITE_TAG}`);
      expect(ordinary).toContain(`<${WORKSHOP_EDIT_OFFER_REMINDER_TAG}`);
      expect(viewOf(source.id)?.trailerWarning?.retry).toBe('not-latest');
      continued().mockClear();
      const turns = ledger().length;

      expect(await press()).toEqual(expect.objectContaining({ outcome: 'refused', reason: 'not-offered' }));
      expect(ledger()).toHaveLength(turns);
      expect(continued()).not.toHaveBeenCalled();
    });

    it('refuses a reply whose warning was dismissed', async () => {
      await route(MessageType.WORKSHOP_DISMISS_TRAILER_WARNING, {
        requestId: 'dismiss-1', roomRevision: harness.session.readRoomRevision(), turnId: source.id
      });
      await settle();
      expect(viewOf(source.id)?.trailerWarning).toBeUndefined();

      expect(await press()).toEqual(expect.objectContaining({ outcome: 'refused', reason: 'not-offered' }));
      expect(continued()).not.toHaveBeenCalled();
    });

    it('refuses a press while a reply is running, and never queues it', async () => {
      let finish: (value: unknown) => void = () => undefined;
      continued().mockImplementationOnce((() => new Promise((resolve) => {
        finish = resolve;
      })) as never);
      const running = route(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'And what of the Duchess?' });
      await Promise.resolve();
      const turns = ledger().length;

      expect(await press()).toEqual(expect.objectContaining({ outcome: 'refused', reason: 'run-active' }));
      expect(ledger()).toHaveLength(turns);
      finish(analysisResult('The Duchess comes later.', { conversationId: 'host-conv' }));
      await running;
      await settle();
      expect(continued()).toHaveBeenCalledTimes(1);
      expect(ledger().some((turn) => turn.trailerRetryRequest || turn.trailerRetryAnswer)).toBe(false);
    });

    it('answers nothing to a press that does not name a request, a room and a turn', async () => {
      const turns = ledger().length;
      const malformed = [
        { roomRevision: harness.session.readRoomRevision(), turnId: source.id },
        { requestId: '', roomRevision: harness.session.readRoomRevision(), turnId: source.id },
        { requestId: 'bad-revision', roomRevision: 'one', turnId: source.id },
        { requestId: 'bad-fraction', roomRevision: 1.5, turnId: source.id },
        { requestId: 'bad-turn', roomRevision: harness.session.readRoomRevision(), turnId: '' },
        { requestId: 'bad-turn-type', roomRevision: harness.session.readRoomRevision(), turnId: 7 },
        undefined
      ];
      for (const payload of malformed) {
        await route(MessageType.WORKSHOP_TRAILER_RETRY, payload);
      }
      await settle();

      expect(harness.posted(MessageType.WORKSHOP_TRAILER_RETRY_RESULT)).toEqual([]);
      expect(ledger()).toHaveLength(turns);
      expect(continued()).not.toHaveBeenCalled();
      expect(logs()).toContain('[WorkshopTrailerRetryHandler] press refused (reason=invalid-request)');
    });
  });

  describe('a run that is not adopted leaves no turns', () => {
    it('a failed run: failed, nothing recorded, and the warning still offers Try again', async () => {
      continued().mockRejectedValueOnce(new Error('socket hang up'));
      const turns = ledger().length;

      const result = await press();

      expect(continued()).toHaveBeenCalledTimes(1);
      expect(result).toEqual(expect.objectContaining({
        outcome: 'failed', reason: 'failed', message: WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS.failed
      }));
      expect(result.answerTurnId).toBeUndefined();
      expect(ledger()).toHaveLength(turns);
      expect(ledger().some((turn) => turn.trailerRetryRequest || turn.trailerRetryAnswer)).toBe(false);
      expect(harness.session.getSnapshot().activeRequestId).toBeUndefined();
      expect(viewOf(source.id)?.trailerWarning).toEqual(expect.objectContaining({ retry: 'offered' }));

      // And it can be pressed again.
      answerWith(LANDS);
      expect(await press()).toEqual(expect.objectContaining({ outcome: 'answered', landed: true }));
    });

    /** Hold the next host call until its signal aborts, then settle it as `settle` says; resolves `started` once called. */
    const holdUntilStopped = (settleStopped: (resolve: (value: unknown) => void, reject: (error: unknown) => void) => void) => {
      let started: () => void = () => undefined;
      const called = new Promise<void>((resolve) => {
        started = resolve;
      });
      continued().mockImplementationOnce(((_id: string, _message: string, options: { signal?: AbortSignal }) =>
        new Promise((resolve, reject) => {
          started();
          options.signal?.addEventListener('abort', () => settleStopped(resolve, reject));
        })) as never);
      return called;
    };

    it('while it runs, the posted state keeps the warning offering Try again, so the button keeps its place (PR #417 P2-1)', async () => {
      let finish: (value: unknown) => void = () => undefined;
      let started: () => void = () => undefined;
      const called = new Promise<void>((resolve) => {
        started = resolve;
      });
      continued().mockImplementationOnce((() => new Promise((resolve) => {
        started();
        finish = resolve;
      })) as never);
      const pressed = route(MessageType.WORKSHOP_TRAILER_RETRY, {
        requestId: 'mid-run', roomRevision: harness.session.readRoomRevision(), turnId: source.id
      });
      await called;

      // The ask stands in the ledger and the state the webview last drew was posted after it.
      const ask = ledger().at(-1)!;
      expect(ask.trailerRetryRequest).toEqual({ sourceTurnId: source.id });
      expect(viewOf(ask.id)).toBeDefined();
      expect(viewOf(source.id)?.trailerWarning?.retry).toBe('offered');

      finish(analysisResult(LANDS, { conversationId: 'host-conv' }));
      await pressed;
      await settle();
      expect(resultsOf('mid-run')).toEqual([expect.objectContaining({ outcome: 'answered', landed: true })]);
      // Once answered, the answer moves the room on.
      expect(viewOf(source.id)?.trailerWarning?.retry).toBe('not-latest');
    });

    const stopRetry = async (called: Promise<void>) => {
      const turns = ledger().length;
      const pressed = route(MessageType.WORKSHOP_TRAILER_RETRY, {
        requestId: 'stopped', roomRevision: harness.session.readRoomRevision(), turnId: source.id
      });
      await called;
      // While it runs, the ask stands in the ledger.
      expect(ledger().at(-1)?.trailerRetryRequest).toEqual({ sourceTurnId: source.id });
      await route(MessageType.CANCEL_WORKSHOP_REQUEST, { requestId: harness.session.getSnapshot().activeRequestId, domain: 'workshop' });
      await pressed;
      await settle();
      const answers = resultsOf('stopped');
      expect(answers).toHaveLength(1);
      return { result: answers[0], turns };
    };

    it('a stopped run whose call rejects with an AbortError: stopped, nothing recorded, the warning as it was', async () => {
      const called = holdUntilStopped((_resolve, reject) => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));

      const { result, turns } = await stopRetry(called);

      expect(result).toEqual(expect.objectContaining({
        outcome: 'failed', reason: 'stopped', message: WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS.stopped
      }));
      expect(ledger()).toHaveLength(turns);
      expect(ledger().some((turn) => turn.trailerRetryRequest || turn.trailerRetryAnswer)).toBe(false);
      expect(viewOf(source.id)?.trailerWarning).toEqual(expect.objectContaining({ retry: 'offered' }));
    });

    it('a stopped run whose call settles with partial content, as the engine does: nothing recorded, the warning as it was', async () => {
      // The real engine catches the abort and returns what it has (AgentRunEngine), so completion sees `aborted`.
      const called = holdUntilStopped((resolve) => resolve(analysisResult(LANDS, { conversationId: 'host-conv' })));

      const { result, turns } = await stopRetry(called);

      expect(result).toEqual(expect.objectContaining({
        outcome: 'failed', turnId: source.id, reason: 'stopped', message: WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS.stopped
      }));
      expect(result.answerTurnId).toBeUndefined();
      expect(ledger()).toHaveLength(turns);
      expect(ledger().some((turn) => turn.trailerRetryRequest || turn.trailerRetryAnswer || turn.passageSearchRequest)).toBe(false);
      expect(viewOf(source.id)?.trailerWarning).toEqual(expect.objectContaining({ retry: 'offered' }));
    });
  });
});
