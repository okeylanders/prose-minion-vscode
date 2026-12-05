/**
 * `transcript.reactions`' fields (ADR 2026-12-04 D11), read from a call the
 * capability XML codec already parsed. Its own module so the recall codec only
 * routes to it.
 *
 * - `<scope>`: `current`, `saved` or `all` (the default).
 * - `<reaction>`: repeats, 1 to `reactionFilters`, each a registry id or its
 *   name, in any case; never a glyph. Distinct.
 * - `<by>`: `writer` or `persona`.
 * - `<start>`: the 1-based position of the first message to show, read by
 *   the shared paging parser (digits only, no ceiling).
 *
 * Nothing else is allowed, and no field may be empty.
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_REACTIONS, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import {
  WORKSHOP_RECALL_BOOKMARK_SCOPES,
  WORKSHOP_RECALL_REACTORS,
  type WorkshopTranscriptReactionsRequest
} from '@shared/types/workshopCapabilities';
import { workshopCapabilityPage } from '@/application/services/workshop/WorkshopCapabilityPaging';
import type { WorkshopCapabilityRejectionReason } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import type { WorkshopCapabilityXmlCall } from '@/application/services/workshop/WorkshopCapabilityXmlDocument';
import type { WorkshopTranscriptRecallInspection } from '@/application/services/workshop/WorkshopTranscriptRecallXmlCodec';

const ALLOWED: readonly string[] = ['scope', 'reaction', 'by', 'start'];

export function inspectWorkshopTranscriptReactionsCall(
  call: Pick<WorkshopCapabilityXmlCall, 'fields' | 'elements'>
): WorkshopTranscriptRecallInspection {
  const refuse = (reason: WorkshopCapabilityRejectionReason, field: string): WorkshopTranscriptRecallInspection =>
    ({ kind: 'invalid', reason, operation: 'transcript.reactions', field });
  const unexpected = call.elements.find((element) => !ALLOWED.includes(element.name));
  if (unexpected) {
    return refuse('unexpected-field', unexpected.name);
  }
  const empty = call.elements.find((element) => element.value.trim().length === 0);
  if (empty) {
    return refuse('empty-field', empty.name);
  }
  const request: WorkshopTranscriptReactionsRequest = { capability: 'transcript.reactions' };
  const scope = call.fields.get('scope');
  if (scope !== undefined) {
    const found = WORKSHOP_RECALL_BOOKMARK_SCOPES.find((candidate) => candidate === scope.trim().toLowerCase());
    if (!found) {
      return refuse('invalid-scope', 'scope');
    }
    request.scope = found;
  }
  const named = call.elements.filter((element) => element.name === 'reaction').map((element) => element.value);
  if (named.length > PROMPT_BUDGETS.workshopTranscriptRecall.reactionFilters) {
    return refuse('too-many-reactions', 'reaction');
  }
  const reactions: WorkshopReactionId[] = [];
  for (const value of named) {
    const id = workshopReactionNamed(value);
    if (id === undefined) {
      return refuse('unknown-reaction', 'reaction');
    }
    if (reactions.includes(id)) {
      return refuse('duplicate-reaction', 'reaction');
    }
    reactions.push(id);
  }
  if (reactions.length > 0) {
    request.reactions = reactions;
  }
  const by = call.fields.get('by');
  if (by !== undefined) {
    const found = WORKSHOP_RECALL_REACTORS.find((candidate) => candidate === by.trim().toLowerCase());
    if (!found) {
      return refuse('invalid-reactor', 'by');
    }
    request.by = found;
  }
  const start = call.fields.get('start');
  if (start !== undefined) {
    const parsed = workshopCapabilityPage(start);
    if (parsed.kind === 'invalid') {
      return refuse('invalid-start', 'start');
    }
    request.start = parsed.page;
  }
  return { kind: 'request', request };
}

/** A registry id, or a reaction's own name ("thumbs up"), in any case and spacing; never a glyph. */
export function workshopReactionNamed(value: string): WorkshopReactionId | undefined {
  const wanted = value.replace(/\s+/g, ' ').trim().toLowerCase();
  return WORKSHOP_REACTIONS.find((reaction) => reaction.id === wanted || reaction.label.toLowerCase() === wanted)?.id;
}
