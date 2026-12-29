/**
 * From a settlement verdict to the reason a reply's outcome record keeps
 * (ADR 2026-11-17 D13; PR #269 F-01). One pure function over the
 * verdict types: the extractor's rejections of each kind, a memory edit's
 * settlement reason, the file-edit drops staging and completion make, and
 * a to-do status change's settlement (ADR 2026-11-19 D7). Its `never` default means a new rejection, anchor fault or
 * settlement reason does not compile until it is mapped.
 *
 * The record's reasons are fewer than the code's: a persona is told what it
 * can act on (`malformed`, not which element was missing), and a reason that
 * names a host detail is folded into the one beside it.
 */

import type {
  WorkshopFileEditTrailerDropReason,
  WorkshopHighlightFrameReason,
  WorkshopGoToDropReason,
  WorkshopLocationsTrailerDropReason,
  WorkshopNextPromptDropReason,
  WorkshopMemoryTrailerDropReason,
  WorkshopPassageSearchTrailerDropReason,
  WorkshopTodoTrailerDropReason,
  WorkshopTrailerDropReason
} from '@shared/types/workshopTrailerOutcomes';
import type { WorkshopTodoStatusDropCode } from '@/application/services/workshop/todos/WorkshopReplyTodoStatus';
import type { WorkshopReplyHighlightsControl } from '@/utils/workshopReplyHighlights';
import type { WorkshopReplyNextPromptRejection } from '@/utils/workshopReplyNextPrompt';
import type { WorkshopReplyMemoryRejection } from '@/utils/workshopReplyControls';
import type { WorkshopReplyFileEditRejection } from '@/utils/workshopReplyFileEdits';
import type { WorkshopLocationsDropCode } from '@/application/services/workshop/locations/WorkshopReplyLocations';
import type { WorkshopPassageSearchDropCode } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import type { WorkshopMemoryProposalDrop } from '@/application/services/workshop/memory/WorkshopReplyMemory';
import type { WorkshopMemoryEditDropReason } from '@/application/services/workshop/memory/WorkshopReplyMemoryEdit';
import type { WorkshopFileEditProposalDrop } from '@/application/services/workshop/fileEdits/WorkshopReplyFileEditProposals';

/** Every reason code a memory-note frame can end with no card for. */
export type WorkshopMemoryTrailerDropCode = WorkshopReplyMemoryRejection | WorkshopMemoryEditDropReason;
/** Every reason code a file-edit frame can end with no card for. */
export type WorkshopFileEditTrailerDropCode = WorkshopFileEditProposalDrop['reason'];
/** Every reason code a to-do status frame can end with no row for (ADR 2026-11-19 D7). */
export type WorkshopTodoTrailerDropCode = WorkshopTodoStatusDropCode;
/** Every reason code a context-paths proposal frame can end with no card for (ADR 2026-11-19 D27). */
export type WorkshopLocationsTrailerDropCode = WorkshopLocationsDropCode;
/** Every reason code a passage-search request frame can end with no card for (ADR 2026-11-20 D17). */
export type WorkshopPassageSearchTrailerDropCode = WorkshopPassageSearchDropCode;
/** Every reason code a next-prompt frame can be dropped for (addendum 2026-12-09, N5). */
export type WorkshopNextPromptTrailerDropCode = WorkshopReplyNextPromptRejection;
type DropCode = WorkshopGoToDropReason | WorkshopNextPromptTrailerDropCode | WorkshopMemoryTrailerDropCode | WorkshopFileEditTrailerDropCode | WorkshopTodoTrailerDropCode
  | WorkshopLocationsTrailerDropCode | WorkshopPassageSearchTrailerDropCode;

const isMalformed = <Code extends string>(code: Code): code is Extract<Code, `malformed:${string}`> => code.startsWith('malformed:');

/** The recorded reason for one verdict's code. */
export function workshopTrailerDropReason(code: WorkshopMemoryTrailerDropCode): WorkshopMemoryTrailerDropReason;
export function workshopTrailerDropReason(code: WorkshopFileEditTrailerDropCode): WorkshopFileEditTrailerDropReason;
export function workshopTrailerDropReason(code: WorkshopTodoTrailerDropCode): WorkshopTodoTrailerDropReason;
export function workshopTrailerDropReason(code: WorkshopLocationsTrailerDropCode): WorkshopLocationsTrailerDropReason;
export function workshopTrailerDropReason(code: WorkshopPassageSearchTrailerDropCode): WorkshopPassageSearchTrailerDropReason;
export function workshopTrailerDropReason(code: WorkshopGoToDropReason): WorkshopGoToDropReason;
export function workshopTrailerDropReason(code: WorkshopNextPromptTrailerDropCode): WorkshopNextPromptDropReason;
export function workshopTrailerDropReason(code: DropCode): WorkshopTrailerDropReason {
  if (isMalformed(code)) {
    return 'malformed';
  }
  switch (code) {
    // Read, either kind.
    case 'malformed':
    case 'cut-off':
    case 'room-changed':
    case 'turn-not-found':
    case 'not-visible':
    case 'not-delivered':
    case 'misplaced':
    // A go-to link's saved session, read at settlement (ADR 2026-12-04 D12).
    case 'session-not-found':
    case 'session-unreadable':
    case 'sessions-unavailable':
    case 'ambiguous-session':
      return code;
    case 'duplicate':
      return 'duplicate';
    case 'over-cap':
      return 'over-cap';
    case 'memory-off':
    case 'file-edits-off':
    case 'off':
      return 'off';
    // A suggested next message, read (addendum 2026-12-09, N5).
    case 'empty':
    case 'wrong-run':
      return code;
    // Read, a file edit.
    case 'oversized':
      return 'oversized';
    // A memory edit, settled against the notes.
    case 'listing-unread':
      return 'notes-unreadable';
    case 'unknown-target':
      return 'target-not-found';
    case 'archived-target':
    case 'superseded-target':
      return 'target-not-in-effect';
    case 'busy-target':
      return 'target-busy';
    case 'find-missing':
      return 'find-not-found';
    case 'find-ambiguous':
      return 'find-ambiguous';
    case 'replaces-overlap':
    case 'conflicting-operations':
      return 'edits-conflict';
    case 'summary-emptied':
    case 'invalid-kind':
    case 'title-not-one-line':
    case 'summary-not-one-line':
    case 'title-too-long':
    case 'summary-too-long':
    case 'body-too-long':
      return 'result-invalid';
    case 'unchanged':
      return 'no-change';
    case 'pinned-budget':
      return 'pinned-budget';
    // A file edit, at staging and at completion.
    case 'provider-limit':
    case 'one-folder':
    case 'exists':
    case 'not-in-group':
    case 'unsafe-path':
    case 'wrong-type':
    case 'too-long':
    case 'folder-is-file':
    case 'link':
      return code;
    case 'duplicate-identity':
      return 'duplicate';
    case 'not-staged':
      return 'not-staged';
    // A to-do status change, settled against the session it named (ADR 2026-11-19 D7).
    case 'unknown-session':
      return 'session-not-found';
    case 'unreadable-session':
    case 'session-needs-recovery':
      return 'session-unreadable';
    case 'store-unavailable':
    case 'workspace-changed':
      return 'sessions-unavailable';
    case 'unknown-todo':
      return 'todo-not-found';
    case 'not-open':
      return 'todo-not-open';
    // A context-paths proposal, checked at settlement (ADR 2026-11-19 D27).
    case 'nothing-kept':
      return 'nothing-kept';
    case 'no-workspace':
    case 'check-failed':
    case 'not-checked':
      return 'workspace-unavailable';
    case 'unrepresentable':
      return 'too-large';
    // A passage-search request, checked at settlement (ADR 2026-11-20 D17).
    case 'extra':
      return 'extra';
    case 'unknown-group':
      return 'unknown-group';
    case 'unknown-file':
      return 'unknown-file';
    case 'ambiguous-file':
      return 'ambiguous-file';
    case 'no-excerpt':
      return 'no-excerpt';
    case 'unsafe-match':
      return 'unsafe-match';
    case 'match-found-nothing':
      return 'match-found-nothing';
    case 'catalog-unreadable':
    case 'listing-not-read':
      return 'catalog-unreadable';
    // A link to an open tab (ADR 2026-10-05, amendment 2026-12-29 T6).
    case 'tab-not-open':
      return 'tab-not-open';
    default:
      return assertNever(code);
  }
}

/** The recorded reason for a memory frame's drop, whichever step dropped it. */
export function workshopMemoryTrailerDropReason(drop: WorkshopMemoryProposalDrop): WorkshopMemoryTrailerDropReason {
  return workshopTrailerDropReason(drop.reason);
}

/** The recorded reason for a file-edit frame's drop, whichever step dropped it. */
export function workshopFileEditTrailerDropReason(drop: WorkshopFileEditProposalDrop): WorkshopFileEditTrailerDropReason {
  // The decoder groups size faults with syntax errors. A retry needs to
  // shorten the specific field, even when the rest of the frame was valid.
  switch (drop.reason) {
    case 'malformed:unsafe-path': return 'unsafe-path';
    case 'malformed:wrong-type': return 'wrong-type';
    case 'malformed:too-long': return 'too-long';
    case 'malformed:rewrite-too-long': return 'rewrite-too-long';
    case 'malformed:find-too-long': return 'find-too-long';
    case 'malformed:replace-with-too-long': return 'replace-with-too-long';
    case 'malformed:insert-too-long': return 'insert-too-long';
    default: return workshopTrailerDropReason(drop.reason);
  }
}

/** The one recorded frame reason for each highlight parse or settlement verdict. */
export function workshopHighlightFrameReason(
  code: WorkshopReplyHighlightsControl['rejections'][number] | WorkshopHighlightFrameReason
): WorkshopHighlightFrameReason {
  if (isMalformed(code)) {
    return 'malformed';
  }
  switch (code) {
    case 'malformed':
    case 'cut-off':
    case 'misplaced':
    case 'extra':
    case 'unavailable':
    case 'skipped':
    case 'no-target':
    case 'file-not-found':
    case 'file-ambiguous':
    case 'file-unverified':
      return code;
    default:
      return assertNever(code);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unmapped trailer drop reason: ${String(value)}`);
}
