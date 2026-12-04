/**
 * A session's `description` (ADR 2026-12-04 D1, D2): its codec and the two
 * rules that decide what a write leaves.
 *
 * - **Exact and bounded.** One key, `topics`, holding text (trimmed, 1 to
 *   `topicsCharacters`), its author, the turn count and the time it was
 *   written. Anything else refuses the whole file, as every envelope key
 *   does: a session file is the writer's, and a silent drop would lose words.
 * - **The host decides provenance.** A save or a row's edit sends text only:
 *   the description held stays when its text is sent back unchanged, any
 *   other text is the writer's, and empty clears it.
 * - **A machine writes only an empty or machine-written field.** The helper
 *   and, later, compaction pass `workshopDescriptionAfterMachineDraft`; the
 *   writer's words are never written over.
 */

import {
  isWorkshopSessionTopicsAuthor,
  type WorkshopSessionDescription,
  type WorkshopSessionTopics
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  exactKeys,
  isNonNegativeInteger,
  isRecord,
  isTimestamp,
  normalizeTimestamp
} from '@/application/services/workshop/persistedValidation';

const LABEL = 'Workshop session description';

/** The topics' text as a write would keep it, or undefined when it can't be kept (empty or over the bound). */
export function workshopSessionTopicsText(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed.length > PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters) {
    return undefined;
  }
  return trimmed;
}

/** A write's topics within the bound, or a refusal in the sheet's words; empty is allowed (it clears). */
export function requireWorkshopSessionTopics(text: string): void {
  const limit = PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters;
  const over = text.trim().length - limit;
  if (over > 0) {
    throw new Error(`Topics discussed holds at most ${limit} characters. This is ${over} over.`);
  }
}

export function parseWorkshopSessionDescription(value: unknown): WorkshopSessionDescription {
  if (!isRecord(value)) {
    throw new Error(`${LABEL} must be an object.`);
  }
  exactKeys(value, LABEL, ['topics'], []);
  const topics = value.topics;
  if (!isRecord(topics)) {
    throw new Error(`${LABEL} has invalid topics.`);
  }
  exactKeys(topics, `${LABEL} topics`, ['text', 'by', 'turnCount', 'writtenAt'], []);
  if (typeof topics.text !== 'string' || workshopSessionTopicsText(topics.text) !== topics.text) {
    throw new Error(`${LABEL} has invalid topics text.`);
  }
  if (!isWorkshopSessionTopicsAuthor(topics.by)) {
    throw new Error(`${LABEL} has an invalid author.`);
  }
  if (!isNonNegativeInteger(topics.turnCount)) {
    throw new Error(`${LABEL} has an invalid turn count.`);
  }
  if (!isTimestamp(topics.writtenAt)) {
    throw new Error(`${LABEL} has an invalid writtenAt timestamp.`);
  }
  return {
    topics: {
      text: topics.text,
      by: topics.by,
      turnCount: topics.turnCount as number,
      writtenAt: normalizeTimestamp(topics.writtenAt)
    }
  };
}

export interface WorkshopDescriptionWriteContext {
  /** The room's turns now. */
  readonly turnCount: number;
  /** ISO timestamp. */
  readonly now: string;
}

/**
 * What a save or a row's edit leaves (D2). The text equal to what is held
 * keeps it, provenance and all; other text is the writer's; empty clears.
 * A machine draft the sheet offered, saved unchanged, keeps the machine's
 * provenance. Text over the bound is refused by the caller before this is reached.
 */
export function workshopDescriptionAfterWriterText(
  current: WorkshopSessionDescription | undefined,
  text: string,
  context: WorkshopDescriptionWriteContext,
  /** A machine's draft the sheet offered beside the writer's words: saved unchanged, it keeps its provenance. */
  offered?: WorkshopSessionTopics
): WorkshopSessionDescription | undefined {
  const kept = workshopSessionTopicsText(text);
  if (kept === undefined) {
    return undefined;
  }
  if (current?.topics.text === kept) {
    return current;
  }
  if (offered && offered.by !== 'writer' && offered.text === kept) {
    return { topics: offered };
  }
  return { topics: { text: kept, by: 'writer', turnCount: context.turnCount, writtenAt: context.now } };
}

/** A machine's draft lands only on an empty or machine-written field (D2); the writer's words stay. */
export function workshopDescriptionAfterMachineDraft(
  current: WorkshopSessionDescription | undefined,
  draft: WorkshopSessionTopics & { by: Exclude<WorkshopSessionTopics['by'], 'writer'> }
): WorkshopSessionDescription | undefined {
  if (current?.topics.by === 'writer') {
    return current;
  }
  const text = workshopSessionTopicsText(draft.text);
  return text === undefined ? current : { topics: { ...draft, text } };
}
