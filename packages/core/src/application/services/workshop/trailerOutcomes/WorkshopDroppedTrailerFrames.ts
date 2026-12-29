/**
 * Which of a reply's trailer frames were dropped, and their text, bounded,
 * for a Try again (ADR 2026-12-04 D4). Pure; called in the reply's own
 * commit, from the extractor's frames and the outcome record.
 *
 * - **A kind of at most one card** (Passage Search, Category Search, context
 *   paths, a go-to link, a suggested next message): with no card, every frame of the kind was dropped;
 *   with one, every frame but the one its judge keeps (the first that reads
 *   as a request on its own).
 * - **A kind of several cards** (memory notes, file edits, to-do changes):
 *   with none landed, every frame of the kind; with some landed beside
 *   drops, keep only file edits that fail the reader on their own. A valid
 *   frame may have landed or failed later at settlement.
 * - **Highlights keep no frame:** a highlight set is placed against the
 *   writer's own message, so a retry cannot place it (D1's view offers none
 *   for highlights alone).
 * - **Bounded:** at most `framesPerReply` frames, each at most
 *   `frameCharacters`, cut there and marked `cut`.
 * - **Host-only:** the text is the persona's own reply's tail. It never
 *   reaches the webview, an export, recall or a log.
 */

import type { WorkshopDroppedTrailerFrame, WorkshopTrailerWarningKind } from '@messages';
import type { WorkshopTrailerOutcomes } from '@shared/types/workshopTrailerOutcomes';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopReplyTrailerFrame } from '@/utils/workshopReplyTrailerFrames';
import { judgeWorkshopReplyPassageSearch, WORKSHOP_PASSAGE_SEARCH_TAG } from '@/utils/workshopReplyPassageSearch';
import { judgeWorkshopReplyCategorySearch, WORKSHOP_CATEGORY_SEARCH_TAG } from '@/utils/workshopReplyCategorySearch';
import { judgeWorkshopReplyDraftEditRun, WORKSHOP_DRAFT_EDIT_RUN_TAG } from '@/utils/workshopReplyDraftEditRun';
import { judgeWorkshopReplyReportBatch, WORKSHOP_REPORT_BATCH_TAG } from '@/utils/workshopReplyReportBatch';
import { judgeWorkshopReplyReadAloud, WORKSHOP_READ_ALOUD_TAG } from '@/utils/workshopReplyReadAloud';
import { judgeWorkshopReplyLocations, WORKSHOP_LOCATIONS_PROPOSAL_TAG } from '@/utils/workshopReplyLocationsProposal';
import { judgeWorkshopReplyGoTo, WORKSHOP_GO_TO_TAG } from '@/utils/workshopReplyGoTo';
import { judgeWorkshopReplyNextPrompt, WORKSHOP_NEXT_PROMPT_TAG } from '@/utils/workshopReplyNextPrompt';
import { WORKSHOP_MEMORY_PROPOSAL_TAG } from '@/utils/workshopMemoryProposalProtocol';
import { WORKSHOP_FILE_EDIT_TAG } from '@/utils/workshopFileEditProtocol';
import { judgeWorkshopReplyFileEdits } from '@/utils/workshopReplyFileEdits';
import { WORKSHOP_TODO_STATUS_TAG } from '@/utils/workshopReplyTodoStatus';

type Placed = { readonly frame: WorkshopReplyTrailerFrame; readonly atTail: boolean };

/** Whether one frame, judged alone, reads as the kind's request. */
type KeepsAlone = (placed: Placed) => boolean;

interface KindRule {
  readonly kind: WorkshopTrailerWarningKind;
  /** How many of the kind landed, and how many were dropped. */
  readonly counts: (outcomes: WorkshopTrailerOutcomes) => { readonly kept: number; readonly dropped: number } | undefined;
  /** Set for a kind of at most one card. */
  readonly keepsAlone?: KeepsAlone;
}

const dropped = (side: { readonly dropped: readonly { readonly count: number }[] } | undefined): number =>
  side ? side.dropped.reduce((sum, { count }) => sum + count, 0) : 0;

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the trailer tags. */
const RULES: Readonly<Record<string, KindRule>> = Object.freeze({
  [WORKSHOP_PASSAGE_SEARCH_TAG]: {
    kind: 'passage-search',
    counts: (o) => o.passageSearch && { kept: o.passageSearch.cards, dropped: dropped(o.passageSearch) },
    keepsAlone: (placed) => judgeWorkshopReplyPassageSearch([placed]).request !== undefined
  },
  [WORKSHOP_CATEGORY_SEARCH_TAG]: {
    kind: 'category-search',
    counts: (o) => o.categorySearch && { kept: o.categorySearch.cards, dropped: dropped(o.categorySearch) },
    keepsAlone: (placed) => judgeWorkshopReplyCategorySearch([placed]).request !== undefined
  },
  [WORKSHOP_DRAFT_EDIT_RUN_TAG]: {
    kind: 'draft-edit-run',
    counts: (o) => o.draftEditRun && { kept: o.draftEditRun.cards, dropped: dropped(o.draftEditRun) },
    keepsAlone: (placed) => judgeWorkshopReplyDraftEditRun([placed]).request !== undefined
  },
  [WORKSHOP_REPORT_BATCH_TAG]: {
    kind: 'report-batch',
    counts: (o) => o.reportBatch && { kept: o.reportBatch.cards, dropped: dropped(o.reportBatch) },
    keepsAlone: (placed) => judgeWorkshopReplyReportBatch([placed]).request !== undefined
  },
  [WORKSHOP_READ_ALOUD_TAG]: {
    kind: 'read-aloud',
    counts: (o) => o.readAloud && { kept: o.readAloud.cards, dropped: dropped(o.readAloud) },
    keepsAlone: (placed) => judgeWorkshopReplyReadAloud([placed]).request !== undefined
  },
  [WORKSHOP_LOCATIONS_PROPOSAL_TAG]: {
    kind: 'locations',
    counts: (o) => o.locations && { kept: o.locations.cards, dropped: dropped(o.locations) },
    keepsAlone: (placed) => judgeWorkshopReplyLocations([placed]).proposal !== undefined
  },
  [WORKSHOP_GO_TO_TAG]: {
    kind: 'go-to',
    counts: (o) => o.goTo && { kept: o.goTo.kept, dropped: dropped(o.goTo) },
    keepsAlone: (placed) => judgeWorkshopReplyGoTo([placed]).ref !== undefined
  },
  [WORKSHOP_NEXT_PROMPT_TAG]: {
    kind: 'next-prompt',
    counts: (o) => o.nextPrompt && { kept: o.nextPrompt.kept, dropped: dropped(o.nextPrompt) },
    keepsAlone: (placed) => judgeWorkshopReplyNextPrompt([placed], { open: true, allowedRun: true }).text !== undefined
  },
  [WORKSHOP_MEMORY_PROPOSAL_TAG]: {
    kind: 'memory',
    counts: (o) => o.memory && { kept: o.memory.cards, dropped: dropped(o.memory) }
  },
  [WORKSHOP_FILE_EDIT_TAG]: {
    kind: 'file-edit',
    counts: (o) => o.fileEdits && { kept: o.fileEdits.cards + o.fileEdits.refused, dropped: dropped(o.fileEdits) }
  },
  [WORKSHOP_TODO_STATUS_TAG]: {
    kind: 'todos',
    counts: (o) => o.todos && { kept: o.todos.changes, dropped: dropped(o.todos) }
  }
});
/* eslint-enable @typescript-eslint/naming-convention */

/** The dropped frames' text, in reply order and bounded; undefined when none is kept. */
export function workshopDroppedTrailerFrames(
  reply: string,
  frames: readonly Placed[] | undefined,
  outcomes: WorkshopTrailerOutcomes | undefined
): WorkshopDroppedTrailerFrame[] | undefined {
  if (!frames || !outcomes) {
    return undefined;
  }
  const { framesPerReply, frameCharacters } = PROMPT_BUDGETS.workshopTrailerRepair;
  const keptAlone = new Map<string, Placed | undefined>();
  const kept: WorkshopDroppedTrailerFrame[] = [];
  for (const placed of frames) {
    const rule = RULES[placed.frame.tag];
    const counts = rule?.counts(outcomes);
    if (!rule || !counts || counts.dropped === 0 || kept.length >= framesPerReply) {
      continue;
    }
    if (rule.keepsAlone) {
      if (!keptAlone.has(placed.frame.tag)) {
        keptAlone.set(placed.frame.tag, counts.kept > 0 ? frames.find((candidate) => candidate.frame.tag === placed.frame.tag && rule.keepsAlone!(candidate)) : undefined);
      }
      if (keptAlone.get(placed.frame.tag) === placed) {
        continue;
      }
    } else if (counts.kept > 0) {
      // A malformed edit can never be a sibling's accepted card. Keep its
      // bounded text so Try again knows which file the writer is missing.
      if (rule.kind !== 'file-edit' || judgeWorkshopReplyFileEdits([placed], true).proposals.length > 0) {
        continue;
      }
    }
    const text = reply.slice(placed.frame.start, placed.frame.end).trim();
    kept.push(text.length > frameCharacters
      ? { kind: rule.kind, text: text.slice(0, frameCharacters), cut: true }
      : { kind: rule.kind, text });
  }
  return kept.length > 0 ? kept : undefined;
}
