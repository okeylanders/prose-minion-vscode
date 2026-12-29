import { judgeWorkshopReplyGoTo, WORKSHOP_GO_TO_TAG, type WorkshopReplyGoToControl } from '@/utils/workshopReplyGoTo';
import { judgeWorkshopReplyCategorySearch, WORKSHOP_CATEGORY_SEARCH_ONLY_REPLY_LINE, WORKSHOP_CATEGORY_SEARCH_REDACTION, WORKSHOP_CATEGORY_SEARCH_TAG, type WorkshopReplyCategorySearchControl } from '@/utils/workshopReplyCategorySearch';
import { judgeWorkshopReplyDraftEditRun, WORKSHOP_DRAFT_EDIT_RUN_ONLY_REPLY_LINE, WORKSHOP_DRAFT_EDIT_RUN_REDACTION, WORKSHOP_DRAFT_EDIT_RUN_TAG, type WorkshopReplyDraftEditRunControl } from '@/utils/workshopReplyDraftEditRun';
import { judgeWorkshopReplyReportBatch, WORKSHOP_REPORT_BATCH_ONLY_REPLY_LINE, WORKSHOP_REPORT_BATCH_REDACTION, WORKSHOP_REPORT_BATCH_TAG, type WorkshopReplyReportBatchControl } from '@/utils/workshopReplyReportBatch';
import { judgeWorkshopReplyReadAloud, WORKSHOP_READ_ALOUD_ONLY_REPLY_LINE, WORKSHOP_READ_ALOUD_REDACTION, WORKSHOP_READ_ALOUD_TAG, type WorkshopReplyReadAloudControl } from '@/utils/workshopReplyReadAloud';
import { parseWorkshopReplyParts } from '@/utils/workshopReplyParts';
import {
  judgeWorkshopReplyNextPrompt,
  WORKSHOP_NEXT_PROMPT_ONLY_REPLY_LINE,
  WORKSHOP_NEXT_PROMPT_REDACTION,
  WORKSHOP_NEXT_PROMPT_TAG,
  type WorkshopReplyNextPromptControl,
  type WorkshopReplyNextPromptOptions
} from '@/utils/workshopReplyNextPrompt';
/**
 * The one owner of a Workshop reply's tail (ADR 2026-11-04 D6; PR #192
 * F-01). Pure. It runs first on every persona or tool reply, before any other
 * reader, and splits off the project-memory proposal frame, which comes
 * **last**, after any `### Try a widget` section.
 *
 * - It removes **every** `<prose-minion-memory-proposal>` frame: from its
 *   opening tag to the closing tag that brings its depth back to zero (a
 *   frame opened inside it is part of it, PR #200 F-03), or to the end of
 *   the reply when it is unclosed (which takes anything written after it, a widget frame
 *   included: that was already out of order). A stray closing tag is
 *   removed too.
 * - `rest` is the reply without memory frames: what the widget inspector,
 *   the actionable-findings reader, the bubble and retention read. The
 *   widget inspector therefore never sees memory text as trailing content.
 * - `redacted` is the reply with each frame replaced by
 *   `[project memory proposal removed]`: what every log and diagnostic reads
 *   (D9: no memory payload in any log).
 * - `memory` is `none` when the reply held no frame. Otherwise it lists
 *   the eligible proposals, in the order written, and one rejection per
 *   frame it dropped (Slice 6b). Each frame is judged on its own, so one
 *   malformed frame drops only itself:
 *   - memory must be open, the frame closed, not nested, and exactly
 *     tagged; a stray closing tag is a frame of its own, `unopened`;
 *   - the frame stands at the reply's tail: nothing but whitespace and
 *     other frames after it (`misplaced` otherwise);
 *   - its inside decodes (`malformed:<fault>` otherwise);
 *   - its title is no earlier proposal's, or, for an edit (Slice 6c), its
 *     target no earlier edit's (`duplicate`);
 *   - at most `proposalsPerReply` proposals are kept: a well-formed one past
 *     them is `over-cap`, dropped whole and counted, never cut.
 * - **File edits** (ADR 2026-11-05 D2, D9): `<prose-minion-file-edit>`
 *   frames are found in the same pass (`workshopReplyTrailerFrames`), so the
 *   two kinds stand at the tail together, in any order. They are removed from
 *   `rest` like memory frames, redacted as `[file edit proposal removed]`, and
 *   judged by `workshopReplyFileEdits` into `fileEdits`, which is absent when
 *   the reply held none.
 * - **Edit offers** (ADR 2026-11-10 D1): `<prose-minion-edit-offer>` frames
 *   join the same pass, removed from `rest`, redacted as
 *   `[edit offer removed]`, and judged by `workshopReplyEditOffers` into
 *   `editOffers`, absent when the reply held none. An offer never earns a
 *   host line: a reply that was only offers leaves nothing.
 * - **The no-file-edit frame** (ADR 2026-11-10 D5): `<prose-minion-no-file-edit>`
 *   joins the pass too, removed from `rest`, redacted as
 *   `[no file edit note removed]`, and judged by `workshopNoFileEditProtocol`
 *   into `noFileEdit`. Only an answer to a pressed offer reads it
 *   (`workshopEditOfferAnswer`); anywhere else it is stripped, and earns no
 *   host line.
 * - **Reactions** (ADR 2026-11-07 D5): `<prose-minion-reaction>` frames join
 *   the same pass, removed from `rest`, redacted as `[reaction removed]`, and
 *   judged by `workshopReplyReaction` into `reaction`, absent when the reply
 *   held none. A reply of trailers alone keeps the host's line (R1).
 * - **To-do status** (ADR 2026-11-19 D2): `<prose-minion-todo-status>`
 *   frames join the same pass, removed from `rest`, redacted as
 *   `[to-do status removed]`, and judged by `workshopReplyTodoStatus` into
 *   `todoStatus`, absent when the reply held none.
 * - **A context-paths proposal** (ADR 2026-11-19 D27):
 *   `<prose-minion-locations-proposal>` frames join the same pass, removed
 *   from `rest`, redacted as `[context paths proposal removed]`, and judged
 *   by `workshopReplyLocationsProposal` into `locations`, absent when the
 *   reply held none. One a reply; a later frame is `duplicate`.
 * - **A passage-search request** (ADR 2026-11-20 D16):
 *   `<prose-minion-passage-search>` frames join the same pass, removed from
 *   `rest`, redacted as `[passage search request removed]`, and judged by
 *   `workshopReplyPassageSearch` into `passageSearch`, absent when the reply
 *   held none. One a reply; a later frame is `extra`.
 * - **A suggested next message** (ADR 2026-12-04, addendum 2026-12-09, N1):
 *   `<prose-minion-next-prompt>` frames join the same pass, removed from
 *   `rest`, redacted as `[next prompt removed]`, and judged by
 *   `workshopReplyNextPrompt` into `nextPrompt`, absent when the reply held
 *   none. One a reply; a later frame is `duplicate`.
 */

import {
  decodeWorkshopMemoryProposal,
  WORKSHOP_MEMORY_PROPOSAL_TAG,
  type WorkshopMemoryProposalDraft,
  type WorkshopMemoryProposalFault
} from '@/utils/workshopMemoryProposalProtocol';
import { isWorkshopMemoryEditDraft, type WorkshopMemoryEditDraft } from '@/utils/workshopMemoryEditProtocol';
import { WORKSHOP_FILE_EDIT_TAG } from '@/utils/workshopFileEditProtocol';
import { judgeWorkshopReplyFileEdits, type WorkshopReplyFileEditControl } from '@/utils/workshopReplyFileEdits';
import { WORKSHOP_EDIT_OFFER_TAG } from '@/utils/workshopEditOfferProtocol';
import {
  judgeWorkshopReplyEditOffers,
  WORKSHOP_EDIT_OFFER_REDACTION,
  type WorkshopReplyEditOfferControl
} from '@/utils/workshopReplyEditOffers';
import {
  judgeWorkshopReplyNoFileEdit,
  WORKSHOP_NO_FILE_EDIT_REDACTION,
  WORKSHOP_NO_FILE_EDIT_TAG,
  type WorkshopReplyNoFileEditControl
} from '@/utils/workshopNoFileEditProtocol';
import {
  findWorkshopReplyTrailerFramesFolded,
  markWorkshopReplyCutOffFrame,
  removeWorkshopReplyTrailerFrames,
  workshopReplyCutTagFragment,
  workshopReplyTrailerFramesAtTail,
  workshopReplyTrailerStructureRejection,
  type WorkshopReplyTrailerFrame
} from '@/utils/workshopReplyTrailerFrames';
import {
  decodeWorkshopReactionTrailer,
  judgeWorkshopReplyReactions,
  WORKSHOP_REACTION_REDACTION,
  WORKSHOP_REACTION_TAG,
  type WorkshopReplyReactionControl,
  type WorkshopReplyReactionOptions
} from '@/utils/workshopReplyReaction';
import {
  judgeWorkshopReplyTodoStatus,
  WORKSHOP_TODO_STATUS_REDACTION,
  WORKSHOP_TODO_STATUS_TAG,
  type WorkshopReplyTodoStatusControl,
  type WorkshopReplyTodoStatusOptions
} from '@/utils/workshopReplyTodoStatus';
import {
  judgeWorkshopReplyLocations,
  WORKSHOP_LOCATIONS_PROPOSAL_REDACTION,
  WORKSHOP_LOCATIONS_PROPOSAL_TAG,
  type WorkshopReplyLocationsControl
} from '@/utils/workshopReplyLocationsProposal';
import {
  judgeWorkshopReplyPassageSearch,
  WORKSHOP_PASSAGE_SEARCH_ONLY_REPLY_LINE,
  WORKSHOP_PASSAGE_SEARCH_REDACTION,
  WORKSHOP_PASSAGE_SEARCH_TAG,
  type WorkshopReplyPassageSearchControl
} from '@/utils/workshopReplyPassageSearch';
import {
  judgeWorkshopReplyHighlights,
  WORKSHOP_HIGHLIGHTS_REDACTION,
  WORKSHOP_HIGHLIGHTS_TAG,
  type WorkshopReplyHighlightsControl
} from '@/utils/workshopReplyHighlights';
import { workshopReaction, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import { sanitizeWorkshopWidgetRecommendationForRetention } from '@/utils/workshopWidgetRecommendationProtocol';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { agentRunTruncationSuffixOf } from '@shared/constants/agentRunTruncation';

export const WORKSHOP_MEMORY_PROPOSAL_REDACTION = '[project memory proposal removed]';

export const WORKSHOP_FILE_EDIT_REDACTION = '[file edit proposal removed]';

/** What retained history and the bubble hold when a reply was only a proposal (D6). */
export const WORKSHOP_MEMORY_ONLY_REPLY_LINE = 'Proposed a project memory.';
/** The same, for a reply that was only file edits (ADR 2026-11-05 D2). */
export const WORKSHOP_FILE_EDIT_ONLY_REPLY_LINE = 'Proposed an edit to a project file.';
/** The same, for a reply that was only trailers of both kinds. */
export const WORKSHOP_TRAILERS_ONLY_REPLY_LINE = 'Proposed a project memory and an edit to a project file.';
/** The same, for a reply that was only to-do status changes (ADR 2026-11-19 D2). */
export const WORKSHOP_TODO_STATUS_ONLY_REPLY_LINE = 'Updated to-dos.';

/**
 * The ledger's line for a reply whose only trailer was a reaction that was
 * dropped (ADR 2026-11-07 D5; PR #247 M1): it names no reaction, since none
 * was kept, and the turn takes no reaction of its own (`noMessage`).
 */
export const WORKSHOP_NO_MESSAGE_REPLY_LINE = 'Replied without a message.';

/**
 * The trailer kinds a reply held, for the host's line (ADR 2026-11-07 R1).
 * `reaction` is a reaction to name, `true` for one it cannot name, absent
 * for none: retention passes the reply's intent, read from its text; the
 * ledger passes only a reaction that was kept.
 */
export interface WorkshopTrailerKinds {
  readonly memory: boolean;
  readonly fileEdits: boolean;
  readonly reaction?: WorkshopReactionId | true;
  /** Whether it held to-do status frames (ADR 2026-11-19 D2). */
  readonly todos?: boolean;
  /** Whether it held a context-paths proposal frame (ADR 2026-11-19 D27). */
  readonly locations?: boolean;
  /** Whether it held a passage-search request frame (ADR 2026-11-20 D16). */
  readonly passageSearch?: boolean;
  readonly categorySearch?: boolean;
  readonly draftEditRun?: boolean;
  readonly reportBatch?: boolean;
  readonly readAloud?: boolean;
  readonly highlights?: boolean;
  readonly goTo?: boolean;
  /** The go-to link that landed names a saved session (ADR 2026-12-04 D12). */
  readonly goToSaved?: boolean;
  /** That link shows another open tab. */
  readonly goToTab?: boolean;
  /** Whether it held (or, for the ledger, kept) a suggested next message (addendum 2026-12-09, N5). */
  readonly nextPrompt?: boolean;
}

/** The same, for a reply that was only a context-paths proposal (ADR 2026-11-19 D27). */
export const WORKSHOP_LOCATIONS_ONLY_REPLY_LINE = 'Proposed context paths.';

/** The reaction's object, named so a reader of the room's catch-up knows what it was on (PR #247 L4). */
const REACTION_OBJECT = "the writer's message";

/**
 * The host's line for a reply that held only trailers, by the kinds it
 * names: "Reacted with heart to the writer's message.", "Proposed a project
 * memory and reacted with heart to the writer's message.", and so on. With
 * nothing to name, it is `WORKSHOP_NO_MESSAGE_REPLY_LINE`.
 */
export function workshopTrailersOnlyReplyLine(kinds: WorkshopTrailerKinds): string {
  if (kinds.nextPrompt) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, nextPrompt: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE ? WORKSHOP_NEXT_PROMPT_ONLY_REPLY_LINE : `${others.slice(0, -1)}, and suggested a next message.`;
  }
  if (kinds.goTo) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, goTo: false, goToSaved: false, goToTab: false });
    const pointed = kinds.goToSaved ? 'pointed to a saved session' : kinds.goToTab ? 'pointed to another tab' : 'pointed to a message';
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE ? `P${pointed.slice(1)}.` : `${others.slice(0, -1)}, and ${pointed}.`;
  }
  if (kinds.highlights) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, highlights: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE ? 'Proposed highlights.' : `${others.slice(0, -1)}, and proposed highlights.`;
  }
  if (kinds.draftEditRun) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, draftEditRun: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE
      ? WORKSHOP_DRAFT_EDIT_RUN_ONLY_REPLY_LINE
      : `${others.slice(0, -1)}, and asked for a Draft Edit run.`;
  }
  if (kinds.reportBatch) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, reportBatch: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE
      ? WORKSHOP_REPORT_BATCH_ONLY_REPLY_LINE
      : `${others.slice(0, -1)}, and asked for a batch of reports.`;
  }
  if (kinds.readAloud) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, readAloud: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE
      ? WORKSHOP_READ_ALOUD_ONLY_REPLY_LINE
      : `${others.slice(0, -1)}, and asked to have a passage read aloud.`;
  }
  if (kinds.categorySearch) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, categorySearch: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE ? WORKSHOP_CATEGORY_SEARCH_ONLY_REPLY_LINE : `${others.slice(0, -1)}, and asked for a category search.`;
  }
  if (kinds.passageSearch) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, passageSearch: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE
      ? WORKSHOP_PASSAGE_SEARCH_ONLY_REPLY_LINE
      : `${others.slice(0, -1)}, and asked for a passage search.`;
  }
  if (kinds.locations) {
    const others = workshopTrailersOnlyReplyLine({ ...kinds, locations: false });
    return others === WORKSHOP_NO_MESSAGE_REPLY_LINE
      ? WORKSHOP_LOCATIONS_ONLY_REPLY_LINE
      : `${others.slice(0, -1)}, and proposed context paths.`;
  }
  const proposed = kinds.memory || kinds.fileEdits
    ? kinds.memory && kinds.fileEdits
      ? WORKSHOP_TRAILERS_ONLY_REPLY_LINE
      : kinds.fileEdits ? WORKSHOP_FILE_EDIT_ONLY_REPLY_LINE : WORKSHOP_MEMORY_ONLY_REPLY_LINE
    : undefined;
  const proposals = kinds.todos
    ? proposed ? `${proposed.slice(0, -1)}${kinds.memory && kinds.fileEdits ? ', and' : ' and'} updated to-dos.` : WORKSHOP_TODO_STATUS_ONLY_REPLY_LINE
    : proposed;
  if (kinds.reaction === undefined) {
    return proposals ?? WORKSHOP_NO_MESSAGE_REPLY_LINE;
  }
  const reacted = kinds.reaction === true
    ? `reacted to ${REACTION_OBJECT}`
    : `reacted with ${workshopReaction(kinds.reaction).label} to ${REACTION_OBJECT}`;
  if (!proposals) {
    return `R${reacted.slice(1)}.`;
  }
  const joiner = (kinds.memory && kinds.fileEdits) || (kinds.todos && proposed) ? ', and ' : ' and ';
  return `${proposals.slice(0, -1)}${joiner}${reacted}.`;
}

export type WorkshopReplyMemoryRejection =
  | 'misplaced'
  | 'duplicate'
  | 'over-cap'
  | 'memory-off'
  | 'cut-off'
  | `malformed:${'unclosed' | 'unopened' | 'nested' | 'tag' | WorkshopMemoryProposalFault}`;

export type WorkshopReplyMemoryControl =
  | { readonly kind: 'none' }
  | {
    readonly kind: 'frames';
    /** The eligible proposals, new notes and edits, in the order written, at most `proposalsPerReply`. */
    readonly proposals: ReadonlyArray<WorkshopMemoryProposalDraft | WorkshopMemoryEditDraft>;
    /** One reason per frame dropped, in the order written. */
    readonly rejections: readonly WorkshopReplyMemoryRejection[];
  };

/** How many suggestions one reply may carry (Slice 6b). */
export const WORKSHOP_MEMORY_PROPOSALS_PER_REPLY = PROMPT_BUDGETS.workshopProjectMemory.proposalsPerReply;

export interface WorkshopReplyControls {
  readonly rest: string;
  readonly redacted: string;
  readonly memory: WorkshopReplyMemoryControl;
  /** The reply's file-edit frames, judged (ADR 2026-11-05 D2); absent when it held none. */
  readonly fileEdits?: WorkshopReplyFileEditControl;
  /** The reply's edit-offer frames, judged (ADR 2026-11-10 D1); absent when it held none. */
  readonly editOffers?: WorkshopReplyEditOfferControl;
  /** The reply's no-file-edit frames, judged (ADR 2026-11-10 D5); absent when it held none. */
  readonly noFileEdit?: WorkshopReplyNoFileEditControl;
  /** The reply's reaction frames, judged (ADR 2026-11-07 D5); absent when it held none. */
  readonly reaction?: WorkshopReplyReactionControl;
  /** The reply's to-do status frames, judged (ADR 2026-11-19 D2); absent when it held none. */
  readonly todoStatus?: WorkshopReplyTodoStatusControl;
  /** The reply's context-paths proposal frames, judged (ADR 2026-11-19 D27); absent when it held none. */
  readonly locations?: WorkshopReplyLocationsControl;
  /** The reply's passage-search request frames, judged (ADR 2026-11-20 D16); absent when it held none. */
  readonly passageSearch?: WorkshopReplyPassageSearchControl;
  readonly categorySearch?: WorkshopReplyCategorySearchControl;
  readonly draftEditRun?: WorkshopReplyDraftEditRunControl;
  readonly reportBatch?: WorkshopReplyReportBatchControl;
  readonly readAloud?: WorkshopReplyReadAloudControl;
  readonly goTo?: WorkshopReplyGoToControl;
  readonly highlights?: WorkshopReplyHighlightsControl;
  /** The reply's next-prompt frames, judged (addendum 2026-12-09, N1); absent when it held none. */
  readonly nextPrompt?: WorkshopReplyNextPromptControl;
  /** The trailer kinds it held, for the host's line (R1). */
  readonly trailers: WorkshopTrailerKinds;
  /** Every trailer frame found, in reply order, with whether it stands at the tail (ADR 2026-12-04 D4). Absent with none. */
  readonly trailerFrames?: ReadonlyArray<{ readonly frame: WorkshopReplyTrailerFrame; readonly atTail: boolean }>;
  /**
   * The engine's truncation notice, set aside from the reply's end before
   * its frames were found (amendment 2026-12-17b): `rest` and `redacted`
   * leave it out, and a reader that shows or keeps the reply puts it back
   * with `withWorkshopTruncationNotice`.
   */
  readonly truncationNotice?: string;
}

export interface WorkshopReplyControlsOptions {
  /** Whether personas may propose now (the mode is on and the workspace holds). */
  readonly memoryOpen: boolean;
  /** Whether personas may propose file edits now (`fileEdits: ask`, read with the reply; D9). Absent reads as off. */
  readonly fileEditsOpen?: boolean;
  /** Whether personas may react now, and whether this reply answers a writer message (Q8, D5). Absent reads as off. */
  readonly reactions?: WorkshopReplyReactionOptions;
  /** Which ids name the open room, so a to-do status frame naming one reads as `current` (ADR 2026-11-19 D2). */
  readonly todoStatus?: WorkshopReplyTodoStatusOptions;
  /** Whether suggestions are on and this run may carry one (addendum 2026-12-09, N2, N3). Absent reads as off. */
  readonly nextPrompt?: WorkshopReplyNextPromptOptions;
  /**
   * The run stopped at its output ceiling (`workshopReplyCutOff`, from its finish reason): the frame the ceiling cut
   * reads `cut-off`, never `malformed` (amendment 2026-12-17b). Absent or false: an ordinary reply.
   */
  readonly cutOff?: boolean;
}

/** Every trailer kind the tail holds, found in one pass. */
const TRAILER_TAGS = [
  WORKSHOP_MEMORY_PROPOSAL_TAG,
  WORKSHOP_FILE_EDIT_TAG,
  WORKSHOP_EDIT_OFFER_TAG,
  WORKSHOP_NO_FILE_EDIT_TAG,
  WORKSHOP_REACTION_TAG,
  WORKSHOP_TODO_STATUS_TAG,
  WORKSHOP_LOCATIONS_PROPOSAL_TAG,
  WORKSHOP_PASSAGE_SEARCH_TAG,
  WORKSHOP_CATEGORY_SEARCH_TAG,
  WORKSHOP_DRAFT_EDIT_RUN_TAG,
  WORKSHOP_REPORT_BATCH_TAG,
  WORKSHOP_READ_ALOUD_TAG,
  WORKSHOP_HIGHLIGHTS_TAG,
  WORKSHOP_GO_TO_TAG,
  WORKSHOP_NEXT_PROMPT_TAG
] as const;

const NO_TRAILERS: WorkshopTrailerKinds = { memory: false, fileEdits: false };

const REDACTIONS: Readonly<Record<string, string>> = {
  [WORKSHOP_MEMORY_PROPOSAL_TAG]: WORKSHOP_MEMORY_PROPOSAL_REDACTION,
  [WORKSHOP_FILE_EDIT_TAG]: WORKSHOP_FILE_EDIT_REDACTION,
  [WORKSHOP_EDIT_OFFER_TAG]: WORKSHOP_EDIT_OFFER_REDACTION,
  [WORKSHOP_NO_FILE_EDIT_TAG]: WORKSHOP_NO_FILE_EDIT_REDACTION,
  [WORKSHOP_REACTION_TAG]: WORKSHOP_REACTION_REDACTION,
  [WORKSHOP_TODO_STATUS_TAG]: WORKSHOP_TODO_STATUS_REDACTION,
  [WORKSHOP_LOCATIONS_PROPOSAL_TAG]: WORKSHOP_LOCATIONS_PROPOSAL_REDACTION,
  [WORKSHOP_CATEGORY_SEARCH_TAG]: WORKSHOP_CATEGORY_SEARCH_REDACTION,
  [WORKSHOP_DRAFT_EDIT_RUN_TAG]: WORKSHOP_DRAFT_EDIT_RUN_REDACTION,
  [WORKSHOP_REPORT_BATCH_TAG]: WORKSHOP_REPORT_BATCH_REDACTION,
  [WORKSHOP_READ_ALOUD_TAG]: WORKSHOP_READ_ALOUD_REDACTION,
  [WORKSHOP_PASSAGE_SEARCH_TAG]: WORKSHOP_PASSAGE_SEARCH_REDACTION,
  [WORKSHOP_GO_TO_TAG]: '[go-to message removed]',
  [WORKSHOP_HIGHLIGHTS_TAG]: WORKSHOP_HIGHLIGHTS_REDACTION,
  [WORKSHOP_NEXT_PROMPT_TAG]: WORKSHOP_NEXT_PROMPT_REDACTION
};

type Frame = WorkshopReplyTrailerFrame;

/** Split a reply into its prose (and any widget control) and its memory frames. */
export function extractWorkshopReplyControls(
  whole: string,
  options: WorkshopReplyControlsOptions
): WorkshopReplyControls {
  // The engine's notice is host text, never a frame's: set aside before the frames are found, for every reader,
  // so an unclosed frame never swallows it and a closed one before it stays at the tail (amendment 2026-12-17b).
  const truncationNotice = agentRunTruncationSuffixOf(whole);
  const untrimmed = truncationNotice ? whole.slice(0, whole.length - truncationNotice.length) : whole;
  const notice = truncationNotice ? { truncationNotice } : {};
  // A misspelled tag at the tail is its kind's, dropped as malformed (ADR 2026-12-04 D3).
  const found = findWorkshopReplyTrailerFramesFolded(untrimmed, TRAILER_TAGS);
  const { reply, frames } = cutTail(untrimmed, found, options.cutOff === true, truncationNotice !== undefined);
  if (frames.length === 0) {
    return { rest: reply, redacted: withWorkshopTruncationNotice(reply, truncationNotice), memory: { kind: 'none' }, trailers: NO_TRAILERS, ...notice };
  }
  const atTail = workshopReplyTrailerFramesAtTail(reply, frames);
  const placed = frames.map((frame, index) => ({ frame, atTail: atTail[index] }));
  const memoryFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_MEMORY_PROPOSAL_TAG);
  const fileEditFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_FILE_EDIT_TAG);
  const editOfferFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_EDIT_OFFER_TAG);
  const noFileEditFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_NO_FILE_EDIT_TAG);
  const reactionFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_REACTION_TAG);
  const todoStatusFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_TODO_STATUS_TAG);
  const locationsFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_LOCATIONS_PROPOSAL_TAG);
  const passageSearchFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_PASSAGE_SEARCH_TAG);
  const categorySearchFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_CATEGORY_SEARCH_TAG);
  const draftEditRunFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_DRAFT_EDIT_RUN_TAG);
  const reportBatchFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_REPORT_BATCH_TAG);
  const readAloudFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_READ_ALOUD_TAG);
  // A reply can ask for one priced search. Keep Passage precedence for a mixed trailer.
  const categorySearch = judgeWorkshopReplyCategorySearch(categorySearchFrames);
  if (passageSearchFrames.length && categorySearch.request) {
    delete categorySearch.request;
    categorySearch.rejections.push('extra');
  }
  const goToFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_GO_TO_TAG);
  const highlightsFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_HIGHLIGHTS_TAG);
  const nextPromptFrames = placed.filter(({ frame }) => frame.tag === WORKSHOP_NEXT_PROMPT_TAG);
  // The first well-formed known id: the one the judge keeps whenever it keeps one, read from the text alone.
  const named = reactionFrames
    .map(({ frame, atTail: tail }) => workshopReplyTrailerStructureRejection(frame, tail) || frame.inner === undefined
      ? undefined
      : decodeWorkshopReactionTrailer(frame.inner))
    .find((id) => id !== undefined);
  const rest = removeWorkshopReplyTrailerFrames(reply, frames, () => '');
  const fileEdits = fileEditFrames.length > 0 ? judgeWorkshopReplyFileEdits(fileEditFrames, options.fileEditsOpen === true) : undefined;
  return {
    rest,
    redacted: withWorkshopTruncationNotice(
      removeWorkshopReplyTrailerFrames(reply, frames, (frame) => REDACTIONS[frame.tag] ?? WORKSHOP_MEMORY_PROPOSAL_REDACTION),
      truncationNotice
    ),
    memory: memoryFrames.length > 0 ? judge(memoryFrames, options) : { kind: 'none' },
    ...(fileEdits ? { fileEdits } : {}),
    ...(editOfferFrames.length > 0
      ? {
        editOffers: judgeWorkshopReplyEditOffers(editOfferFrames, {
          open: options.fileEditsOpen === true,
          hasProse: rest.trim().length > 0,
          hasFileEditProposal: (fileEdits?.proposals.length ?? 0) > 0
        })
      }
      : {}),
    ...(noFileEditFrames.length > 0 ? { noFileEdit: judgeWorkshopReplyNoFileEdit(noFileEditFrames) } : {}),
    ...(reactionFrames.length > 0
      ? { reaction: judgeWorkshopReplyReactions(reactionFrames, options.reactions ?? { open: false, hasTarget: false }) }
      : {}),
    ...(todoStatusFrames.length > 0 ? { todoStatus: judgeWorkshopReplyTodoStatus(todoStatusFrames, options.todoStatus) } : {}),
    ...(locationsFrames.length > 0 ? { locations: judgeWorkshopReplyLocations(locationsFrames) } : {}),
    ...(categorySearchFrames.length && { categorySearch }),
    ...(draftEditRunFrames.length && { draftEditRun: judgeWorkshopReplyDraftEditRun(draftEditRunFrames) }),
    ...(readAloudFrames.length && { readAloud: judgeWorkshopReplyReadAloud(readAloudFrames) }),
    ...(reportBatchFrames.length && { reportBatch: judgeWorkshopReplyReportBatch(reportBatchFrames) }),
    ...(passageSearchFrames.length > 0 ? { passageSearch: judgeWorkshopReplyPassageSearch(passageSearchFrames) } : {}),
    ...(goToFrames.length > 0 ? { goTo: judgeWorkshopReplyGoTo(goToFrames) } : {}),
    ...(highlightsFrames.length > 0 ? { highlights: judgeWorkshopReplyHighlights(highlightsFrames) } : {}),
    ...(nextPromptFrames.length > 0
      ? { nextPrompt: judgeWorkshopReplyNextPrompt(nextPromptFrames, options.nextPrompt ?? { open: false, allowedRun: false }) }
      : {}),
    trailerFrames: placed,
    ...notice,
    trailers: {
      memory: memoryFrames.length > 0,
      fileEdits: fileEditFrames.length > 0,
      ...(reactionFrames.length > 0 ? { reaction: named ?? true } : {}),
      ...(todoStatusFrames.length > 0 ? { todos: true } : {}),
      ...(locationsFrames.length > 0 ? { locations: true } : {}),
      ...(passageSearchFrames.length > 0 ? { passageSearch: true } : {}),
      ...(categorySearchFrames.length && { categorySearch: true }),
      ...(draftEditRunFrames.length && { draftEditRun: true }),
      ...(reportBatchFrames.length && { reportBatch: true }),
      ...(readAloudFrames.length && { readAloud: true }),
      ...(goToFrames.length > 0 ? { goTo: true } : {}),
      ...(highlightsFrames.length > 0 ? { highlights: true } : {}),
      ...(nextPromptFrames.length > 0 ? { nextPrompt: true } : {})
    }
  };
}

/**
 * A cut reply's tail (amendment 2026-12-17b). Told the run was cut off
 * (`cutOff`, its finish reason), the frame the ceiling cut is marked
 * `cut-off`. A cut inside a new trailer's tag name leaves a fragment no
 * frame finder reads: wherever the engine's notice followed the reply, or
 * the run said it was cut, that fragment is set aside, for every reader, so
 * the frames before it stay at the tail and it never shows as prose; told
 * the cut, a fragment that names one kind is that kind's cut frame.
 */
function cutTail(
  reply: string,
  found: readonly Frame[],
  cutOff: boolean,
  noticed: boolean
): { readonly reply: string; readonly frames: Frame[] } {
  const frames = cutOff ? markWorkshopReplyCutOffFrame(reply, found) : [...found];
  const fragment = (cutOff || noticed) && !frames.some((frame) => frame.cutOff)
    ? workshopReplyCutTagFragment(reply, frames, TRAILER_TAGS)
    : undefined;
  if (!fragment) {
    return { reply, frames };
  }
  if (cutOff && fragment.tag) {
    return { reply, frames: [...frames, { tag: fragment.tag, start: fragment.start, end: reply.length, inner: '', closed: false, cutOff: true }] };
  }
  return { reply: reply.slice(0, fragment.start).replace(/\s+$/, ''), frames };
}

/**
 * A text the reply's truncation notice follows: after a rule, or alone when
 * the text is empty. Unchanged when the reply had none.
 */
export function withWorkshopTruncationNotice(text: string, notice: string | undefined): string {
  if (!notice) {
    return text;
  }
  return text.trim() ? `${text}${notice}` : notice.replace(/^\s*---\s*/, '');
}

/** Whether a reply holds a passage-search request tag (a cheap check before the project's files are listed; ADR 2026-11-20 D17). */
export function hasWorkshopPassageSearchText(reply: string): boolean {
  return reply.toLowerCase().includes(WORKSHOP_PASSAGE_SEARCH_TAG);
}

/** Whether a reply holds a context-paths proposal tag (a cheap check before the checker runs; ADR 2026-11-19 D27). */
export function hasWorkshopLocationsProposalText(reply: string): boolean {
  return reply.toLowerCase().includes(WORKSHOP_LOCATIONS_PROPOSAL_TAG);
}

/**
 * A quick check's answer for a kind whose staging or listing gives the reader its verdict: the reply holds the
 * tag, or ends in a fragment of it, before any truncation notice (a cut inside the tag name, amendment
 * 2026-12-17b), so a frame the ceiling cut there still reaches the reader that records its drop.
 */
function holdsTrailerTag(reply: string, tag: string): boolean {
  const lower = reply.toLowerCase();
  if (lower.includes(tag)) {
    return true;
  }
  const body = lower.slice(0, lower.length - (agentRunTruncationSuffixOf(reply)?.length ?? 0));
  const fragment = /<([a-z][a-z0-9_-]*)$/.exec(body);
  return fragment !== null && tag.startsWith(fragment[1]);
}

/** Whether a reply holds a file-edit tag (a cheap check before anything is staged; ADR 2026-11-05 D4). */
export function hasWorkshopFileEditText(reply: string): boolean {
  return holdsTrailerTag(reply, WORKSHOP_FILE_EDIT_TAG);
}

/** Whether a reply holds an edit-offer tag (a cheap check before a file is resolved; ADR 2026-11-10 D2). */
export function hasWorkshopEditOfferText(reply: string): boolean {
  return holdsTrailerTag(reply, WORKSHOP_EDIT_OFFER_TAG);
}

/** Whether a reply holds a to-do status tag (a cheap check before a saved session is read; ADR 2026-11-19 D5). */
export function hasWorkshopTodoStatusText(reply: string): boolean {
  return reply.toLowerCase().includes(WORKSHOP_TODO_STATUS_TAG);
}

/** Whether a reply holds anything the extractor would remove (a cheap check before a listing is read). */
export function hasWorkshopMemoryProposalText(reply: string): boolean {
  return holdsTrailerTag(reply, WORKSHOP_MEMORY_PROPOSAL_TAG);
}

/**
 * Retained history's copy of a reply (D6, "stripped twice"): without trailer
 * frames (memory, file edits, edit offers and reactions), and the host's line
 * when trailers were all it held (`hostLine`). An edit offer earns no line of
 * its own (ADR 2026-11-10 D1): a reply of offers alone keeps
 * `WORKSHOP_NO_MESSAGE_REPLY_LINE`, never an empty turn. The widget sanitizer runs after this, on what
 * is left, but never on the host's line.
 */
function retainedWithoutTrailers(reply: string): { readonly text: string; readonly hostLine: boolean } {
  const controls = extractWorkshopReplyControls(reply, { memoryOpen: false });
  const { trailers } = controls;
  // An offer-only reply names nothing, so its line is "Replied without a message." (ADR 2026-11-10 addendum).
  if ((trailers.memory || trailers.fileEdits || trailers.reaction !== undefined || controls.editOffers !== undefined || trailers.todos
    || trailers.locations || trailers.passageSearch || trailers.categorySearch || trailers.draftEditRun || trailers.reportBatch || trailers.readAloud || controls.goTo || controls.highlights || controls.nextPrompt)
    && controls.rest.trim().length === 0) {
    return { text: withWorkshopTruncationNotice(workshopTrailersOnlyReplyLine(trailers), controls.truncationNotice), hostLine: true };
  }
  // The engine's notice stays in retained history after the persona's own text, as it always did for prose.
  return { text: withWorkshopTruncationNotice(controls.rest, controls.truncationNotice), hostLine: false };
}

export function stripWorkshopReplyTrailersForRetention(reply: string): string {
  return retainedWithoutTrailers(reply).text;
}

/**
 * What a reply still streaming may show (PR #200 F-02): every trailer frame
 * (memory, file edits, edit offers and reactions) removed as `rest` removes it (an unclosed one to
 * the end, so a frame being written never shows), and a trailing fragment
 * that could still become a frame's tag held back until the next token
 * settles it. Pure over the text so far; the final reply is the extractor's.
 */
export function stripWorkshopReplyTrailersForStreaming(partial: string): string {
  const { rest } = extractWorkshopReplyControls(partial, { memoryOpen: false });
  const lastOpen = rest.lastIndexOf('<');
  if (lastOpen < 0) {
    return rest;
  }
  const tail = rest.slice(lastOpen).toLowerCase();
  const name = tail.startsWith('</') ? tail.slice(2) : tail.slice(1);
  const pending = TRAILER_TAGS.some((tag) => tag.startsWith(name)
    || (name.startsWith(tag) && /^\s/.test(name.slice(tag.length)) && !name.includes('>')));
  return pending ? rest.slice(0, lastOpen).replace(/\s+$/, '') : rest;
}

function judge(
  frames: ReadonlyArray<{ readonly frame: Frame; readonly atTail: boolean }>,
  options: WorkshopReplyControlsOptions
): WorkshopReplyMemoryControl {
  const proposals: Array<WorkshopMemoryProposalDraft | WorkshopMemoryEditDraft> = [];
  const rejections: WorkshopReplyMemoryRejection[] = [];
  const titles = new Set<string>();
  for (const { frame, atTail } of frames) {
    const verdict = judgeFrame(frame, atTail, options);
    if (typeof verdict === 'string') {
      rejections.push(verdict);
      continue;
    }
    const title = isWorkshopMemoryEditDraft(verdict) ? `edit ${verdict.target}` : `new ${verdict.title.toLowerCase()}`;
    if (titles.has(title)) {
      rejections.push('duplicate');
    } else if (proposals.length >= WORKSHOP_MEMORY_PROPOSALS_PER_REPLY) {
      rejections.push('over-cap');
    } else {
      titles.add(title);
      proposals.push(verdict);
    }
  }
  return { kind: 'frames', proposals, rejections };
}

/** One frame's verdict: its proposal, or why it is dropped. */
function judgeFrame(
  frame: Frame,
  atTail: boolean,
  options: WorkshopReplyControlsOptions
): WorkshopMemoryProposalDraft | WorkshopMemoryEditDraft | WorkshopReplyMemoryRejection {
  if (!options.memoryOpen) {
    return 'memory-off';
  }
  const structural = workshopReplyTrailerStructureRejection(frame, atTail);
  if (structural) {
    return structural;
  }
  const decoded = decodeWorkshopMemoryProposal(frame.inner ?? '');
  switch (decoded.kind) {
    case 'proposal':
      return decoded.proposal;
    case 'edit':
      return decoded.edit;
    default:
      return `malformed:${decoded.fault}`;
  }
}

/**
 * Retained history's sanitizer for persona and tool replies: trailer frames
 * first (the tail's owner), then the widget control on what is left (D6;
 * `AssistantToolService` hands this to the engine).
 */
export function sanitizeWorkshopReplyForRetention(reply: string, split = true): string {
  const withoutTrailers = retainedWithoutTrailers(reply);
  if (withoutTrailers.hostLine) {
    return withoutTrailers.text;
  }
  const prose = sanitizeWorkshopWidgetRecommendationForRetention(withoutTrailers.text);
  if (!split) {
    return prose;
  }
  const { content } = parseWorkshopReplyParts(prose);
  return !content && prose ? workshopTrailersOnlyReplyLine({ memory: false, fileEdits: false }) : content;
}
