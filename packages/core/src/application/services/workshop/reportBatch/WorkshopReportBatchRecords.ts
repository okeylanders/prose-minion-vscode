/** Durable report requests contain no quote, prepared inputs, live handle or output body. */
import { inferenceChargesFault } from '@shared/utils/inferenceCharges';
import type { WorkshopPersonaId, WorkshopReportBatchCard, WorkshopReportBatchReceipt, WorkshopTurn } from '@messages';
import type { WorkshopCapabilityPrincipal } from '@shared/types/workshopCapabilities';
import { isWorkshopToolId, WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopSearchScopeKey } from '@/utils/workshopReplyPassageSearch';
import { validPaidRunLabel } from '../session/WorkshopPaidRunRecords';
import { assertWorkshopSearchScope } from '../passageSearch/WorkshopPassageSearchRecords';
import { boundedArrayAt, boundedStringAt, enumAt, exactObject, isNonNegativeInteger, isRecord, shapeError } from '../persistedValidation';

const limit = PROMPT_BUDGETS.passageSearch.files;
const names = ['save-failed', 'too-large', 'failed', 'stopped', 'unsent'] as const;

function count(n: unknown, at: string, max = limit) {
  if (!isNonNegativeInteger(n) || n > max) { shapeError(at, 'a bounded nonnegative count'); }
  return n;
}

export function assertReportBatchShape(turn: Record<string, unknown>, path: string): void {
  const at = path + '.reportBatch';
  const outcome = isRecord(turn.trailerOutcomes) && turn.trailerOutcomes.reportBatch;
  if ((isRecord(outcome) && outcome.cards === 1) !== (turn.reportBatch !== undefined)) { shapeError(at, 'a matching trailer outcome'); }
  if (turn.reportBatch === undefined) { return; }
  if (!turn.personaId || turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest') || turn.capability
    || (turn.artifact !== 'persona_message' && turn.artifact !== 'persona_synthesis')) { shapeError(at, 'a requesting persona'); }
  const card = exactObject(turn.reportBatch, at, ['toolIds', 'scopes'], ['cancelled', 'excerptVersion', 'receipt']);
  boundedArrayAt(card.toolIds, at, 1, WORKSHOP_TOOL_CATALOG.length, 'tools');
  if (!card.toolIds.every(isWorkshopToolId) || new Set(card.toolIds).size !== card.toolIds.length) { shapeError(at, 'distinct tools'); }
  boundedArrayAt(card.scopes, at, 1, PROMPT_BUDGETS.workshopPassageSearch.scopes, 'scopes');
  const scopes = new Set<string>();
  let pinned = false;
  for (const scope of card.scopes) {
    assertWorkshopSearchScope(scope, at);
    if (scope.kind === 'excerpt') { pinned = true; }
    scopes.add(workshopSearchScopeKey(scope));
  }
  if (scopes.size !== card.scopes.length || (pinned ? !isNonNegativeInteger(card.excerptVersion)
    || card.excerptVersion !== turn.excerptVersion : card.excerptVersion !== undefined)) { shapeError(at, 'distinct scopes and a matching pin'); }
  if (card.cancelled !== undefined && (card.cancelled !== true || card.receipt !== undefined)) { shapeError(at, 'a pre-run cancellation'); }
  if (card.receipt === undefined) { return; }
  const receipt = exactObject(card.receipt, at, ['id', 'files', 'storage', 'stopped', 'byTool', 'gaps', 'knownCostUsd', 'unknownCosts'],
    ['deliveredWith', 'consumed', 'charges']);
  // Who billed the sent calls (ADR 2026-11-29 addendum D6e): optional, exact, forward-only.
  if (receipt.charges !== undefined && inferenceChargesFault(receipt.charges) !== undefined) { shapeError(at, 'a sound charge summary'); }
  boundedStringAt(receipt.id, at, 256, false);
  enumAt(receipt.storage, at, ['project', 'session']);
  const files = count(receipt.files, at);
  if (!files || typeof receipt.stopped !== 'boolean' || typeof receipt.knownCostUsd !== 'number'
    || !Number.isFinite(receipt.knownCostUsd) || receipt.knownCostUsd < 0) { shapeError(at, 'a complete receipt and known subtotal'); }
  const tools = card.toolIds;
  boundedArrayAt(receipt.byTool, at, tools.length, tools.length, 'tool outcomes');
  boundedArrayAt(receipt.gaps, at, 0, files * tools.length, 'named gaps');
  const tally = new Map<string, number>();
  for (const value of receipt.gaps) {
    const gap = exactObject(value, at, ['label', 'toolId', 'outcome']);
    if (!validPaidRunLabel(gap.label) || !isWorkshopToolId(gap.toolId) || !tools.includes(gap.toolId)) { shapeError(at, 'an authorized gap'); }
    enumAt(gap.outcome, at, names);
    const key = gap.toolId + '/' + gap.outcome;
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  let dispatched = 0;
  let saved = 0;
  receipt.byTool.forEach((item, i) => {
    const row = exactObject(item, at, ['toolId', 'planned', 'dispatched', 'saved', 'saveFailed', 'tooLarge', 'failed', 'stopped', 'unsent']);
    const gaps = [row.saveFailed, row.tooLarge, row.failed, row.stopped, row.unsent].map(n => count(n, at));
    const successes = count(row.saved, at);
    const sent = count(row.dispatched, at);
    if (row.toolId !== tools[i] || row.planned !== files || successes + gaps.reduce((sum, n) => sum + n, 0) !== files
      || sent < successes + gaps[0] + gaps[3] || sent > files - gaps[1] - gaps[4]
      || (!receipt.stopped && (gaps[3] || gaps[4]))
      || gaps.some((n, j) => n !== (tally.get(tools[i] + '/' + names[j]) ?? 0))) { shapeError(at, 'conserved file and dispatch counts'); }
    dispatched += sent;
    saved += successes;
  });
  const unknown = count(receipt.unknownCosts, at, dispatched);
  if (unknown === dispatched && receipt.knownCostUsd !== 0) { shapeError(at, 'no unreported spend'); }
  if (receipt.deliveredWith !== undefined) { boundedStringAt(receipt.deliveredWith, at, 256, false); }
  if (receipt.consumed !== undefined && (receipt.consumed !== true || receipt.deliveredWith !== undefined)) { shapeError(at, 'a cut delivery'); }
  if (!saved && (receipt.deliveredWith || receipt.consumed)) { shapeError(at, 'no hint without saved reports'); }
}

function saved(receipt: WorkshopReportBatchReceipt) {
  return receipt.byTool.reduce((sum, row) => sum + row.saved, 0);
}

export function reportBatchEvent(card: WorkshopReportBatchCard): string {
  if (!card.receipt) { return card.cancelled ? 'Report batch cancelled.' : 'Requested a batch of reports.'; }
  const { receipt } = card;
  return 'Report batch' + (receipt.stopped ? ' stopped' : '') + ' · ' + saved(receipt) + ' saved · ' + receipt.gaps.length + ' gaps.';
}

export function pendingReportBatches(ledger: readonly WorkshopTurn[], reader: WorkshopCapabilityPrincipal, host: WorkshopPersonaId) {
  return ledger.flatMap(turn => {
    const receipt = turn.reportBatch?.receipt;
    return turn.participant === (reader.kind === 'host' ? 'host' : 'guest')
      && turn.personaId === (reader.kind === 'host' ? host : reader.personaId)
      && receipt && !receipt.deliveredWith && !receipt.consumed && saved(receipt)
      ? [{ turnId: turn.id, receiptId: receipt.id }] : [];
  });
}

/** Cutting the writer message removes the reference without making the hint due again. */
export function reportBatchWithin(turn: WorkshopTurn, kept: ReadonlySet<string>): WorkshopTurn {
  const card = turn.reportBatch;
  if (!card?.receipt?.deliveredWith || kept.has(card.receipt.deliveredWith)) { return turn; }
  const { deliveredWith: _cut, ...receipt } = card.receipt;
  return { ...turn, reportBatch: { ...card, receipt: { ...receipt, consumed: true } } };
}
