/**
 * Guard the session-recall grammar prompt (ADR 2026-10-05 §8) against drift
 * from the code it teaches:
 *
 * - every number it quotes is pinned to PROMPT_BUDGETS, and it quotes no
 *   other number;
 * - every XML example decodes through the real codec to the request the
 *   prose describes, and every example shown as refused gets the reason the
 *   prose names;
 * - the continuation and hint forms it teaches are exactly the forms the
 *   renderers emit over real saved sessions, both ways, and each followed as
 *   the prompt says decodes to the read it promises; bookmark forms too
 *   (ADR 2026-11-05 D2), over a real bookmarked message.
 */
import { parseWorkshopOpenTabRef, workshopOpenTabMessageRef } from '@shared/utils/workshopOpenTabRef';
import { parseWorkshopSavedTurnRef } from '@shared/utils/workshopSavedTurnRef';
import { workshopRecallMessageRefPart } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRenderer';
import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WorkshopCapabilityXmlCodec } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import {
  renderWorkshopRecallCatalog,
  renderWorkshopRecallRead,
  renderWorkshopRecallSearch
} from '@/application/services/workshop/recall/WorkshopTranscriptRecallRenderer';
import type { WorkshopCapabilityInspection } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { workshopRoomSearchContinuation } from '@/application/services/workshop/recall/WorkshopRecallRoomSearch';
import { renderWorkshopRecallTodos, WORKSHOP_RECALL_MINIMUM_TODO_CHARACTERS } from '@/application/services/workshop/recall/WorkshopRecallTodoList';
import type { WorkshopRecallTodosRequest } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import { saveBusyRoom, saveTodoCorpus } from '@/__tests__/application/services/workshop/recall/workshopRecallTodoFixtures';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WORKSHOP_RECALL_READ_DETAILS, type WorkshopRecallReadDetail, type WorkshopTranscriptRecallRequest } from '@shared/types/workshopCapabilities';
import { RECALL_ROOT, saveRecallRoom } from '@/__tests__/application/services/workshop/recall/workshopRecallFixtures';
import {
  renderWorkshopRecallBookmarkMessage,
  renderWorkshopRecallBookmarks
} from '@/application/services/workshop/recall/WorkshopRecallBookmarkList';

const PROMPT = fs.readFileSync(path.resolve(__dirname,
  '../../../resources/system-prompts/workshop-personas/transcript-recall-capability.md'), 'utf8');
const budgets = PROMPT_BUDGETS.workshopTranscriptRecall;
const codec = new WorkshopCapabilityXmlCodec();

/** The session ids the prompt's examples use. */
const A = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const B = '91c2d7aa-3e04-4b6f-8a15-0d6e7f2c9b38';

const call = (body: string): string =>
  `<prose-minion-tool-call name="transcript.read">${body}</prose-minion-tool-call>`;
const number = (quoted: string): number => Number(quoted.replace(/,/g, ''));

/** Prose only: no fenced XML examples. */
const prose = PROMPT.replace(/```[\s\S]*?```/g, '');

describe('session-recall prompt ↔ PROMPT_BUDGETS', () => {
  const pinned: ReadonlyArray<readonly [RegExp, number[]]> = [
    [/at most ([\d,]+) `transcript\.read` calls in one user turn/, [budgets.readsPerTurn]],
    [/One read holds at most ([\d,]+) characters, and all the reads in one user turn share ([\d,]+)\./,
      [budgets.readCharacters, budgets.readCharactersPerTurn]],
    // With no window the clamp cannot measure a read, so a turn's reads share one read's worth (Slice 5 decision 1).
    [/When the size of your context window is unknown, the reads in one user turn share ([\d,]+) instead\./, [budgets.readCharacters]],
    [/One read may name at most ([\d,]+) sessions/, [budgets.readSessions]],
    [/It takes at most ([\d,]+) ranges/, [budgets.turnRanges]],
    // `<last>` (amendment 2026-12-29 T4).
    [/`<last>` takes ([\d,]+) to ([\d,]+) and applies to every session/, [1, budgets.lastMessages]],
    [/Each page of the catalog, a saved-session search or the to-do list covers up to the next ([\d,]+) eligible saved sessions, newest first\./,
      [budgets.sessionWindow]],
    [/`<recent>` accepts ([\d,]+) to ([\d,]+) and reads that many of the newest sessions that `<match>` and `<persona>` keep\. Without it, each page can cover up to ([\d,]+) sessions\./,
      [1, budgets.sessionWindow, budgets.sessionWindow]],
    // transcript.bookmarks (ADR 2026-11-05 D3).
    [/`<recent>` reads the newest N saved sessions, at most ([\d,]+); without it, the newest ([\d,]+)\./,
      [budgets.bookmarkSessions, budgets.bookmarkSessions]],
    [/`<session>` may be repeated to name at most ([\d,]+) sessions/, [budgets.bookmarkSessionsNamed]],
    [/it holds at most ([\d,]+) characters\./, [budgets.bookmarkQueryCharacters]],
    [/One list shows at most ([\d,]+) bookmarks in at most ([\d,]+) characters/, [budgets.bookmarkItems, budgets.bookmarkCharacters]],
    [/A message longer than ([\d,]+) characters is cut/, [budgets.bookmarkMessageCharacters]],
    [/`<from>` is the character to start from, at most ([\d,]+);/, [budgets.bookmarkFromMax]],
    [/Each read shows at most ([\d,]+) characters and ends with a continuation/, [budgets.bookmarkMessageCharacters]],
    // Past the last offset `<from>` takes, a window says what is left instead of continuing (PR #215 F-01).
    [/when what is left starts past ([\d,]+), the read says how much is left/, [budgets.bookmarkFromMax]],
    // transcript.reactions (ADR 2026-12-04 D11, D12).
    [/Saved sessions are read newest first, at most ([\d,]+)\./, [budgets.reactionSessions]],
    [/may be repeated, at most ([\d,]+) times, to keep messages with any of them/, [budgets.reactionFilters]],
    [/One call shows at most ([\d,]+) messages in at most ([\d,]+) characters/, [budgets.reactionRows, budgets.reactionCharacters]],
    [/its opening, at most ([\d,]+) characters/, [budgets.reactionSnippetCharacters]]
  ];

  it.each(pinned)('quotes %s from PROMPT_BUDGETS', (pattern, expected) => {
    const match = pattern.exec(prose);
    expect(match).not.toBeNull();
    expect(match!.slice(1).map(number)).toEqual(expected);
  });

  it('teaches the shared saved-session window and the allowed recent range in Workshop help', () => {
    const help = fs.readFileSync(path.resolve(__dirname, '../../../resources/help/workshop.md'), 'utf8');
    const sessions = help.split('## Earlier turns and saved sessions\n')[1]?.split('\n## ')[0];
    expect(sessions).toContain(
      `Session search, the session catalog and open to-do lookups each consider the newest ${budgets.sessionWindow} saved sessions`
    );
    expect(sessions).toContain(`the most recent 1–${budgets.sessionWindow} sessions`);
  });

  it('quotes no number it does not pin', () => {
    // Code spans quote XML and hints, whose turn numbers are examples; so are
    // "turn 1" and the "6.7" a writer might match. None of them is a limit.
    const examples = [/`[^`\n]*`/, /\bturn 1\b/, /\b6\.7\b/];
    const unpinned = [...pinned.map(([pattern]) => pattern), ...examples]
      .reduce((text, pattern) => text.replace(new RegExp(pattern.source, 'g'), ''), prose);
    expect(unpinned.match(/\d[\d,.]*/g)).toBeNull();
  });
});

describe('session-recall prompt examples, through the real codec', () => {
  const blocks = [...PROMPT.matchAll(/```xml\n([\s\S]*?)```/g)].map((block) => ({
    xml: block[1].trim(),
    // The prose line just before the block, which names a refusal when it shows one.
    lead: PROMPT.slice(0, block.index).trimEnd().split('\n').at(-1)!
  }));

  const expected: WorkshopCapabilityInspection[] = [
    { kind: 'request', request: { capability: 'transcript.catalog', match: '6.7', personaId: 'cliff' } },
    { kind: 'request', request: { capability: 'transcript.search', query: 'lighthouse mother', personaId: 'margot' } },
    { kind: 'request', request: { capability: 'transcript.search', query: 'lighthouse', scope: 'current' } },
    { kind: 'request', request: { capability: 'transcript.search', query: 'lighthouse', scope: 'all', page: 2 } },
    {
      kind: 'request',
      request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 38, to: 46 }, { from: 52, to: 52 }] }] }
    },
    {
      kind: 'request',
      request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 1, to: 30 }] }, { sessionId: B }] }
    },
    { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: A }], last: 6 } },
    { kind: 'request', request: { capability: 'transcript.tabs' } },
    { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: `tab@${A}` }], last: 6 } },
    { kind: 'request', request: { capability: 'transcript.todos', status: 'open', recent: 5, match: '6.7' } },
    {
      kind: 'request',
      request: { capability: 'transcript.bookmarks', scope: 'all', query: 'lighthouse', since: '2026-10-01', until: '2026-11-04' }
    },
    {
      kind: 'request',
      request: {
        capability: 'transcript.bookmarks',
        bookmark: { source: 'saved', sessionId: A, bookmarkId: 'bookmark-3-1759334400000' },
        from: 4000
      }
    },
    { kind: 'request', request: { capability: 'transcript.reactions', scope: 'all', reactions: ['heart', 'fire'], by: 'writer' } },
    { kind: 'invalid', reason: 'duplicate-session', field: 'session', operation: 'transcript.read' },
    {
      kind: 'request',
      request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 12, to: 12 }, { from: 15, to: 15 }] }], detail: 'full' }
    },
    { kind: 'invalid', reason: 'conflicting-detail', field: 'detail', operation: 'transcript.read' },
    // One call reads one bookmark, so two hints written together are refused.
    { kind: 'invalid', reason: 'duplicate-field', field: 'bookmark', operation: 'transcript.bookmarks' }
  ];

  it('shows exactly the examples this test decodes', () => {
    expect(blocks).toHaveLength(expected.length);
  });

  it.each(expected.map((inspection, index) => [index + 1, inspection] as const))(
    'example %i decodes to the request it describes, or the refusal it names',
    (ordinal, inspection) => {
      const { xml, lead } = blocks[ordinal - 1];
      expect(codec.inspect(xml)).toEqual(inspection);
      const named = /refused as `([a-z-]+)`/.exec(lead)?.[1];
      expect(named).toBe(inspection.kind === 'invalid' ? inspection.reason : undefined);
    }
  );

  it('follows the current and mixed-room continuation exactly, including escaped search text', () => {
    const query = 'café & <tide>';
    const current = { capability: 'transcript.search', scope: 'current', query } as const;
    const all = { ...current, scope: 'all', personaId: 'jill', match: 'port & coast', sessionId: A } as const;
    for (const original of [current, all]) {
      const next = workshopRoomSearchContinuation(original, 2);
      expect(codec.inspect(next)).toEqual({ kind: 'request', request: { ...original, page: 2 } });
    }
    const example = blocks.find(({ xml }) => xml.includes('<scope>all</scope>') && xml.includes('<page>2</page>'));
    expect(example?.xml.replace(/>\s+</g, '><')).toBe(workshopRoomSearchContinuation({
      capability: 'transcript.search', query: 'lighthouse', scope: 'all'
    }, 2));
  });

  it('extracts every Go to message control the prompt teaches, each kind of ref (ADR 2026-12-04 D12)', () => {
    const examples = [...PROMPT.matchAll(/`(<prose-minion-go-to-turn>([^<]+)<\/prose-minion-go-to-turn>)`/g)];
    expect(examples.map(([, , ref]) => ref)).toEqual([
      'current@room-id/turn-12',
      '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10/turn-7',
      '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10',
      'tab@6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10/turn-7',
      'tab@6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10'
    ]);
    for (const [, control, ref] of examples) {
      const controls = extractWorkshopReplyControls('Here it is.\n' + control, { memoryOpen: false });
      expect(controls.goTo).toEqual({ ref, rejections: [] });
    }
    // The saved forms read as saved refs; the live one does not.
    expect(parseWorkshopSavedTurnRef(examples[1][2])).toEqual({ sessionId: '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10', turnId: 'turn-7' });
    expect(parseWorkshopSavedTurnRef(examples[2][2])).toEqual({ sessionId: '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10' });
    expect(parseWorkshopSavedTurnRef(examples[0][2])).toBeUndefined();
    // An open tab's two forms (amendment 2026-12-29 T6), and the ref as a read prints it.
    expect(parseWorkshopOpenTabRef(examples[3][2])).toEqual({ sessionId: A, turnId: 'turn-7' });
    expect(parseWorkshopOpenTabRef(examples[4][2])).toEqual({ sessionId: A });
    expect(PROMPT).toContain('`message tab@{session id}/{turn id}`');
    expect(workshopOpenTabMessageRef(`tab@${A}`, 'turn-7')).toBe(examples[3][2]);
  });

  it('names the message ref as the renderer prints it on a saved hit', () => {
    expect(PROMPT).toContain('`message {session id}/{turn id}`');
    expect(workshopRecallMessageRefPart('6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10', 'turn-7'))
      .toBe(' · message 6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10/turn-7');
  });

  it('names persona labels the codec accepts', () => {
    for (const persona of ['agnes', 'Sister Agnes']) {
      expect(PROMPT).toContain(`\`${persona}\``);
      expect(codec.inspect(`<prose-minion-tool-call name="transcript.catalog"><persona>${persona}</persona></prose-minion-tool-call>`))
        .toEqual({ kind: 'request', request: { capability: 'transcript.catalog', personaId: 'agnes' } });
    }
  });

  it('teaches answering from a bounded read, then naming and offering what is left', () => {
    expect(prose).toContain('When a limit or a refusal leaves turns unread, answer from what you have, then tell the writer ' +
      'which sessions and turns are left and offer to read them next.');
    // The window does not reset with the next turn, so its offer is a narrower read (PR 131 re-review).
    expect(prose).toContain('when the context window did, a later turn may not have more room, so offer a narrower read');
    expect(prose).toContain('Do not stop to ask first');
    expect(prose).toContain('instead of presenting a partial answer as complete');
  });

  it('teaches the to-do statuses the codec accepts', () => {
    for (const status of ['open', 'completed', 'dismissed', 'all']) {
      expect(PROMPT).toContain(`\`${status}\``);
      expect(codec.inspect(`<prose-minion-tool-call name="transcript.todos"><status>${status}</status></prose-minion-tool-call>`))
        .toMatchObject({ kind: 'request', request: { status } });
    }
  });
});

describe('session-recall prompt hints, against the renderers', () => {
  /**
   * "Continue with …", "read it in full with …", and "Read around a hit …" as
   * the prompt quotes them, without a closing period.
   */
  const taught = [...PROMPT.matchAll(/^- `((?:Continue with|read it in full with|Read around a hit)[^`]*?)\.?`/gm)]
    .map(([, form]) => form)
    // A bookmark's forms are held to the bookmark renderer below.
    .filter((form) => !form.includes('<bookmark>'));

  /** A taught form as a whole-line pattern: any session id, any turn numbers. */
  const pattern = (form: string): RegExp => new RegExp(`^${
    form
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(new RegExp(`${A}|${B}`, 'g'), '[A-Za-z0-9._:-]+')
      .replace(/\d+(?:-\d+)?/g, '\\d+(?:-\\d+)?')
  }$`);

  /** A report, then more discussion than one small read holds. */
  const chat = (session: WorkshopSessionService, advance: (milliseconds: number) => void, tag: string): void => {
    session.setExcerpt({
      text: 'The laughter was raucous.',
      source: { kind: 'file', sourceUri: `file://${RECALL_ROOT}/drafts/${tag}.md`, relativePath: `drafts/${tag}.md` }
    });
    session.setSessionScope('excerpt');
    advance(60_000);
    session.beginToolRun('stock-and-signature', `${tag}-report`);
    session.completeToolReport(`${tag}-report`, `Lighthouse report. ${'The beat lands on a stock gesture. '.repeat(40)}`,
      `conv-${tag}-report`, undefined, false, []);
    for (let reply = 1; reply <= 6; reply += 1) {
      advance(60_000);
      session.beginPersonaMessage(`${tag}-${reply}`, `Where does the lighthouse scene go, part ${reply}?`);
      advance(60_000);
      session.completeRun(`${tag}-${reply}`, `Reply ${reply}. ${'word '.repeat(400)}`, undefined, false, `runtime-${tag}`);
    }
  };

  let emitted: string[];
  /** Each read's rendered text, by its session count and detail. */
  const reads = new Map<string, string>();

  beforeAll(async () => {
    const first = await saveRecallRoom('First chat', (session, advance) => chat(session, advance, 'first'), { idPrefix: 'first' });
    const second = await saveRecallRoom('Second chat', (session, advance) => chat(session, advance, 'second'),
      { fs: first.fs, idPrefix: 'second' });
    const recall = new WorkshopTranscriptRecallService(second.store, second.coordinator, second.log);
    const signal = new AbortController().signal;
    const now = Date.parse('2026-10-06T12:00:00.000Z');
    const read = async (sessionIds: string[], detail: WorkshopRecallReadDetail) => renderWorkshopRecallRead(
      await recall.read({ sessions: sessionIds.map((sessionId) => ({ sessionId })), detail }, signal),
      { now, readCharacters: 6_000 * sessionIds.length + 2_000 }
    ).content;
    // Every combination the renderers tell apart, one session or several, in
    // every detail, so no read's forms go unsampled (PR 131 review F-01).
    for (const sessionIds of [[first.savedSessionId], [first.savedSessionId, second.savedSessionId]]) {
      for (const detail of WORKSHOP_RECALL_READ_DETAILS) {
        reads.set(`${sessionIds.length}:${detail}`, await read(sessionIds, detail));
      }
    }
    const outputs = [
      ...reads.values(),
      renderWorkshopRecallSearch(await recall.search({ query: 'lighthouse scene' }, signal), { now })
    ];
    emitted = outputs.flatMap((output) => [
      ...output.matchAll(/Continue with [^\n]*?(?=\.$|\.\n|, then)/gm),
      ...output.matchAll(/read it in full with [^\]]*/g),
      ...output.matchAll(/Read around a hit with transcript\.read, for example [^\n]*?(?=\.$)/gm)
    ].map(([form]) => form));
  });

  it('teaches seven forms', () => {
    expect(taught).toHaveLength(7);
  });

  it('teaches only forms the renderers emit', () => {
    for (const form of taught) {
      expect(emitted.some((line) => pattern(form).test(line))).toBe(true);
    }
  });

  it('teaches every form the renderers emit', () => {
    expect(emitted.length).toBeGreaterThanOrEqual(taught.length);
    for (const line of emitted) {
      expect(taught.some((form) => pattern(form).test(line))).toBe(true);
    }
  });

  it('decodes each taught form, followed as the prompt says, to the read it promises', () => {
    const fragment = (form: string): string =>
      form.replace(/^(Continue with|read it in full with|Read around a hit with transcript\.read, for example) /, '');
    // A form without a session belongs beside the one session it came from.
    const followed = taught.map((form) => {
      const written = fragment(form);
      return codec.inspect(call(written.includes('<session') ? written : `<session>${A}</session>${written}`));
    });
    expect(followed).toEqual([
      { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 41, to: 72 }] }] } },
      {
        kind: 'request',
        request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 41, to: 72 }] }], detail: 'discussion' }
      },
      { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 12, to: 12 }] }], detail: 'full' } },
      {
        kind: 'request',
        request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 41, to: 72 }] }], detail: 'discussion' }
      },
      { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 41, to: 72 }] }], detail: 'full' } },
      { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 12, to: 12 }] }], detail: 'full' } },
      { kind: 'request', request: { capability: 'transcript.read', sessions: [{ sessionId: A, turns: [{ from: 10, to: 15 }] }] } }
    ]);
  });

  it.each(WORKSHOP_RECALL_READ_DETAILS)(
    'keeps %s detail explicit when a read of several sessions’ continuations are followed alone or together',
    (detail) => {
      const continuations = [...reads.get(`2:${detail}`)!.matchAll(/Continue with (<session turns="[^"]+">[^<]+<\/session> <detail>\w+<\/detail>)\./g)]
        .map(([, written]) => written);
      expect(continuations).toHaveLength(2);
      for (const written of continuations) {
        expect(codec.inspect(call(written))).toMatchObject({ kind: 'request', request: { sessions: [expect.anything()], detail } });
      }
      expect(codec.inspect(call(continuations.join(' '))))
        .toMatchObject({ kind: 'request', request: { sessions: [expect.anything(), expect.anything()], detail } });
    }
  );
});

describe('session-recall prompt bookmark forms, against the bookmark renderer (ADR 2026-11-05 D2)', () => {
  /** The bookmark forms the prompt quotes, without a closing period. */
  const taught = [...PROMPT.matchAll(/^- `((?:Continue with|read the rest with) <bookmark>[^`]*?)\.?`/gm)].map(([, form]) => form);
  const pattern = (form: string): RegExp => new RegExp(`^${
    form
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/<bookmark>[^<]+<\/bookmark>/, '<bookmark>(?:current@)?[A-Za-z0-9._:-]+/bookmark-\\d+-\\d+</bookmark>')
      .replace(/<from>\d+<\/from>/, '<from>\\d+</from>')
  }$`);

  let emitted: string[];
  let refs: string[];

  beforeAll(async () => {
    const saved = await saveRecallRoom('Long bookmark', (session) => {
      session.setSessionScope('open');
      session.beginPersonaMessage('long-1', 'Tell me everything about the lighthouse.');
      session.completeRun('long-1', `Alice rows out. ${'The keeper climbs the stair. '.repeat(400)}`, undefined, false, 'host-conversation');
      const reply = session.readRoomLedger().at(-1)!;
      session.setTurnBookmark(reply.id, true);
    });
    const recall = new WorkshopTranscriptRecallService(saved.store, saved.coordinator, saved.log);
    const now = Date.parse('2026-10-06T12:00:00.000Z');
    const list = await recall.bookmarks({ scope: 'saved' });
    const listed = renderWorkshopRecallBookmarks(list, { now }).content;
    const ref = list.available && list.outcome === 'bookmarks' ? list.groups[0].bookmarks[0].ref : undefined;
    const one = await recall.bookmarks({ bookmark: ref!, from: 0 });
    const window = one.available && one.outcome === 'bookmark' ? renderWorkshopRecallBookmarkMessage(one, { now }).content : '';
    emitted = [listed, window].flatMap((output) => [
      ...output.matchAll(/read the rest with <bookmark>[^<]*<\/bookmark> <from>\d+<\/from>/g),
      ...output.matchAll(/Continue with <bookmark>[^<]*<\/bookmark> <from>\d+<\/from>/g)
    ].map(([form]) => form));
    refs = emitted.map((form) => /<bookmark>([^<]+)<\/bookmark>/.exec(form)![1]);
  });

  it('teaches two forms, and the renderers emit both', () => {
    expect(taught).toHaveLength(2);
    expect(emitted).toHaveLength(2);
  });

  it('teaches exactly the forms the renderers emit, both ways', () => {
    for (const form of taught) {
      expect(emitted.some((line) => pattern(form).test(line))).toBe(true);
    }
    for (const line of emitted) {
      expect(taught.some((form) => pattern(form).test(line))).toBe(true);
    }
  });

  it('decodes each taught and each emitted form, as written, to the one-bookmark read it promises', () => {
    const fragment = (form: string): string => form.replace(/^(Continue with|read the rest with) /, '');
    const bookmarks = (body: string) => codec.inspect(`<prose-minion-tool-call name="transcript.bookmarks">${body}</prose-minion-tool-call>`);
    expect(taught.map((form) => bookmarks(fragment(form)))).toEqual([
      {
        kind: 'request',
        request: { capability: 'transcript.bookmarks', bookmark: { source: 'saved', sessionId: A, bookmarkId: 'bookmark-3-1759334400000' }, from: 4000 }
      },
      {
        kind: 'request',
        request: { capability: 'transcript.bookmarks', bookmark: { source: 'saved', sessionId: A, bookmarkId: 'bookmark-3-1759334400000' }, from: 8000 }
      }
    ]);
    for (const [index, line] of emitted.entries()) {
      expect(bookmarks(fragment(line))).toMatchObject({
        kind: 'request',
        request: { capability: 'transcript.bookmarks', bookmark: { source: 'saved' }, from: budgets.bookmarkMessageCharacters }
      });
      expect(refs[index]).toBe(refs[0]);
    }
    // Followed together, two hints are one call reading two bookmarks: refused, as the prompt says.
    expect(bookmarks(emitted.map(fragment).join(' '))).toEqual({
      kind: 'invalid', reason: 'duplicate-field', field: 'bookmark', operation: 'transcript.bookmarks'
    });
  });
});

describe('to-do continuations as delivered to the persona', () => {
  afterEach(() => jest.restoreAllMocks());

  async function walk(
    service: WorkshopTranscriptRecallService, initial: WorkshopRecallTodosRequest,
    afterFirst?: () => Promise<unknown>
  ) {
    let request = initial;
    const calls = new Set<string>();
    const pages = [];
    for (;;) {
      const result = await service.todos(request);
      if (!result.available || result.outcome !== 'todos') { throw new Error('Expected a to-do page'); }
      const rendered = renderWorkshopRecallTodos(result, { now: 0 });
      const next = rendered.content.match(/<prose-minion-tool-call name="transcript.todos">.*<\/prose-minion-tool-call>$/)?.[0];
      expect(Boolean(next)).toBe(Boolean(result.page.next));
      pages.push({ ...rendered, page: result.page });
      if (!next) { return pages; }
      expect(calls.has(next)).toBe(false);
      expect(calls.size).toBeLessThan(100);
      calls.add(next);
      const decoded = codec.inspect(next);
      if (decoded.kind !== 'request' || decoded.request.capability !== 'transcript.todos') { throw new Error('Invalid continuation'); }
      expect(decoded.request).toMatchObject(initial);
      expect(codec.inspect(next.replace('<cursor>', '<cursor>0'))).toMatchObject({ kind: 'invalid', reason: 'invalid-continuation' });
      if (!request.cursor) { await afterFirst?.(); }
      request = decoded.request;
    }
  }

  it('shows every item across the item limit, preserving XML-sensitive filters and the recent boundary', async () => {
    const busy = await saveBusyRoom(await saveTodoCorpus(), 23);
    await busy.store.renameNamed(busy.savedSessionId, 'Busy & bright');
    const service = new WorkshopTranscriptRecallService(busy.store, busy.coordinator, busy.log);
    const filters = { recent: 1, source: 'jill', status: 'all', personaId: 'jill', match: 'Busy & bright' } as const;
    const pages = await walk(service, filters);
    expect(PROMPT).toContain('follow the next call exactly as written');
    expect(pages.map(page => page.shown.length)).toEqual([60, 9]);
    const expected = (await busy.store.readNamed(busy.savedSessionId))!.workshop.todos.map(todo => todo.id);
    expect(pages.flatMap(page => page.shown.map(pair => pair.todoId))).toEqual(expected);
    const first = pages[0].content.slice(pages[0].content.lastIndexOf('<prose-minion-tool-call'));
    expect(codec.inspect(first.replace('<recent>1', '<recent>2'))).toMatchObject({ kind: 'invalid', reason: 'invalid-continuation' });
  });

  it('restarts a named partial session after a save and resumes the remaining matches', async () => {
    const busy = await saveBusyRoom(await saveTodoCorpus(), 23);
    const service = new WorkshopTranscriptRecallService(busy.store, busy.coordinator, busy.log);
    const pages = await walk(service, { sessionId: busy.savedSessionId }, () => busy.store.renameNamed(busy.savedSessionId, 'Re-saved'));
    expect(pages.map(page => page.shown.length)).toEqual([60, 60, 9]);
    expect(pages[0].shown).toEqual(pages[1].shown);
    expect(pages[1].content).toContain('Its to-dos restart from the first match.');
    expect(pages[2].page.restarted).toBe(false);
  });

  it('leaves a whole session for the next page, and discloses sessions saved ahead of the boundary', async () => {
    const corpus = await saveTodoCorpus();
    const service = new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, todoItems: 4 });
    const stable = await walk(service, {});
    expect(stable.map(page => page.shown.length)).toEqual([2, 3]);
    const pages = await walk(service, {}, () => corpus.store.renameNamed(corpus.sessionIds[0], 'Moved since page one'));
    expect(pages.map(page => page.shown.length)).toEqual([2, 0]);
    expect(pages[1].content).toContain('1 session was saved after this list began.');
  });

  it('keeps the original recent range when an older session moves into it', async () => {
    const corpus = await saveTodoCorpus();
    const service = new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, todoItems: 1 });
    const pages = await walk(service, { recent: 2 }, () => corpus.store.renameNamed(corpus.sessionIds[0], 'Newly saved'));
    expect(pages.flatMap(page => page.shown.map(pair => pair.sessionId))).toEqual(corpus.sessionIds.slice(1).reverse());
    expect(pages[1].page.savedSince).toBe(1);
  });

  it.each<WorkshopRecallTodosRequest>([{ match: 'Endings Cliché' }, { personaId: 'margot' }])(
    'omits the restart notice when a re-saved room falls outside %j', async filters => {
      const corpus = await saveTodoCorpus();
      const [unrelated, withMargot] = corpus.sessionIds;
      // Two rooms include Margot so her filtered walk also needs a continuation.
      const source = (await corpus.store.readNamed(withMargot))!;
      await corpus.store.duplicateNamed(withMargot, { ...source, sessionId: 'follow-up', title: 'Follow-up' });
      const service = new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);
      jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, todoItems: 1 });
      const pages = await walk(service, filters, () => corpus.store.renameNamed(unrelated, 'Other room'));
      expect(pages.map(page => page.shown.length)).toEqual([1, 1]);
      expect(pages[1].page.savedSince).toBe(0);
      expect(pages[1].content).not.toContain('saved after this list began');
    }
  );

  it('keeps any-term matches when a save introduces an all-terms match', async () => {
    const corpus = await saveTodoCorpus();
    const service = new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, todoItems: 1 });
    const pages = await walk(service, { match: 'Endings Cliché' }, () => corpus.store.renameNamed(corpus.sessionIds[0], 'Endings Cliché'));
    expect(pages.flatMap(page => page.shown.map(pair => pair.sessionId))).toEqual(corpus.sessionIds.slice(1).reverse());
    expect(pages[1].page.savedSince).toBe(1);
  });

  it('continues from the first matching item that did not fit the rendered text', async () => {
    const busy = await saveBusyRoom(await saveTodoCorpus(), 10);
    const service = new WorkshopTranscriptRecallService(busy.store, busy.coordinator, busy.log);
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', {
      ...budgets, todoCharacters: WORKSHOP_RECALL_MINIMUM_TODO_CHARACTERS
    });
    const pages = await walk(service, {});
    expect(pages[0].page.stop).toBe('space');
    const shown = pages.flatMap(page => page.shown.map(pair => JSON.stringify(pair)));
    expect(new Set(shown).size).toBe(35);
    expect(shown).toHaveLength(35);
  });
});

describe('search and catalog continuations as delivered to the persona (amendment 2026-12-09)', () => {
  afterEach(() => jest.restoreAllMocks());

  /** Follow every next call the rendered text ends with, through the real codec, to the end. */
  async function walk(render: (request: WorkshopTranscriptRecallRequest) => Promise<string>, first: WorkshopTranscriptRecallRequest) {
    const pages: string[] = [];
    const calls = new Set<string>();
    let request = first;
    for (;;) {
      const content = await render(request);
      pages.push(content);
      const next = content.match(new RegExp(`<prose-minion-tool-call name="${first.capability}">.*</prose-minion-tool-call>$`))?.[0];
      if (!next) { return pages; }
      expect(calls.has(next)).toBe(false);
      expect(calls.size).toBeLessThan(20);
      calls.add(next);
      const decoded = codec.inspect(next);
      if (decoded.kind !== 'request') { throw new Error(`Invalid continuation: ${next}`); }
      expect(decoded.request).toMatchObject(first);
      expect(codec.inspect(next.replace('<cursor>', '<cursor>0'))).toMatchObject({ kind: 'invalid', reason: 'invalid-continuation' });
      request = decoded.request as WorkshopTranscriptRecallRequest;
    }
  }

  it('teaches following the printed call, cursor included', () => {
    expect(prose).toContain('follow it exactly as written, including its `<cursor>`, to continue.');
    expect(prose).toContain('A saved-only search continues through older sessions with a `<cursor>` instead, never a `<page>`');
  });

  it('walks a saved search session by session, escaping its filters, with each session searched once', async () => {
    const corpus = await saveTodoCorpus();
    const service = new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, sessionWindow: 1 });
    const pages = await walk(async (request) => renderWorkshopRecallSearch(
      await service.search(request as Extract<WorkshopTranscriptRecallRequest, { capability: 'transcript.search' }>), { now: 0 }
    ), { capability: 'transcript.search', query: 'ending & <quiet>' });
    expect(pages).toHaveLength(corpus.sessionIds.length);
    pages.forEach((page, index) => expect(page).toContain(`Searched sessions ${index + 1}–${index + 1} of ${corpus.sessionIds.length} saved`));
  });

  it('walks the catalog session by session, numbering each by its place', async () => {
    const corpus = await saveTodoCorpus();
    const service = new WorkshopTranscriptRecallService(corpus.store, corpus.coordinator, corpus.log);
    jest.replaceProperty(PROMPT_BUDGETS, 'workshopTranscriptRecall', { ...budgets, sessionWindow: 1 });
    const pages = await walk(async (request) => renderWorkshopRecallCatalog(
      await service.catalog(request as Extract<WorkshopTranscriptRecallRequest, { capability: 'transcript.catalog' }>), { now: 0 }
    ), { capability: 'transcript.catalog', personaId: 'jill' });
    expect(pages.map(page => /^(\d+)\. /m.exec(page)?.[1])).toEqual(corpus.sessionIds.map((_, index) => String(index + 1)));
  });
});
