/**
 * A session's summary in words (ADR 2026-12-04; design "The session browser"
 * and "Summary"): the provenance lines, the topics' counter and over-limit
 * words, and the search marks. Pure, so the row, its editor and (slice 4)
 * the Save sheet say one thing.
 */

import type { WorkshopSessionTopics } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

export const WORKSHOP_TOPICS_CHARACTERS = PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters;

const turns = (count: number): string => `${count.toLocaleString('en-US')} turn${count === 1 ? '' : 's'}`;

/** The row's provenance line (design table "The session browser"). */
export function workshopRowTopicsProvenance(topics: WorkshopSessionTopics | undefined): string {
  if (!topics) {
    return 'No topics yet';
  }
  switch (topics.by) {
    case 'helper': return `Topics drafted by the helper at ${turns(topics.turnCount)}`;
    case 'writer': return 'Topics written by you';
    case 'compaction': return 'Topics written when this session was compacted';
  }
}

/**
 * The editor's and the sheet's provenance line (design table "Summary"). A
 * machine's topics say their age once the room has moved on.
 */
export function workshopTopicsProvenance(topics: WorkshopSessionTopics, roomTurns: number): string {
  const since = Math.max(0, roomTurns - topics.turnCount);
  switch (topics.by) {
    case 'writer': return 'Written by you.';
    case 'helper': return since > 0
      ? `Drafted by the helper at ${turns(topics.turnCount)}. ${turns(since)} since.`
      : 'Drafted by the helper.';
    case 'compaction': return `Written when this session was compacted, at ${turns(topics.turnCount)}.`;
  }
}

/** `213 / 600`, and how far over when over. */
export function workshopTopicsCount(text: string): { readonly label: string; readonly over: number } {
  const length = text.trim().length;
  return { label: `${length} / ${WORKSHOP_TOPICS_CHARACTERS}`, over: Math.max(0, length - WORKSHOP_TOPICS_CHARACTERS) };
}

/** The topics box's error when over (design state 6). */
export function workshopTopicsOverWords(over: number): string {
  return `Topics discussed holds at most ${WORKSHOP_TOPICS_CHARACTERS} characters. This is ${over} over.`;
}

/** A disabled Save's reason when the topics are over (design state 6). */
export function workshopTopicsOverSaveReason(over: number): string {
  return `Topics discussed is ${over} characters over its ${WORKSHOP_TOPICS_CHARACTERS}. Shorten it to save.`;
}

export interface WorkshopMarkedSegment {
  readonly text: string;
  readonly marked: boolean;
}

/**
 * The topics split around each occurrence of the query, matched as the
 * store's search matches (case-insensitive substring), never a pattern built
 * from what the writer typed.
 */
export function workshopMarkedSegments(text: string, query: string): WorkshopMarkedSegment[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) {
    return [{ text, marked: false }];
  }
  const haystack = text.toLocaleLowerCase();
  if (haystack.length !== text.length) {
    // A case fold that changes a length would misplace the marks: show the text unmarked.
    return [{ text, marked: false }];
  }
  const segments: WorkshopMarkedSegment[] = [];
  let from = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, from)) {
    if (at > from) {
      segments.push({ text: text.slice(from, at), marked: false });
    }
    segments.push({ text: text.slice(at, at + needle.length), marked: true });
    from = at + needle.length;
  }
  if (from < text.length) {
    segments.push({ text: text.slice(from), marked: false });
  }
  return segments;
}
