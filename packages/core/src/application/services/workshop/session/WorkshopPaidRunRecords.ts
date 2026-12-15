/** Common relative labels and writer-delivery references for paid Workshop cards. */
import type { WorkshopTurn } from '@messages';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { shapeError } from '../persistedValidation';

export function validPaidRunLabel(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 4096 && value.trim().length > 0
    && !/[<>\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value) && isSafeConfiguredResourcePath(value);
}

/** One writer message may carry several reports, each from a distinct earlier claim by its recipient. */
export function assertWorkshopPaidRunLinks(turns: readonly WorkshopTurn[]): void {
  const claims = new Set<string>();
  const pending = new Map<string, WorkshopTurn>();
  let reply: WorkshopTurn | undefined;
  for (let index = turns.length - 1; index >= 0; index--) {
    const turn = turns[index];
    if (turn.role === 'user') {
      if (reply && turn.artifact === 'persona_message' && turn.participant === 'writer' && !turn.widgetCommit
        && !turn.passageSearchResults && !turn.categorySearchResults && !turn.editOfferRequest && !turn.trailerRetryRequest
        && (reply.participant === 'host' ? !turn.personaId : turn.personaId === reply.personaId)) {
        pending.set(turn.id, reply);
      }
      reply = undefined;
    } else if (turn.role === 'assistant' && !turn.capability) {
      reply = turn.artifact === 'persona_message' ? turn : undefined;
    }
    const receipt = turn.reportBatch?.receipt;
    if (receipt) {
      if (claims.has(receipt.id)) { shapeError('reportBatch.receipt.id', 'a unique receipt'); }
      claims.add(receipt.id);
      if (receipt.deliveredWith !== undefined) {
        const answer = pending.get(receipt.deliveredWith);
        if (!answer || answer.personaId !== turn.personaId || answer.participant !== turn.participant) {
          shapeError('reportBatch.receipt.deliveredWith', 'a later writer message answered by the requesting persona');
        }
      }
    }
    const claim = turn.draftEditRun?.claim;
    if (!claim) {
      continue;
    }
    if (claims.has(claim.id)) {
      shapeError('draftEditRun.claim.id', 'a unique claim in the conversation');
    }
    claims.add(claim.id);
    const delivered = claim.result?.deliveredWith;
    if (delivered !== undefined) {
      const answer = pending.get(delivered);
      if (!answer || answer.personaId !== turn.personaId || answer.participant !== turn.participant) {
        shapeError('draftEditRun.claim.result.deliveredWith', 'a later writer message answered by the requesting persona');
      }
    }
  }
}
