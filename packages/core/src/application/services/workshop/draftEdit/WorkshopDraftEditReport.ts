/** Only fixed words and counts cross from a run to its durable outcome and the requesting persona. */
import type { WorkshopDraftEditCard, WorkshopDraftEditResult, WorkshopPersonaId, WorkshopTurn } from '@messages';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import type { DraftEditRunResult, DraftEditRunRefusal } from '@/application/services/DraftEditRunStarter';
import { describeCraftFlagsOutcome } from '@/application/services/draftEdit/craftFlagsSummary';
import { describeDraftEditOutcome } from '@/application/services/draftEdit/draftEditSummary';

export function draftEditRefusal(card: WorkshopDraftEditCard, refusal: DraftEditRunRefusal): string {
  switch (refusal.kind) {
    case 'no-categories':
      return refusal.excluded ? `None of the ${refusal.excluded} requested categories are enabled.` : 'Enable a Craft Flags category in Settings.';
    case 'selection-changed':
      return 'The selection has changed. Pin it again to run on those lines.';
    case 'unsupported':
      return 'Draft Edit reads Markdown and plain text files.';
    case 'price-unavailable':
      return 'A price is unavailable. Try estimating again.';
    case 'unavailable':
    case 'withdrawn':
      return 'The file is no longer available for this request.';
    case 'changed':
      return 'The file or price changed. Estimate again before you run.';
    case 'too-long':
      return describeCraftFlagsOutcome(refusal, card.label).message;
    case 'reasoning-required':
      return describeDraftEditOutcome(refusal, card.label).message;
    default:
      return card.pass === 'proofread'
        ? describeDraftEditOutcome(refusal, card.label).message
        : describeCraftFlagsOutcome(refusal, card.label).message;
  }
}

export function draftEditReport(run: Extract<DraftEditRunResult, { kind: 'ran' }>, excluded: number): WorkshopDraftEditResult {
  const outcome = run.outcome;
  const costUsd = 'usage' in outcome ? outcome.usage?.costUsd : undefined;
  const charges = 'charges' in outcome ? outcome.charges : undefined;
  const cost = {
    ...(costUsd !== undefined && Number.isFinite(costUsd) && costUsd >= 0 && { costUsd }),
    ...(charges && { charges })
  };
  if (outcome.kind === 'closed' || outcome.kind === 'cancelled') {
    return { kind: outcome.kind, ...cost };
  }
  if (outcome.kind !== 'completed') {
    return { kind: 'failed', ...cost };
  }
  const rejected = 'rejectedChunks' in outcome ? outcome.rejectedChunks : outcome.rejectedCalls;
  return {
    kind: 'completed', flagged: outcome.flagged, byCategory: { ...outcome.byCategory },
    dropped: Object.values(outcome.dropped).reduce((sum, value) => sum + value, 0),
    rejected: rejected.saved + rejected.unsaved, excluded, ...cost,
    ...(outcome.interrupted ? { interrupted: outcome.interrupted.cause } : {})
  };
}

/** Shared by transcript and the next writer message. Never include a provider's error or flag text. */
export function draftEditEvent(card: WorkshopDraftEditCard): string {
  const name = card.pass === 'proofread' ? 'Proofread' : 'Craft Flags';
  const label = JSON.stringify(card.label);
  const result = card.claim?.result;
  if (card.cancelled) {
    return `${name} on ${label} was cancelled before Run.`;
  }
  if (!result) {
    return card.claim ? `${name} on ${label} has an unknown outcome.` : `Requested ${name} on ${label}.`;
  }
  if (result.kind !== 'completed') {
    const reason = result.kind === 'closed' ? 'ended when the document closed' : result.kind === 'cancelled' ? 'stopped' : 'failed';
    return `${name} on ${label} ${reason}.`;
  }
  const parts = [
    `${result.flagged} ${result.flagged === 1 ? 'flag' : 'flags'}`,
    ...Object.entries(result.byCategory).map(([category, count]) => `${category} ${count}`),
    `${result.dropped} dropped`,
    ...(result.rejected ? [`${result.rejected} unreadable replies`] : []),
    ...(result.excluded ? [`${result.excluded} categories excluded`] : []),
    ...(result.interrupted ? ['interrupted'] : [])
  ];
  return `${name} on ${label} · ${parts.join(' · ')}.`;
}

export function pendingDraftEditReports(
  ledger: readonly WorkshopTurn[], reader: WorkshopCapabilityPrincipal, host: WorkshopPersonaId
) {
  const participant = reader.kind === 'host' ? 'host' : 'guest';
  const personaId = reader.kind === 'host' ? host : reader.personaId;
  return ledger.flatMap(turn => {
    const card = turn.draftEditRun;
    return turn.participant === participant && turn.personaId === personaId && card?.claim?.result && !card.claim.result.deliveredWith
      ? [{ turnId: turn.id, claimId: card.claim.id, line: `${draftEditEvent(card)} Use problems.read to inspect current flags.` }]
      : [];
  });
}
