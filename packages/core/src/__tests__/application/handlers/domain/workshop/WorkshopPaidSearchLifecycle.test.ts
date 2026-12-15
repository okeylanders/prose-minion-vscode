import { WorkshopPassageSearchResults } from '@handlers/domain/workshop/WorkshopPassageSearchDelivery';
import { MessageType, type WorkshopCategorySearchRequest, type WorkshopTurn } from '@messages';
import type { WorkshopCategorySearchHeldResult } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchPort';
import { ScriptedWorkshopRoom } from '@/__tests__/application/services/workshop/session/ScriptedWorkshopRoom';
import { scriptedCheckpoint, setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';
import { passageSearchRouteDriver } from './passageSearchRouteDriver';
import { aliceResult, fakePassageSearch } from './passageSearchRouteFixtures';

const CATEGORY: WorkshopCategorySearchRequest = {
  category: 'private category phrase', scopes: [{ kind: 'excerpt' }], relevance: 'focused', ngramMode: 'words', wordLimit: 50
};

async function paidRoom(extraPassageCards = 0, request = CATEGORY) {
  const scripted = new ScriptedWorkshopRoom().start('The lamps burned along the road.');
  const categoryCard = scripted.hostMessage('What does the road feel like?');
  const passageCard = scripted.hostMessage('What does the path reveal?');
  const extras = Array.from({ length: extraPassageCards }, (_, index) => scripted.hostMessage(`What about lamp ${index + 1}?`));
  scripted.hostMessage('Where does the path end?');
  const saved = scriptedCheckpoint('roads', scripted);
  const turns = saved.workshop.turns as WorkshopTurn[];
  turns.find(t => t.id === categoryCard.id)!.categorySearchRequest = request;
  for (const card of [passageCard, ...extras]) {
    turns.find(turn => turn.id === card.id)!.passageSearchRequest = { question: 'Where do lamps appear?', scopes: [{ kind: 'excerpt' }] };
  }
  const real = setupCoordinator();
  await real.store.saveNamed(saved);
  await real.coordinator.initialize();
  await real.coordinator.openNamed('roads');
  const passage = fakePassageSearch();
  const held: WorkshopCategorySearchHeldResult = {
    counts: {
      words: 2, occurrences: 5, files: 1, ended: 'word-limit',
      calls: { planned: 1, answered: 1, failed: 0, cancelled: 0, unsent: 0 }
    },
    partial: true, finishedLine: 'Found two terms.', message: 'Read the category results.',
    frame: () => ({ frame: '<workshop-category-search-results>private results phrase</workshop-category-search-results>', shown: 2, summary: false }),
    openReport: jest.fn().mockResolvedValue(true)
  };
  let key = 'initial-price';
  const run = jest.fn(async (_signal: AbortSignal) => held);
  const category = {
    plan: jest.fn(async () => ({
      estimate: { planKey: key, calls: 1, files: 1, organizes: false, model: 'example/category', usd: 0.001 }, run
    }))
  };
  const driver = await passageSearchRouteDriver({
    session: real.session,
    persistence: {
      openRoomInstance: real.coordinator.openRoomInstance, onRoomReplaced: real.coordinator.onRoomReplaced,
      isSessionOperationPending: () => real.coordinator.isSessionOperationPending()
    },
    passageSearch: { ...passage.ports, category }
  }, categoryCard.id);
  const categoryView = async () => {
    await driver.route(MessageType.WORKSHOP_REQUEST_SESSION, {});
    return driver.harness.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.session.turns
      .find((turn: WorkshopTurn) => turn.id === categoryCard.id)?.categorySearchRequest?.view;
  };
  return { driver, extras, categoryView, real, category, run, passage, passageCard, categoryCard, held, changePrice: () => { key = 'new-price'; } };
}

it('reprices category work and sends partial evidence once on the writer’s press, even across a rewind', async () => {
  const { driver, real, categoryView, changePrice, run, held, categoryCard } = await paidRoom();
  const estimate = (await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_ESTIMATE))[0];
  expect(estimate.estimate).toMatchObject({ calls: 1, usd: 0.001, planKey: 'initial-price' });
  changePrice();
  const stale = (await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, {planKey: estimate.estimate.planKey}))[0];
  expect(stale).toMatchObject({outcome: 'price-changed', estimate: {planKey: 'new-price'}});
  expect(run).not.toHaveBeenCalled();
  await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, {planKey: stale.estimate.planKey});
  expect(await categoryView()).toMatchObject({status: 'ready', partial: true});
  expect(driver.harness.service.continueConversation).not.toHaveBeenCalled();
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_OPEN_REPORT))[0].outcome).toBe('done');
  expect(held.openReport).toHaveBeenCalledTimes(1);

  const latestWriter = driver.ledger().filter(turn => turn.role === 'user').at(-1)!;
  await real.coordinator.rewindTo({kind: 'beforeTurn', turnId: latestWriter.id}, {origin: 'writer'});
  expect(await categoryView()).toMatchObject({status: 'ready', partial: true});
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_SEND))[0].outcome).toBe('done');
  expect(run).toHaveBeenCalledTimes(1);
  expect(driver.ledger().filter(turn => turn.categorySearchResults)).toHaveLength(1);
  const receipt = driver.ledger().at(-1)!.categorySearchDelivery;
  expect(receipt).toMatchObject({cardTurnId: categoryCard.id, words: 2, shown: 2});
  expect(await categoryView()).toMatchObject({status: 'delivered', shown: 2, reportHeld: true});
  const posted = driver.harness.posted(MessageType.WORKSHOP_SESSION_STATE).at(-1)!.payload.session.turns;
  expect(posted.some((turn: WorkshopTurn) => turn.categorySearchDelivery)).toBe(false);
  expect(driver.logs()).not.toMatch(/private category phrase|private results phrase/);
});

it('shares the run slot with Passage Search and keeps the stopped operation’s result for the writer', async () => {
  const { driver, categoryView, run, passage, passageCard, held } = await paidRoom();
  let release!: () => void;
  run.mockImplementationOnce(async () => {
    await new Promise<void>(resolve => { release = resolve; });
    return held;
  });
  const {running} = await driver.act(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, {planKey: 'initial-price'});
  await driver.settle();
  const blocked = (await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, {turnId: passageCard.id, planKey: 'key-1'}))[0];
  expect(blocked.reason).toBe('search-running');
  expect(passage.plan).not.toHaveBeenCalled();
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_STOP))[0].outcome).toBe('done');
  expect(run.mock.calls[0][0].aborted).toBe(true);
  release();
  await running;
  expect(driver.harness.service.continueConversation).not.toHaveBeenCalled();
  expect(await categoryView()).toMatchObject({status: 'ready', partial: true});
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_DISCARD))[0].outcome).toBe('done');
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_CANCEL))[0].outcome).toBe('done');
  expect(await categoryView()).toMatchObject({status: 'cancelled'});
});

it('automatically delivers a complete Category Search through the same directed run, tallying its own evidence', async () => {
  const { driver, held, categoryView } = await paidRoom();
  held.partial = false;
  held.counts.ended = 'complete';
  const result = (await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'initial-price' })).at(-1);
  expect(result).toMatchObject({ outcome: 'finished', message: expect.stringContaining('The results were sent.') });
  expect(await categoryView()).toMatchObject({ status: 'delivered', counts: { ended: 'complete', words: 2 } });
  const call = driver.harness.service.continueConversation.mock.calls.at(-1)!;
  const options = call[2] as { contextTally: { snapshot(): Record<string, number> } };
  expect(options.contextTally.snapshot()['room.category-search']).toBeGreaterThan(0);
  expect(options.contextTally.snapshot()['room.passage-search']).toBeUndefined();
});

it('counts held results of both kinds toward the same limit and frees a place when either is discarded', async () => {
  const { driver, passage, passageCard, extras } = await paidRoom(3);
  passage.result = aliceResult(2, { ended: 'stopped' });
  await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'initial-price' });
  for (const card of [passageCard, ...extras.slice(0, 2)]) {
    expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { turnId: card.id, planKey: 'key-1' })).at(-1).outcome).toBe('finished');
  }
  const fifth = { turnId: extras[2].id, planKey: 'key-1' };
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, fifth))[0].reason).toBe('results-full');
  expect(passage.plan).toHaveBeenCalledTimes(3);
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_DISCARD))[0].outcome).toBe('done');
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, fifth)).at(-1).outcome).toBe('finished');
});

it('keeps a held Category result on Rewind only for the same effective selection and surviving receipt', async () => {
  const { real, categoryCard, held } = await paidRoom();
  const card = { ...real.session.readRoomLedger().find(turn => turn.id === categoryCard.id)! };
  const ledger = [card];
  const delivery = new WorkshopPassageSearchResults({
    readRoomLedger: () => ledger, readRoomRevision: () => 1,
    getSelectedPersonaId: () => 'jill', isLivePersonaGuest: jest.fn(), markPassageSearchResultsTurn: jest.fn()
  }, {
    openRoomInstance: () => 1, onRoomReplaced: jest.fn(), activeRunLabel: jest.fn(), sessionOperationPending: jest.fn(), runDirected: jest.fn()
  }, jest.fn());
  const rewind = () => delivery.roomReplaced({ instance: 1, rewound: true });
  delivery.hold(card.id, { ...held, kind: 'category' });
  card.categorySearchRequest = { ...CATEGORY, sections: ['summary', 'context'] };
  rewind();
  expect(delivery.holdsUndelivered()).toBe(true);
  ledger.push({ ...card, id: 'receipt', categorySearchRequest: undefined,
    categorySearchDelivery: { ...held.counts, cardTurnId: card.id, shown: 1 } });
  rewind();
  expect(delivery.holdsUndelivered()).toBe(false);
  expect(delivery.resultOf(card.id)).toBeDefined();
  ledger.pop();
  rewind();
  expect(delivery.holdsUndelivered()).toBe(true);
  card.categorySearchRequest.sections = ['files'];
  rewind();
  expect(delivery.resultOf(card.id)).toBeUndefined();
});

it('waits for consent on files-only partial results and rolls back a failed delivery before retry', async () => {
  const { driver, category, categoryView, run, categoryCard } = await paidRoom(0, { ...CATEGORY, sections: ['files'] });
  await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN, { planKey: 'initial-price' });
  expect(category.plan).toHaveBeenCalledWith(expect.objectContaining({ sections: ['files'] }), expect.anything());
  expect(driver.harness.service.continueConversation).not.toHaveBeenCalled();
  driver.harness.service.continueConversation.mockRejectedValueOnce(new Error('socket hang up'));
  const failed = (await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_SEND))[0];
  expect(failed).toMatchObject({ outcome: 'refused', reason: 'delivery-failed' });
  expect(driver.ledger().some(turn => turn.categorySearchResults || turn.categorySearchDelivery)).toBe(false);
  expect(await categoryView()).toMatchObject({ status: 'ready', partial: true });
  expect((await driver.done(MessageType.WORKSHOP_PASSAGE_SEARCH_SEND))[0].outcome).toBe('done');
  expect(run).toHaveBeenCalledTimes(1);
  expect(driver.ledger().at(-1)?.categorySearchDelivery).toMatchObject({ cardTurnId: categoryCard.id, shown: 2 });
  expect(driver.ledger().filter(turn => turn.categorySearchResults)).toHaveLength(1);
});
