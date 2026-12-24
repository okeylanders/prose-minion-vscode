/**
 * A run that comes back all thinking, through the real router, room handler,
 * side pass, session and completion (ADR 2026-07-10, addendum 2026-12-22b
 * T9). The provider is the harness's mock. Invented text: Alice.
 */
import { MessageType } from '@messages';
import { analysisResult, createWorkshopRouteTestHarness, message, type WorkshopRouteTestHarness } from './WorkshopRouteTestHarness';
import { fakePassageSearch } from './passageSearchRouteFixtures';
import { passageSearchRouteDriver } from './passageSearchRouteDriver';

const LINE = 'The model spent 18,000 of its 18,000 output tokens thinking and reached its limit before it wrote a reply. '
  + 'Lower its Reasoning in the model picker, raise Max Tokens in settings, or choose another model.';
const allThinking = (conversationId: string) => analysisResult(LINE, {
  conversationId, replySource: 'host-fallback', finishReason: 'length', inferenceCalls: [{ purpose: 'reply', billedCostUsd: 0.03 }]
}) as never;
const settle = async () => {
  for (let round = 0; round < 10; round += 1) { await new Promise(resolve => setImmediate(resolve)); }
};
const errors = (harness: WorkshopRouteTestHarness) => harness.posted(MessageType.ERROR).map(entry => entry.payload);
/** Hold each continued run's exchange as the engine does, and count what the owner committed. */
function holdExchanges(harness: WorkshopRouteTestHarness, results: unknown[]) {
  const commit = jest.fn(() => true);
  const held: boolean[] = [];
  for (const result of results) {
    harness.service.continueConversation.mockImplementationOnce((async (_id: string, _text: string, options: { deferRetention?: (commit: () => boolean) => void }) => {
      held.push(options.deferRetention !== undefined);
      options.deferRetention?.(commit);
      return result;
    }) as never);
  }
  return { commit, held };
}

describe('a run that is all thinking', () => {
  it('ends a tool run with the host\'s line and its cost, and makes no synthesis call', async () => {
    const harness = createWorkshopRouteTestHarness();
    await harness.pin();
    harness.service.analyzeProse.mockResolvedValueOnce(allThinking('empty-conv'));
    await harness.runProse();
    await settle();
    expect(harness.service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    expect(harness.service.continueConversation).not.toHaveBeenCalled();
    expect(harness.service.discardConversation).toHaveBeenCalledWith('empty-conv');
    const last = harness.session.readRoomLedger().at(-1)!;
    expect(last).toMatchObject({ artifact: 'tool_report', content: LINE, noMessage: true, inferenceCalls: [{ billedCostUsd: 0.03 }] });
    expect(harness.posted(MessageType.STREAM_COMPLETE).at(-1)?.payload).toMatchObject({ content: LINE, cancelled: false });
    expect(harness.session.getSnapshot().activeRequestId).toBeUndefined();

    // The persona's next message is told of the run, never given the line as the tool's report.
    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Does Alice hurry?' }) as never);
    await settle();
    const [input] = harness.service.startWorkshopPersonaConversation.mock.calls[0] as unknown as [{ message: string }];
    expect(input.message).toContain('returned no report.');
    expect(input.message).not.toContain('output tokens thinking');
  });

  it('keeps an earlier report\'s follow-up conversation', async () => {
    const harness = createWorkshopRouteTestHarness();
    await harness.pin();
    await harness.runProse();
    await settle();
    harness.service.analyzeProse.mockResolvedValueOnce(allThinking('empty-conv'));
    await harness.runProse();
    await settle();
    expect(harness.session.getToolSidecarConversationId('prose')).toBe('tool-conv');
    expect(harness.service.discardConversation).not.toHaveBeenCalledWith('tool-conv');
  });

  it('marks a persona\'s turn from the run, never from its words', async () => {
    const harness = createWorkshopRouteTestHarness();
    await harness.pin();
    harness.service.startWorkshopPersonaConversation.mockResolvedValueOnce(allThinking('host-conv'));
    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Does Alice hurry?' }) as never);
    await settle();
    expect(harness.session.readRoomLedger().at(-1)).toMatchObject({ participant: 'host', content: LINE, noMessage: true, inferenceCalls: [{ billedCostUsd: 0.03 }] });

    harness.service.continueConversation.mockResolvedValueOnce(analysisResult(LINE, { conversationId: 'host-conv', replySource: 'provider', finishReason: 'stop' }) as never);
    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Say that again.' }) as never);
    await settle();
    expect(harness.session.readRoomLedger().at(-1)).toMatchObject({ content: LINE });
    expect(harness.session.readRoomLedger().at(-1)?.noMessage).toBeUndefined();
  });

  it('rolls back a Try again, says why, and leaves the warning to press again', async () => {
    const harness = createWorkshopRouteTestHarness({ passageSearch: fakePassageSearch().ports });
    await harness.pin();
    const dropped = '<prose-minion-passage-search>\n<question>Where is the watch?</question>\n<group>chaptrs</group>\n</prose-minion-passage-search>';
    harness.service.startWorkshopPersonaConversation.mockResolvedValueOnce(analysisResult(`Looking now.\n\n${dropped}`, { conversationId: 'host-conv' }) as never);
    await harness.router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: 'Find the watch.' }) as never);
    await settle();
    const source = harness.session.readRoomLedger().at(-1)!;
    const before = harness.session.readRoomLedger().length;
    const { commit, held } = holdExchanges(harness, [allThinking('host-conv'), analysisResult('Here it is again.', { conversationId: 'host-conv' })]);
    const press = async (requestId: string) => {
      await harness.router.route(message(MessageType.WORKSHOP_TRAILER_RETRY, { requestId, roomRevision: harness.session.readRoomRevision(), turnId: source.id }) as never);
      await settle();
      return harness.posted(MessageType.WORKSHOP_TRAILER_RETRY_RESULT).map(entry => entry.payload).find(payload => payload.requestId === requestId);
    };
    expect(await press('one')).toMatchObject({ outcome: 'failed', reason: 'failed' });
    expect(harness.session.readRoomLedger()).toHaveLength(before);
    expect(errors(harness).at(-1)).toMatchObject({ message: expect.stringContaining('Jill sent no reply.'), details: LINE });
    expect(commit).not.toHaveBeenCalled();
    expect(harness.service.discardConversation).not.toHaveBeenCalledWith('host-conv');

    expect(await press('two')).toMatchObject({ outcome: 'answered' });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(held).toEqual([true, true]);
  });

  it('rolls back a search\'s results, says why, and leaves the card ready to send', async () => {
    const driver = await passageSearchRouteDriver();
    const before = driver.ledger().length;
    const { commit, held } = holdExchanges(driver.harness, [allThinking('host-conv'), analysisResult('The watch opens it.', { conversationId: 'host-conv' })]);
    await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'key-1' });
    expect(driver.ledger()).toHaveLength(before);
    expect(await driver.view()).toMatchObject({ status: 'ready' });
    expect(errors(driver.harness).at(-1)).toMatchObject({ details: LINE });
    expect(commit).not.toHaveBeenCalled();

    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_SEND))[0].outcome).toBe('done');
    expect(await driver.view()).toMatchObject({ status: 'delivered' });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(held).toEqual([true, true]);
    expect(driver.search.run).toHaveBeenCalledTimes(1);
  });
});
