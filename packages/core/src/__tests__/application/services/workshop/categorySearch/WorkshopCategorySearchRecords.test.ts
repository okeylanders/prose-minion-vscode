import { stampWorkshopCategorySearchOnReply, cancelWorkshopCategorySearchOnTurn } from '@/application/services/workshop/categorySearch/WorkshopCategorySearchRecords';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CATEGORY_SEARCH_DEFAULTS, type WorkshopCategorySearchDelivery, type WorkshopCategorySearchRequest } from '@messages';
import { decodeWorkshopCategorySearch } from '@/utils/workshopReplyCategorySearch';
import { extractWorkshopReplyControls, sanitizeWorkshopReplyForRetention, stripWorkshopReplyTrailersForStreaming } from '@/utils/workshopReplyControls';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { resolveWorkshopReplyCategorySearch, settleWorkshopReplyCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopReplyCategorySearch';
import { parseWorkshopPersistedSession, decodeWorkshopPersistedSessionCheckpoint } from '@/application/services/workshop/WorkshopPersistedSession';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';
import { HARNESS_ROOT, scriptedCheckpoint, setupCoordinator } from '../session/WorkshopCoordinatorHarness';

const category = 'Lights in the glasshouse';
const body = '<category>' + category + '</category>';
const path = '<path group="chapters">chapters/glasshouse.md</path>';
const frame = (inner: string) => '<prose-minion-category-search>' + inner + '</prose-minion-category-search>';
const request: WorkshopCategorySearchRequest = {
  category, ...CATEGORY_SEARCH_DEFAULTS, scopes: [{ kind: 'file', group: 'chapters', path: 'chapters/Glasshouse.md' }]
};

function deliveredRoom() {
  const room = new ScriptedWorkshopRoom().start();
  const first = room.hostMessage('Look for patterns.');
  const finishedLine = 'Category search finished: 2 terms, 3 occurrences in 1 file.';
  const second = room.hostMessage(finishedLine, { reply: 'I see a pattern.' });
  const raw = scriptedCheckpoint('category', room);
  const card = raw.workshop.turns.find(turn => turn.id === first.id)!;
  const writer = raw.workshop.turns.find(turn => turn.content === finishedLine)!;
  const reply = raw.workshop.turns.find(turn => turn.id === second.id)!;
  const delivery: WorkshopCategorySearchDelivery = {
    cardTurnId: first.id, words: 2, occurrences: 3, files: 1, filesPlanned: 2, filesLeftOut: 1,
    calls: { planned: 2, answered: 1, cut: 1, cancelled: 0, unsent: 0, failed: 0 }, ended: 'complete', shown: 1
  };
  card.categorySearchRequest = { ...request };
  writer.categorySearchResults = { cardTurnId: first.id };
  reply.categorySearchDelivery = delivery;
  return { raw, card, writer, reply, delivery, finishedLine };
}

describe('Category Search trailer and authoritative request', () => {
  it('uses the Search tab defaults and accepts only its exact options and the shared scope grammar', () => {
    expect(decodeWorkshopCategorySearch(body + '<excerpt/>')).toEqual({ category, ...CATEGORY_SEARCH_DEFAULTS, scopes: [{ kind: 'excerpt' }] });
    expect(decodeWorkshopCategorySearch(body + '<group match="act-one/**">chapters</group><relevance>broad</relevance><ngram-mode>bigrams</ngram-mode><word-limit>75</word-limit>'))
      .toEqual({ category, scopes: [{ kind: 'group', group: 'chapters', match: ['act-one/**'] }], relevance: 'broad', ngramMode: 'bigrams', wordLimit: 75 });
    for (const extra of ['<model>m</model>', '<relevance>any</relevance>', '<word-limit>076</word-limit>',
      '<relevance>focused</relevance><relevance>broad</relevance>', '<ngram-mode>regex</ngram-mode>', '<excerpt/>', '<category>another</category>']) {
      expect(decodeWorkshopCategorySearch(body + '<excerpt/>' + extra)).toBeUndefined();
    }
    for (const malformed of [body, '<category></category><excerpt/>', body + '<path group="chapters">../elsewhere</path>',
      '<category>' + 'x'.repeat(301) + '</category><excerpt/>', '<category><pattern>lights</pattern></category><excerpt/>']) {
      expect(decodeWorkshopCategorySearch(malformed)).toBeUndefined();
    }
  });

  it('hides every partial trailer, strips it from retained history and fences both reserved result delimiters', () => {
    const prose = 'Let me check.';
    const trailer = frame(body + path);
    for (let length = 1; length <= trailer.length; length++) {
      expect(stripWorkshopReplyTrailersForStreaming(prose + '\n' + trailer.slice(0, length)).trim()).toBe(prose);
    }
    expect(sanitizeWorkshopReplyForRetention(prose + '\n' + trailer)).toBe(prose);
    expect(sanitizeWorkshopReplyForRetention(trailer)).toBe('Asked for a category search.');
    for (const tag of ['prose-minion-category-search', 'prose-minion-category-search-results']) {
      expect(neutralizeReservedPersonaPromptDelimiters('<' + tag + '>quoted</' + tag + '>')).not.toContain('<');
    }
  });

  it('checks the listed catalog spelling once, drops an unknown scope, and logs counts without the writer’s material', async () => {
    const listing = {
      listGroupFiles: jest.fn(async () => [{ group: 'chapters' as const, relativePath: 'chapters/Glasshouse.md', absolutePath: '/novel/chapters/Glasshouse.md' }]),
      matchPatterns: jest.fn()
    };
    const room = { hasExcerpt: false, listing, signal: new AbortController().signal };
    const text = 'Let me check.\n\n' + frame(body + path + '<section>files</section>');
    const context = await resolveWorkshopReplyCategorySearch(text, room);
    const settled = settleWorkshopReplyCategorySearch(extractWorkshopReplyControls(text, { memoryOpen: false }).categorySearch, context);
    expect(settled.card).toEqual({ ...request, sections: ['files'] });
    expect(settled.logs.join(' ')).toContain('sections=files');
    expect(listing.listGroupFiles).toHaveBeenCalledTimes(1);
    expect(listing.listGroupFiles).toHaveBeenCalledWith(['chapters']);
    expect(settled.logs.join(' ')).not.toMatch(/glasshouse|novel|chapters/i);
    expect(await resolveWorkshopReplyCategorySearch(frame(body + '<excerpt/>'), room)).toMatchObject({ reason: 'no-excerpt' });
    expect(await resolveWorkshopReplyCategorySearch(frame(body + path.replace('glasshouse', 'missing')), room)).toMatchObject({ reason: 'unknown-file' });
    const mixed = frame(body + path) + '\n<prose-minion-passage-search><question>Where?</question><excerpt/></prose-minion-passage-search>';
    expect(extractWorkshopReplyControls(mixed, { memoryOpen: false }).categorySearch).toEqual({ rejections: ['extra'] });
    expect(await resolveWorkshopReplyCategorySearch(mixed, room)).toBeUndefined();
    expect(listing.listGroupFiles).toHaveBeenCalledTimes(2);
  });
});

describe('durable Category Search records', () => {
  it('reopens actual pre-feature named and rolling files, retaining the Passage Search card, reaction, billing and pin', async () => {
    // Produced by the Sprint 06 writer at f91a0bc4.
    const bytes = (suffix = '') => readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-category-search' + suffix + '.json'));
    const prior = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
    const { store, coordinator, fs, session } = setupCoordinator();
    const named = await store.saveNamed(prior);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + named.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    expect(session.readRoomLedger().at(-1)?.passageSearchRequest).toEqual(prior.workshop.turns.at(-1)?.passageSearchRequest);
    await coordinator.openNamed(prior.sessionId);
    await coordinator.saveNamed(prior.title, prior.sessionId);
    for (const opened of [await store.readNamed(prior.sessionId), await store.readCurrent()]) {
      expect(opened?.schemaVersion).toBe(2);
      expect(opened?.workshop.pinnedModel).toEqual(prior.workshop.pinnedModel);
      expect(opened?.workshop.reactions?.[0]).toMatchObject({ reaction: 'heart', author: { kind: 'writer' } });
      const reply = opened?.workshop.turns.at(-1);
      expect(reply).toEqual(prior.workshop.turns.at(-1));
      expect(reply?.inferenceCalls?.[0].billedCostUsd).toBeGreaterThan(0);
      expect(reply?.passageSearchRequest?.question).toBe('Where does the light come from?');
      expect(JSON.stringify(opened)).not.toContain('categorySearch');
    }
  });

  it('round-trips optional counts, rejects off-ledger or cross-kind receipts and accepts only the persisted exact fields', () => {
    const { raw, card, writer, reply } = deliveredRoom();
    expect(parseWorkshopPersistedSession(raw)).toEqual(raw);
    const withoutOptional = deliveredRoom().raw;
    const minimal = withoutOptional.workshop.turns.at(-1)!.categorySearchDelivery!;
    delete minimal.filesLeftOut;
    delete minimal.filesPlanned;
    delete minimal.calls.cut;
    minimal.calls.planned = 1;
    expect(parseWorkshopPersistedSession(withoutOptional)).toEqual(withoutOptional);
    for (const [id, patch] of [
      [card.id, { categorySearchRequest: { ...request, view: { status: 'pending' } } }],
      [card.id, { passageSearchRequest: { question: 'Also?', scopes: [{ kind: 'excerpt' }] } }],
      [card.id, { categorySearchRequest: { ...request, wordLimit: 42 } }],
      [writer.id, { categorySearchResults: { cardTurnId: 'absent' } }],
      [writer.id, { passageSearchResults: { cardTurnId: card.id } }],
      [writer.id, { categorySearchResults: undefined, passageSearchResults: { cardTurnId: card.id } }],
      [writer.id, { categorySearchResults: undefined }],
      [reply.id, { categorySearchDelivery: { ...reply.categorySearchDelivery, shown: 3 } }],
      [reply.id, { categorySearchDelivery: { ...reply.categorySearchDelivery, term: category } }],
      [reply.id, { categorySearchDelivery: { ...reply.categorySearchDelivery, calls: { ...reply.categorySearchDelivery!.calls, cut: 3 } } }]
    ] as const) {
      const bad = JSON.parse(JSON.stringify(raw)) as typeof raw;
      Object.assign(bad.workshop.turns.find(turn => turn.id === id)!, patch);
      expect(() => decodeWorkshopPersistedSessionCheckpoint(bad)).toThrow();
    }
  });

  it('projects counts-only transcript events and drops downstream receipts at a branch or rewind cut', async () => {
    const { raw, card, finishedLine } = deliveredRoom();
    const original = projectWorkshopTranscript(raw.workshop.turns, { title: raw.title, exportedAt: 0, timezone: 'UTC' } as never);
    card.categorySearchRequest!.sections = ['files'];
    const transcript = projectWorkshopTranscript(raw.workshop.turns, { title: raw.title, exportedAt: 0, timezone: 'UTC' } as never);
    expect(transcript).toEqual(original);
    expect(transcript.entries.filter(entry => entry.kind === 'event')).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: 'Asked for a category search of 1 scope.' }), expect.objectContaining({ text: finishedLine })
    ]));
    expect(JSON.stringify(transcript)).not.toMatch(/glasshouse|cardTurnId|categorySearchDelivery/i);
    const { coordinator, store, session } = setupCoordinator();
    await store.saveNamed(raw);
    await coordinator.initialize();
    await coordinator.openNamed(raw.sessionId);
    const branch = await coordinator.branchFrom({ kind: 'afterTurn', turnId: card.id });
    const cut = branch.branch.workshop;
    expect(cut.turns.at(-1)?.categorySearchRequest).toEqual({ ...request, sections: ['files'] });
    expect(cut.turns.some(turn => turn.categorySearchDelivery || turn.categorySearchResults)).toBe(false);
    expect((await store.readNamed(raw.sessionId))!.workshop).toEqual(raw.workshop);
    await coordinator.openNamed(raw.sessionId);
    await coordinator.rewindTo({ kind: 'afterTurn', turnId: card.id }, { origin: 'writer' });
    expect(session.readRoomLedger().at(-1)?.categorySearchRequest).toEqual({ ...request, sections: ['files'] });
    expect(session.readRoomLedger().some(turn => turn.categorySearchDelivery || turn.categorySearchResults)).toBe(false);
  });
});

describe('Category Search result section persistence', () => {
  it('opens named and rolling Category cards saved by the ade4569a1 writer and saves them without a new field', async () => {
    const bytes = (suffix = '') => readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-search-sections' + suffix + '.json'));
    const prior = parseWorkshopPersistedSession(JSON.parse(bytes().toString()));
    const { store, coordinator, fs, session } = setupCoordinator();
    const named = await store.saveNamed(prior);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + named.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    const oldCard = prior.workshop.turns.at(-1)!.categorySearchRequest!;
    expect(oldCard.category).toBe('Tea things');
    expect(oldCard).not.toHaveProperty('sections');
    expect(session.readRoomLedger().at(-1)?.categorySearchRequest).toEqual(oldCard);
    await coordinator.openNamed(prior.sessionId);
    await coordinator.saveNamed(prior.title, prior.sessionId);
    for (const opened of [await store.readNamed(prior.sessionId), await store.readCurrent()]) {
      expect(opened?.schemaVersion).toBe(2);
      expect(opened?.workshop.turns.at(-1)?.categorySearchRequest).toEqual(oldCard);
    }
  });

  it('copies a canonical selection through cancellation and rejects malformed saves', () => {
    const { raw, card } = deliveredRoom();
    const selection: WorkshopCategorySearchRequest = { ...request, sections: ['files', 'context'] };
    stampWorkshopCategorySearchOnReply(card, true, { request: selection });
    selection.sections!.pop();
    expect(card.categorySearchRequest?.sections).toEqual(['files', 'context']);
    expect(parseWorkshopPersistedSession(raw)).toEqual(raw);
    const cancelled = { ...card };
    cancelWorkshopCategorySearchOnTurn(cancelled);
    expect(cancelled.categorySearchRequest).toMatchObject({ answer: 'cancelled', sections: ['files', 'context'] });
    for (const sections of [null, [], {}, 'files', ['context', 'files'], ['summary', 'summary'], ['clusters'], [''], [1]]) {
      Object.assign(card.categorySearchRequest!, { sections });
      expect(() => decodeWorkshopPersistedSessionCheckpoint(raw)).toThrow();
    }
  });
});
