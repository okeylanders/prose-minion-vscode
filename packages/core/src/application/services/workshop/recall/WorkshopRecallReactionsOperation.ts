/**
 * `transcript.reactions` for one persona turn (ADR 2026-12-04 D11): the
 * service's reacted messages, rendered, with what the card records.
 *
 * - **Who asks.** The turn's owner is the reader: the open room's rows are
 *   the reacted messages on turns it could see.
 * - **Bounds.** A list holds at most `reactionCharacters`, and at most half
 *   the room the window has left, by the preflight's own estimate, never
 *   below the renderer's minimum. A call the window cannot hold is refused
 *   before the service is asked, or after measuring, and says why. So is a
 *   list whose first message does not fit: it would show nothing and could
 *   not move on (PR #411 re-review).
 * - **Publication.** A result the service stamped withheld carries the stamp
 *   (WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD) and the turn ids; the room's
 *   audience policy reads it and never publishes the card.
 */

import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD,
  type WorkshopCapabilityResult
} from '@shared/types/workshopCapabilities';
import type { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import {
  renderWorkshopRecallReactions,
  WORKSHOP_RECALL_MINIMUM_REACTION_CHARACTERS
} from '@/application/services/workshop/recall/WorkshopRecallReactionList';
import type { WorkshopRecallReactionsListed } from '@/application/services/workshop/recall/WorkshopRecallReactionQuery';
import { recallUnavailable } from '@/application/services/workshop/recall/WorkshopRecallCopy';
import { workshopTranscriptRecallRequestSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRequestCopy';
import {
  fitWorkshopReadToWindow,
  workshopReadEvidenceTokens,
  WorkshopMeasuredRead,
  WorkshopReadWindowFit
} from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import {
  recallFailedResult,
  recallNumber as count,
  recallRejectedResult,
  throwIfRecallTurnAborted,
  WorkshopRecallOperationContext,
  WorkshopRecallOperationOutcome,
  WorkshopRecallRequestOf
} from '@/application/services/workshop/recall/WorkshopRecallOperationResults';

type ReactionsRequest = WorkshopRecallRequestOf<'transcript.reactions'>;

export async function runWorkshopRecallReactions(
  recall: Pick<WorkshopTranscriptRecallService, 'reactions'>,
  context: WorkshopRecallOperationContext,
  request: ReactionsRequest,
  window?: CapabilityContextWindow
): Promise<WorkshopRecallOperationOutcome> {
  const minimum = WORKSHOP_RECALL_MINIMUM_REACTION_CHARACTERS;
  const cap = PROMPT_BUDGETS.workshopTranscriptRecall.reactionCharacters;
  const half = window ? Math.floor(window.freeInputTokens / 2) : undefined;
  const first = half === undefined ? cap : Math.min(cap, half * PROMPT_BUDGETS.inferenceContext.bytesPerToken);
  if (first < minimum) {
    return { result: tooSmall(context, request, minimum, first) };
  }
  const { capability: _capability, ...asked } = request;
  const owner = context.turn.owner;
  const result = await recall.reactions(asked, owner, context.turn.signal);
  throwIfRecallTurnAborted(context.turn.signal);
  if (!result.available) {
    return { result: recallFailedResult(request, recallUnavailable(result), { outcome: 'unavailable', unavailableReason: result.reason }) };
  }
  const sourcesOf = new Map<WorkshopCapabilityResult, WorkshopRecallOperationOutcome['sources']>();
  const render = (characters: number): WorkshopMeasuredRead => {
    const recorded = listOutcome(request, result, characters, context.now());
    sourcesOf.set(recorded.result, recorded.sources);
    return { size: characters, outcome: recorded.result, tokens: half === undefined ? 0 : workshopReadEvidenceTokens(recorded.result) };
  };
  const fitted: WorkshopReadWindowFit = half === undefined
    ? { fit: render(first), renders: 1 }
    : fitWorkshopReadToWindow(render, first, half, minimum);
  if (!fitted.fit) {
    return { result: tooSmall(context, request, minimum, 0) };
  }
  const outcome = fitted.fit.outcome;
  if (result.rows.length > 0 && (outcome.metadata?.shown as readonly unknown[] | undefined)?.length === 0) {
    return { result: tooSmall(context, request, minimum, fitted.fit.size, 'its first message') };
  }
  context.log(`reactions limit=${fitted.fit.size} characters=${outcome.content!.length}` +
    (half === undefined ? ' window=unknown' : ` tokens=${fitted.fit.tokens} halfWindow=${half} renders=${fitted.renders}`) +
    (result.withheld ? ` withheld=${result.withheld.reason} turns=${result.withheld.turnIds.length}` : ''));
  return { result: outcome, sources: sourcesOf.get(outcome) };
}

function listOutcome(
  request: ReactionsRequest,
  result: WorkshopRecallReactionsListed,
  characters: number,
  now: number
): WorkshopRecallOperationOutcome {
  const rendered = renderWorkshopRecallReactions(result, { now, characters });
  const { bounds } = result;
  const outcome: WorkshopCapabilityResult = {
    capability: request.capability,
    status: 'success',
    requestSummary: workshopTranscriptRecallRequestSummary(request),
    content: rendered.content,
    metadata: {
      outcome: 'reactions',
      scope: result.scope,
      start: result.start,
      ...(rendered.next !== undefined ? { next: rendered.next } : {}),
      total: result.total,
      openRoom: bounds.openRoom,
      sessionCount: bounds.sessionsScanned,
      shown: rendered.shown,
      notShownForSpace: rendered.notShownForSpace,
      truncated: rendered.notShownForSpace > 0 || bounds.notScannedBySessionLimit > 0 ||
        bounds.notScannedByByteBudget > 0 || bounds.listingTruncated,
      ...(result.withheld
        ? { [WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD]: result.withheld.reason, withheldTurns: [...result.withheld.turnIds] }
        : {}),
      characters: rendered.content.length
    }
  };
  return rendered.shown.length > 0
    ? { result: outcome, sources: [{ kind: 'transcript', label: 'Reactions', sizeChars: rendered.content.length }] }
    : { result: outcome };
}

function tooSmall(
  context: WorkshopRecallOperationContext,
  request: ReactionsRequest,
  minimum: number,
  left: number,
  what?: string
): WorkshopCapabilityResult {
  const need = what
    ? `This reaction call could not fit ${what} in about ${count(left)} characters, half the room left in your context window.`
    : `This reaction call needs at least ${count(minimum)} characters, but half the room left in your context window ` +
      `holds only about ${count(left)}.`;
  return recallRejectedResult(
    context,
    request,
    'recall-context-window',
    `${need} Answer from what you have, and tell the writer you could not list the reactions.`,
    { charactersLeft: left, minimumCharacters: minimum }
  );
}
