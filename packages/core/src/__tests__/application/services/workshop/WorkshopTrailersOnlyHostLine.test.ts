/**
 * The host's line for a trailers-only reply names only what landed (#71 H7),
 * through the real run completion and session aggregate (the scripted room).
 *
 * - A reply whose only trailer was dropped at settlement reads "Replied
 *   without a message.", never the frame's intent: a dropped Passage Search
 *   must not say a search was asked for when no card comes.
 * - Kept and dropped together, the line names the kept kinds alone.
 * - A kept reaction beside a dropped trailer is a reaction-only reply.
 * - Retained history keeps the reply's intent (pinned on purpose): the
 *   persona hears of the drop through `<workshop-trailer-outcomes>`.
 */

import { stripWorkshopReplyTrailersForRetention, WORKSHOP_NO_MESSAGE_REPLY_LINE } from '@/utils/workshopReplyControls';
import { memoryFrame } from '@/__tests__/application/services/workshop/memory/memoryProposalFixtures';
import { fileEditFrame } from '@/__tests__/application/services/workshop/fileEdits/fileEditFixtures';
import { replyWith, roomWithTodos, todoFrame } from '@/__tests__/application/services/workshop/todos/todoStatusFixtures';
import { ScriptedWorkshopRoom } from './session/ScriptedWorkshopRoom';

const PASSAGE_SEARCH = '<prose-minion-passage-search>\n<question>Where does the light come from?</question>\n<excerpt/>\n</prose-minion-passage-search>';
const CATEGORY_SEARCH = '<prose-minion-category-search><category>Light</category><path group="chapters">chapters/glasshouse.md</path></prose-minion-category-search>';
const LOCATIONS = '<prose-minion-locations-proposal>\n  <group name="characters">\n    <pattern>people/**</pattern>\n  </group>\n</prose-minion-locations-proposal>';
const MEMORY_OPEN = { open: true, mode: 'ask', listed: new Map() } as const;

const room = () => new ScriptedWorkshopRoom().start('Alice was beginning to get very tired of sitting by her sister on the bank.');

// Each frame is well formed, and the scripted room supplies no context that would let it land.
const DROPPED: ReadonlyArray<readonly [string, string, (scripted: ScriptedWorkshopRoom) => void]> = [
  ['memory (memory closed)', memoryFrame(), () => undefined],
  ['memory (malformed)', '<prose-minion-memory-proposal><title>No kind</title></prose-minion-memory-proposal>', (s) => { s.memoryContext = MEMORY_OPEN; }],
  ['file edit (not staged)', fileEditFrame(), () => undefined],
  ['to-do (unknown id)', todoFrame({ todo: 'todo-404' }), () => undefined],
  ['context paths (not checked)', LOCATIONS, () => undefined],
  ['passage search (not listed)', PASSAGE_SEARCH, () => undefined],
  ['category search (not listed)', CATEGORY_SEARCH, () => undefined]
];

describe('the host line names only what landed (#71 H7)', () => {
  it.each(DROPPED)('a reply of only a dropped %s frame reads "Replied without a message."', (_kind, frame, setUp) => {
    const scripted = room();
    setUp(scripted);
    const reply = scripted.hostMessage('Where is the light?', { reply: frame });
    expect(reply.content).toBe(WORKSHOP_NO_MESSAGE_REPLY_LINE);
    expect(reply.model).toBeUndefined();
    // The drop is still counted for the persona's next message.
    expect(reply.trailerOutcomes).toBeDefined();
  });

  it('a kept memory proposal beside a dropped Passage Search names the memory alone', () => {
    const scripted = room();
    scripted.memoryContext = MEMORY_OPEN;
    const reply = scripted.hostMessage('Note the watch, and find the light.', { reply: `${memoryFrame()}\n${PASSAGE_SEARCH}` });
    expect(reply.content).toBe('Proposed a project memory.');
    expect(reply.memoryProposals).toHaveLength(1);
    expect(reply.trailerOutcomes?.passageSearch).toEqual(expect.objectContaining({ cards: 0 }));
  });

  it('a kept to-do change beside a dropped context-paths frame names the to-do alone', () => {
    const { session, todos } = roomWithTodos(1);
    const reply = replyWith(session, `${todoFrame({ todo: todos[0].id })}\n${LOCATIONS}`);
    expect(reply.content).toBe('Updated to-dos.');
    expect(reply.todoStatusChanges).toHaveLength(1);
  });

  it('a kept reaction beside a dropped Passage Search is a reaction-only reply', () => {
    const scripted = room();
    scripted.reactionsOpen = true;
    const reply = scripted.hostMessage('Thanks, Jill!', { reply: `<prose-minion-reaction>heart</prose-minion-reaction>\n${PASSAGE_SEARCH}` });
    expect(reply.content).toBe("Reacted with heart to the writer's message.");
    expect(reply.reactionOnly).toBe('heart');
  });

  it('a dropped reaction beside a dropped Passage Search reads "Replied without a message."', () => {
    const scripted = room();
    scripted.reactionsOpen = false;
    const reply = scripted.hostMessage('Thanks, Jill!', { reply: `<prose-minion-reaction>heart</prose-minion-reaction>\n${PASSAGE_SEARCH}` });
    expect(reply.content).toBe(WORKSHOP_NO_MESSAGE_REPLY_LINE);
    expect(reply.reactionOnly).toBeUndefined();
    // Nothing landed, so the reply takes no reaction either (PR #247 M1's rule, now reached through H7).
    expect(reply.noMessage).toBe(true);
  });

  it('retention keeps the reply\'s intent, whatever landed (pinned: do not "fix" it)', () => {
    expect(stripWorkshopReplyTrailersForRetention(PASSAGE_SEARCH)).toBe('Asked for a passage search.');
    expect(stripWorkshopReplyTrailersForRetention(CATEGORY_SEARCH)).toBe('Asked for a category search.');
    expect(stripWorkshopReplyTrailersForRetention(LOCATIONS)).toBe('Proposed context paths.');
    expect(stripWorkshopReplyTrailersForRetention(memoryFrame())).toBe('Proposed a project memory.');
    expect(stripWorkshopReplyTrailersForRetention(fileEditFrame())).toBe('Proposed an edit to a project file.');
    expect(stripWorkshopReplyTrailersForRetention(todoFrame({ todo: 'todo-404' }))).toBe('Updated to-dos.');
  });
});
