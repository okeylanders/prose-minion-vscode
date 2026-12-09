/**
 * The Reactions tab in words (ADR 2026-12-04 D10; #69's approved design):
 * the two filters work together on one reaction; reaction chips are
 * pick-several and only occurring reactions get one, in the registry's order;
 * counts are messages; search covers the text, the speaker and the session;
 * Date groups by the newest reaction, Session by arrival; the empty lines and
 * part words are the design's. *Alice*-style text.
 */

import type { WorkshopReactedMessage, WorkshopReactedMessageReaction } from '@messages';
import type { WorkshopReactionId } from '@shared/constants/workshopReactions';
import {
  filterReactions,
  groupReactionsByDate,
  groupReactionsBySession,
  liveReactionEmptyText,
  liveReactionItems,
  reactionCounts,
  reactionMessageLabel,
  reactionOpening,
  reactionPartWords,
  reactionPillName,
  reactionShownAnnouncement,
  savedReactionEmptyText,
  savedReactionItems
} from '@hooks/domain/workshop/reactionBrowser/workshopReactionBrowserView';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-04T12:00:00Z');

const byWriter = (reaction: WorkshopReactionId, at = NOW.getTime()): WorkshopReactedMessageReaction =>
  ({ reaction, author: { kind: 'writer' }, label: 'You', createdAt: at });
const byJill = (reaction: WorkshopReactionId, at = NOW.getTime()): WorkshopReactedMessageReaction =>
  ({ reaction, author: { kind: 'host' }, label: 'Jill', createdAt: at });

function message(turnId: string, text: string, reactions: WorkshopReactedMessageReaction[], extra: Partial<WorkshopReactedMessage> = {}): WorkshopReactedMessage {
  return {
    turnId,
    speaker: 'Wren',
    text,
    message: { kind: 'reply', speaker: 'Wren', content: text, timestamp: 1 },
    reactions,
    newestAt: Math.max(...reactions.map((reaction) => reaction.createdAt)),
    ...extra
  };
}

const live = liveReactionItems([
  message('t-1', 'The Dormouse doesn’t need a speech.', [byWriter('heart'), byJill('fire')]),
  message('t-2', 'Let the teapot carry the scene.', [byJill('heart', NOW.getTime() - 3 * DAY)])
]);
const saved = savedReactionItems([
  { sessionId: 'tea-1', title: 'Mad Tea Party', savedAt: 'x', messages: [message('t-9', 'The Hatter talks too much.', [byWriter('fire', NOW.getTime() - 20 * DAY)])] }
], new Set(['tea-1']));
const all = [...live, ...saved];

describe('the Reactions tab’s filters', () => {
  it('applies both filters to one reaction', () => {
    expect(filterReactions(all, new Set(['heart']), 'writer', '').map((item) => item.row.turnId)).toEqual(['t-1']);
    expect(filterReactions(all, new Set(['heart']), 'persona', '').map((item) => item.row.turnId)).toEqual(['t-2']);
    expect(filterReactions(all, new Set(['fire']), 'persona', '').map((item) => item.row.turnId)).toEqual(['t-1']);
    expect(filterReactions(all, new Set(['heart', 'fire']), 'anyone', '').map((item) => item.row.turnId)).toEqual(['t-1', 't-2', 't-9']);
    expect(filterReactions(all, new Set(), 'writer', '').map((item) => item.row.turnId)).toEqual(['t-1', 't-9']);
  });

  it('searches the text, who said it and the session’s title, folding case and accents', () => {
    expect(filterReactions(all, new Set(), 'anyone', 'teapot').map((item) => item.row.turnId)).toEqual(['t-2']);
    expect(filterReactions(all, new Set(), 'anyone', 'MAD tea').map((item) => item.row.turnId)).toEqual(['t-9']);
    expect(filterReactions(all, new Set(), 'anyone', 'wrén').length).toBe(3);
  });

  it('counts messages, chips only for occurring reactions in the registry’s order, plus any picked', () => {
    const counts = reactionCounts(all, new Set(), 'anyone', '');
    expect(counts.all).toBe(3);
    expect(counts.reactions).toEqual([{ id: 'heart', count: 2 }, { id: 'fire', count: 2 }]);
    expect(counts.by).toEqual({ anyone: 3, writer: 2, persona: 2 });
    const underYou = reactionCounts(all, new Set(['heart']), 'writer', '');
    expect(underYou.all).toBe(2);
    expect(underYou.reactions).toEqual([{ id: 'heart', count: 1 }, { id: 'fire', count: 1 }]);
    expect(underYou.by).toEqual({ anyone: 2, writer: 1, persona: 1 });
    expect(reactionCounts([], new Set(), 'anyone', '')).toEqual({ all: 0, reactions: [], by: { anyone: 0, writer: 0, persona: 0 } });
  });
});

describe('the Reactions tab’s groups and words', () => {
  it('groups by the newest reaction’s date, newest first, or by session in arrival order', () => {
    expect(groupReactionsByDate(all, NOW).map((group) => [group.label, group.items.map((item) => item.row.turnId)])).toEqual([
      ['Today', ['t-1']],
      ['This week', ['t-2']],
      ['Earlier', ['t-9']]
    ]);
    expect(groupReactionsBySession(all).map((group) => group.label)).toEqual(['This conversation', 'Mad Tea Party']);
  });

  it('marks an ambiguous session’s rows and keys each row by its part', () => {
    expect(saved[0]).toMatchObject({ key: 'tea-1/t-9#whole', ambiguous: true });
    const [part] = liveReactionItems([message('t-3', 'x', [byWriter('eyes')], { part: 1, partCount: 3 })]);
    expect(part.key).toBe('live/t-3#1');
    expect(reactionPartWords(part.row)).toBe('Part 2 of 3');
    expect(reactionPartWords(message('t-4', 'x', [byWriter('eyes')], { partCount: 2, wholeReply: true }))).toBe('Whole reply');
    expect(reactionPartWords(live[0].row)).toBeUndefined();
  });

  it('says the design’s words', () => {
    expect(reactionPillName(byWriter('fire'))).toBe('You reacted: fire');
    expect(reactionMessageLabel(live[0].row)).toBe('Wren’s reply');
    expect(reactionMessageLabel(message('t-5', 'x', [byJill('eyes')], { speaker: 'You', message: { kind: 'writer', speaker: 'You', content: 'x', timestamp: 1 } }))).toBe('Your message');
    expect(reactionOpening('  First line\n\n  second line ')).toBe('First line second line');
    expect(reactionOpening('a'.repeat(300))).toHaveLength(240);
    expect(reactionShownAnnouncement(1)).toBe('1 message.');
    expect(reactionShownAnnouncement(12)).toBe('12 messages.');
    expect(liveReactionEmptyText(false, '')).toBe('No reactions in this conversation yet.');
    expect(liveReactionEmptyText(true, '')).toBe('No messages here have that reaction.');
    expect(liveReactionEmptyText(false, 'x')).toBe('No reacted messages in this conversation match this search.');
    expect(savedReactionEmptyText(false, '', { started: true, remaining: 0 })).toBe('No reactions in your saved sessions. React to a reply in the thread, and it shows here.');
    expect(savedReactionEmptyText(false, '', { started: true, remaining: 4 })).toBe('No reactions in the saved sessions read so far.');
    expect(savedReactionEmptyText(false, 'x', { started: true, remaining: 4 })).toBe('No reacted messages read so far match this search.');
  });
});
