/**
 * A Try again's directive frame (ADR 2026-12-04 D5). Pure.
 *
 *   <workshop-trailer-retry note="…">
 *   Your last reply's passage-search request: 1 dropped (a group it named is not a context group).
 *   <dropped-request kind="passage-search">
 *   …the request as the persona wrote it, neutralized…
 *   </dropped-request>
 *   Nearest configured names: chapters, characters.
 *   A corrected request, checked by the host (…):
 *   <checked-correction kind="passage-search">
 *   …the helper's corrected request, refilled and checked by the host, neutralized…
 *   </checked-correction>
 *   What changed: …
 *   …the ask…
 *   </workshop-trailer-retry>
 *
 * - **Built from the ledger and the host's own checks,** never from anything
 *   the webview sent: the outcome lines are the persona's own
 *   (`workshopTrailerOutcomeLines`), the frames the reply's kept text (D4),
 *   the names host code found (D7), and a correction only when the
 *   production code accepted it (D8, H2).
 * - **Evidence, never instructions:** every quoted string has its reserved
 *   frame markers neutralized, so a quote can neither close this frame nor
 *   forge a trailer. The persona writes each request again itself (H3).
 * - **The persona-facing words live here,** beside the frame.
 */

import type { WorkshopDroppedTrailerFrame } from '@shared/types/messages/workshop/trailerWarning';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { WORKSHOP_PASSAGE_SEARCH_TAG } from '@/utils/workshopReplyPassageSearch';
import { WORKSHOP_CATEGORY_SEARCH_TAG } from '@/utils/workshopReplyCategorySearch';

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the warning's kebab-case kinds. */
/** The tags a checked correction may be written in: the kinds H2's check exists for. */
const CORRECTION_TAGS: Readonly<Partial<Record<WorkshopDroppedTrailerFrame['kind'], string>>> = Object.freeze({
  'passage-search': WORKSHOP_PASSAGE_SEARCH_TAG,
  'category-search': WORKSHOP_CATEGORY_SEARCH_TAG
});
/* eslint-enable @typescript-eslint/naming-convention */

/**
 * A checked correction, neutralized like any quote, with its own frame's two
 * markers written plainly so the persona can copy it. H2's check passed it as
 * exactly one frame of the kind, whose values hold no `<`, so those are the
 * only places the tag can stand.
 */
function quoteCorrection(kind: WorkshopDroppedTrailerFrame['kind'], text: string): string {
  const neutral = neutralizeReservedPersonaPromptDelimiters(text);
  const tag = CORRECTION_TAGS[kind];
  return tag ? neutral.split(`&lt;${tag}&gt;`).join(`<${tag}>`).split(`&lt;/${tag}&gt;`).join(`</${tag}>`) : neutral;
}

export const WORKSHOP_TRAILER_RETRY_TAG = 'workshop-trailer-retry';

const NOTE = 'From the host: the writer pressed Try again on your last reply. These requests in it did not go through.';

/** The writer-message slot of a Try again's message: the writer wrote nothing; the frame is the whole instruction. */
export const WORKSHOP_TRAILER_RETRY_MESSAGE =
  '(The writer pressed Try again on your earlier reply instead of writing a message. Follow the trailer retry frame above.)';

const ASK = 'Write the requests that did not go through again, each at the end of your reply in its documented form. '
  + 'Do not repeat a request already shown as a card. A reply of the requests alone is fine; prose is your choice.';

/** One kept frame with what the host found for it. */
export interface WorkshopTrailerRetryFramePart extends WorkshopDroppedTrailerFrame {
  /** Nearest configured names host code found (D7); empty or absent for none. */
  readonly names?: readonly string[];
  /** The helper's correction, refilled and accepted by the production code (D8). */
  readonly correction?: { readonly corrected: string; readonly whatChanged: string };
}

export interface WorkshopTrailerRetryFrameInput {
  /** The persona's own outcome lines for the reply pressed. */
  readonly lines: readonly string[];
  /** The kept frames, in reply order; empty when the reply kept none (a mixed reply of several cards). */
  readonly parts: readonly WorkshopTrailerRetryFramePart[];
}

export function buildWorkshopTrailerRetryFrame(input: WorkshopTrailerRetryFrameInput): string {
  const quote = (text: string): string => neutralizeReservedPersonaPromptDelimiters(text);
  const body = input.parts.flatMap((part) => [
    `<dropped-request kind="${part.kind}"${part.cut ? ' cut="true"' : ''}>`,
    quote(part.text),
    '</dropped-request>',
    ...(part.cut ? ['(Cut at the host\'s bound: the request was longer than this.)'] : []),
    ...(part.names && part.names.length > 0 ? [`Nearest configured names: ${part.names.map(quote).join(', ')}.`] : []),
    ...(part.correction
      ? [
        'A corrected request, checked by the host (send it yourself if it is what you meant; the host sends nothing):',
        `<checked-correction kind="${part.kind}">`,
        quoteCorrection(part.kind, part.correction.corrected),
        '</checked-correction>',
        `What changed: ${quote(part.correction.whatChanged)}`
      ]
      : [])
  ]);
  return [`<${WORKSHOP_TRAILER_RETRY_TAG} note="${NOTE}">`, ...input.lines, ...body, ASK, `</${WORKSHOP_TRAILER_RETRY_TAG}>`].join('\n');
}
