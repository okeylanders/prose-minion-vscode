/**
 * The Reactions tab in words (ADR 2026-12-04 D10; #69's approved design):
 * items, the two filters and their counts, search, groupings, empty lines
 * and row words. Pure; the host sends reacted messages, this decides how they
 * read.
 *
 * - **A row is one message, or one part of a split reply.**
 * - **Reaction chips are pick-several** (design Q1): a message shows when it
 *   has any picked reaction. **Only reactions that occur get a chip** (Q2),
 *   in the registry's order. The glyph comes from the registry, nowhere else.
 * - **By** is Anyone, You or A persona. **The filters work on one reaction
 *   together:** "heart" and "You" shows messages you hearted.
 * - **Counts are messages,** over what has been read so far.
 * - **Search** covers the message's text, who said it and the session's title.
 */

import type { WorkshopReactedMessage, WorkshopReactedMessageReaction, WorkshopReactionBrowserSession } from '@messages';
import { WORKSHOP_REACTIONS, workshopReaction, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import { groupSavedItems, groupSavedItemsByDate, type SavedItemGroup } from '@utils/savedItemGroups';
import { foldSearchText } from '@shared/utils/foldedTextSearch';

export type WorkshopReactionBrowserSource =
  | { kind: 'live' }
  | { kind: 'saved'; sessionId: string; sessionTitle: string; savedAt: string; lock?: 'busy' | 'recovery-required'; openInTab?: true };

export interface WorkshopReactionBrowserItem {
  /** `live/{turnId}#{part}` or `{sessionId}/{turnId}#{part}`. */
  key: string;
  source: WorkshopReactionBrowserSource;
  row: WorkshopReactedMessage;
  ambiguous?: true;
}

export type WorkshopReactionBy = 'anyone' | 'writer' | 'persona';

export const WORKSHOP_REACTION_BYS: ReadonlyArray<{ key: WorkshopReactionBy; label: string }> = [
  { key: 'anyone', label: 'Anyone' },
  { key: 'writer', label: 'You' },
  { key: 'persona', label: 'A persona' }
];

export const LIVE_REACTION_SESSION_LABEL = 'This conversation';
const OPENING_CHARACTERS = 240;

const partKey = (row: WorkshopReactedMessage) => `${row.turnId}#${row.part ?? 'whole'}`;

export function liveReactionItems(rows: readonly WorkshopReactedMessage[]): WorkshopReactionBrowserItem[] {
  return rows.map((row) => ({ key: `live/${partKey(row)}`, source: { kind: 'live' }, row }));
}

export function savedReactionItems(
  sessions: readonly WorkshopReactionBrowserSession[],
  ambiguousSessionIds: ReadonlySet<string> = new Set()
): WorkshopReactionBrowserItem[] {
  return sessions.flatMap((session) => session.messages.map((row): WorkshopReactionBrowserItem => ({
    key: `${session.sessionId}/${partKey(row)}`,
    source: {
      kind: 'saved',
      sessionId: session.sessionId,
      sessionTitle: session.title,
      savedAt: session.savedAt,
      ...(session.lock ? { lock: session.lock } : {}),
      ...(session.openInTab ? { openInTab: true as const } : {})
    },
    row,
    ...(ambiguousSessionIds.has(session.sessionId) ? { ambiguous: true as const } : {})
  })));
}

export function reactionSessionLabel(item: WorkshopReactionBrowserItem): string {
  return item.source.kind === 'live' ? LIVE_REACTION_SESSION_LABEL : item.source.sessionTitle;
}

function byMatches(reaction: WorkshopReactedMessageReaction, by: WorkshopReactionBy): boolean {
  return by === 'anyone' || (by === 'writer') === (reaction.author.kind === 'writer');
}

/** The message has one reaction that is both picked (or none are) and by whom the filter asks. */
export function matchesReactionFilters(
  item: WorkshopReactionBrowserItem,
  picked: ReadonlySet<WorkshopReactionId>,
  by: WorkshopReactionBy
): boolean {
  return item.row.reactions.some((reaction) => (picked.size === 0 || picked.has(reaction.reaction)) && byMatches(reaction, by));
}

export function matchesReactionQuery(item: WorkshopReactionBrowserItem, query: string): boolean {
  const words = foldSearchText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return true;
  }
  const haystack = foldSearchText([item.row.message.content, item.row.speaker, reactionSessionLabel(item)].join('\n'));
  return words.every((word) => haystack.includes(word));
}

export function filterReactions(
  items: readonly WorkshopReactionBrowserItem[],
  picked: ReadonlySet<WorkshopReactionId>,
  by: WorkshopReactionBy,
  query: string
): WorkshopReactionBrowserItem[] {
  return items.filter((item) => matchesReactionFilters(item, picked, by) && matchesReactionQuery(item, query));
}

export interface WorkshopReactionCounts {
  /** Messages the By filter and the search show, whatever reaction. */
  all: number;
  /** Each reaction that occurs, in the registry's order, with its messages. */
  reactions: Array<{ id: WorkshopReactionId; count: number }>;
  by: Record<WorkshopReactionBy, number>;
}

/** The chips' counts: a reaction chip's under By and search; a By chip's under the picked reactions and search. */
export function reactionCounts(
  items: readonly WorkshopReactionBrowserItem[],
  picked: ReadonlySet<WorkshopReactionId>,
  by: WorkshopReactionBy,
  query: string
): WorkshopReactionCounts {
  const searched = items.filter((item) => matchesReactionQuery(item, query));
  const perReaction = new Map<WorkshopReactionId, number>();
  let all = 0;
  for (const item of searched) {
    if (matchesReactionFilters(item, new Set(), by)) {
      all += 1;
    }
    const ids = new Set(item.row.reactions.filter((reaction) => byMatches(reaction, by)).map((reaction) => reaction.reaction));
    for (const id of ids) {
      perReaction.set(id, (perReaction.get(id) ?? 0) + 1);
    }
  }
  const occurring = new Set(searched.flatMap((item) => item.row.reactions.map((reaction) => reaction.reaction)));
  return {
    all,
    reactions: WORKSHOP_REACTIONS.filter((reaction) => occurring.has(reaction.id) || picked.has(reaction.id))
      .map((reaction) => ({ id: reaction.id, count: perReaction.get(reaction.id) ?? 0 })),
    by: {
      anyone: searched.filter((item) => matchesReactionFilters(item, picked, 'anyone')).length,
      writer: searched.filter((item) => matchesReactionFilters(item, picked, 'writer')).length,
      persona: searched.filter((item) => matchesReactionFilters(item, picked, 'persona')).length
    }
  };
}

/** By the newest reaction's date: Today, This week, Earlier, newest first. */
export function groupReactionsByDate(
  items: readonly WorkshopReactionBrowserItem[],
  now: Date = new Date()
): Array<SavedItemGroup<WorkshopReactionBrowserItem>> {
  const newestFirst = [...items].sort((left, right) => right.row.newestAt - left.row.newestAt);
  return groupSavedItemsByDate(newestFirst, (item) => item.row.newestAt, now);
}

/** By session, in arrival order (this conversation first), thread order within each. */
export function groupReactionsBySession(items: readonly WorkshopReactionBrowserItem[]): Array<SavedItemGroup<WorkshopReactionBrowserItem>> {
  const order = new Map<string, number>();
  return groupSavedItems(items, (item) => {
    const key = item.source.kind === 'live' ? 'live' : `saved:${item.source.sessionId}`;
    if (!order.has(key)) {
      order.set(key, order.size);
    }
    return { key, label: reactionSessionLabel(item), order: order.get(key)! };
  });
}

/** The message's opening, as the row's title shows it. */
/** What a row's title opens with: its part's own text, else the message's. */
export function reactedRowText(row: Pick<WorkshopReactedMessage, 'text' | 'message'>): string {
  return row.text ?? row.message.content;
}

export function reactionOpening(text: string): string {
  const flat = text.split('\n').map((line) => line.trim()).filter(Boolean).join(' ');
  return flat.length > OPENING_CHARACTERS ? `${flat.slice(0, OPENING_CHARACTERS - 1).trimEnd()}…` : flat;
}

/** "Part 2 of 3", "Whole reply", or nothing. */
export function reactionPartWords(row: WorkshopReactedMessage): string | undefined {
  if (row.wholeReply) {
    return 'Whole reply';
  }
  return row.part !== undefined && row.partCount !== undefined ? `Part ${row.part + 1} of ${row.partCount}` : undefined;
}

/** "Wren's reply", "Your message": what a preview's heading calls the row's message. */
export function reactionMessageLabel(row: WorkshopReactedMessage): string {
  return row.message.kind === 'writer' ? 'Your message' : `${row.speaker}’s reply`;
}

/** "You reacted: fire", "Jill reacted: heart": a pill's accessible name. */
export function reactionPillName(reaction: WorkshopReactedMessageReaction): string {
  return `${reaction.label} reacted: ${workshopReaction(reaction.reaction).label}`;
}

/** "12 messages.": what a filter or search announces, once. */
export function reactionShownAnnouncement(count: number): string {
  return `${count} ${count === 1 ? 'message' : 'messages'}.`;
}

export function liveReactionEmptyText(filtered: boolean, query: string): string {
  if (query.trim()) {
    return 'No reacted messages in this conversation match this search.';
  }
  return filtered ? 'No messages here have that reaction.' : 'No reactions in this conversation yet.';
}

export function savedReactionEmptyText(
  filtered: boolean,
  query: string,
  coverage: { started: boolean; remaining: number }
): string {
  if (!coverage.started) {
    return 'Reading saved sessions…';
  }
  if (query.trim()) {
    return 'No reacted messages read so far match this search.';
  }
  if (filtered) {
    return 'No messages here have that reaction.';
  }
  return coverage.remaining === 0
    ? 'No reactions in your saved sessions. React to a reply in the thread, and it shows here.'
    : 'No reactions in the saved sessions read so far.';
}
