/**
 * A reply's suggested next message, judged (ADR 2026-12-04, addendum
 * 2026-12-09, N1–N3). Pure: the tail extractor (`workshopReplyControls`)
 * finds the frames in its one pass and hands this the ones tagged
 * `<prose-minion-next-prompt>`, each with whether it stands at the tail.
 *
 * Each frame is judged on its own, in the order written:
 *
 * - suggestions must be on (`proseMinion.workshop.instructions.nextPrompt`, the optional instructions' `nextPrompt` entry,
 *   read with the reply): off, every frame is `off`;
 * - the run must be one that may carry it (N2): a pressed edit offer's
 *   answer, a search-results delivery and a tool sidecar may not
 *   (`wrong-run`);
 * - closed, not nested, exactly tagged, and at the tail, as every trailer is;
 * - its text (`\r\n` read as `\n`, trimmed) neither empty (`empty`) nor past
 *   `PROMPT_BUDGETS.workshopNextPrompt` (`oversized`): dropped, never cut;
 * - the first frame that passes holds the reply's one slot; a later one is
 *   `duplicate`.
 *
 * A log names reasons and counts, never the text (N12).
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import {
  workshopReplyTrailerStructureRejection,
  type WorkshopReplyTrailerFrame,
  type WorkshopReplyTrailerStructureRejection
} from '@/utils/workshopReplyTrailerFrames';

export const WORKSHOP_NEXT_PROMPT_TAG = 'prose-minion-next-prompt';

export const WORKSHOP_NEXT_PROMPT_REDACTION = '[next prompt removed]';

/** What retained history and the bubble hold when a reply was only a suggestion (N5). */
export const WORKSHOP_NEXT_PROMPT_ONLY_REPLY_LINE = 'Suggested a next message.';

export type WorkshopReplyNextPromptRejection =
  | WorkshopReplyTrailerStructureRejection
  | 'empty'
  | 'oversized'
  | 'duplicate'
  | 'off'
  | 'wrong-run';

export interface WorkshopReplyNextPromptControl {
  /** The suggestion kept, decoded and within bounds; at most one a reply. */
  readonly text?: string;
  /** One reason per frame dropped, in the order written. */
  readonly rejections: readonly WorkshopReplyNextPromptRejection[];
}

export interface WorkshopReplyNextPromptOptions {
  /** Whether suggestions are on now (N3). */
  readonly open: boolean;
  /** Whether this run may carry one (N2). */
  readonly allowedRun: boolean;
}

/** A frame's inside as the suggestion: line breaks read as `\n`, trimmed, nothing else changed. */
export function decodeWorkshopNextPrompt(inner: string): string {
  return inner.replace(/\r\n?/g, '\n').trim();
}

/** Whether a decoded suggestion is within `PROMPT_BUDGETS.workshopNextPrompt`; empty text is never within. */
export function isWorkshopNextPromptWithinBounds(text: string): boolean {
  const { characters, lines } = PROMPT_BUDGETS.workshopNextPrompt;
  return text.length > 0 && text.length <= characters && text.split('\n').length <= lines;
}

export function judgeWorkshopReplyNextPrompt(
  frames: ReadonlyArray<{ readonly frame: WorkshopReplyTrailerFrame; readonly atTail: boolean }>,
  options: WorkshopReplyNextPromptOptions
): WorkshopReplyNextPromptControl {
  const rejections: WorkshopReplyNextPromptRejection[] = [];
  let kept: string | undefined;
  for (const { frame, atTail } of frames) {
    const reason = rejectionOf(frame, atTail, options);
    if (reason) {
      rejections.push(reason);
      continue;
    }
    const text = decodeWorkshopNextPrompt(frame.inner ?? '');
    if (!text) {
      rejections.push('empty');
    } else if (!isWorkshopNextPromptWithinBounds(text)) {
      rejections.push('oversized');
    } else if (kept !== undefined) {
      rejections.push('duplicate');
    } else {
      kept = text;
    }
  }
  return kept === undefined ? { rejections } : { text: kept, rejections };
}

function rejectionOf(
  frame: WorkshopReplyTrailerFrame,
  atTail: boolean,
  options: WorkshopReplyNextPromptOptions
): WorkshopReplyNextPromptRejection | undefined {
  if (!options.open) {
    return 'off';
  }
  if (!options.allowedRun) {
    return 'wrong-run';
  }
  return workshopReplyTrailerStructureRejection(frame, atTail);
}

/**
 * What the webview may show of a stored suggestion (N6): control characters
 * but the line break removed, reserved frame markers encoded, and clipped to
 * the bounds again, as defense in depth for a file edited by hand. Model text
 * is untrusted; the webview treats this as display text only.
 */
export function workshopNextPromptForWebview(text: string): string | undefined {
  const { characters, lines } = PROMPT_BUDGETS.workshopNextPrompt;
  // eslint-disable-next-line no-control-regex -- removing control characters is the point.
  const cleaned = neutralizeReservedPersonaPromptDelimiters(text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, ''));
  const clipped = cleaned.split('\n').slice(0, lines).join('\n').slice(0, characters).trim();
  return clipped.length > 0 ? clipped : undefined;
}
