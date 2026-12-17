/** One plan owns the exact file/tool calls. Only a quote and a terminal receipt cross the host boundary. */
import type { InferenceCharges } from '@messages';
import { addInferenceCharges, unknownInferenceCharges } from '@shared/utils/inferenceCharges';
import { createHash, randomUUID } from 'node:crypto';
import type {
  WorkshopExcerpt, WorkshopReportBatchCard, WorkshopReportBatchCounts, WorkshopReportBatchGap,
  WorkshopReportBatchPrice, WorkshopReportBatchReceipt, WorkshopToolId
} from '@messages';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { PreparedReportBatchCall } from '@services/analysis/ReportBatchCall';
import type { ProjectScopeFiles } from '../../projectScopes/ProjectScopeFiles';
import type { ProjectScope } from '../../projectScopes/ProjectScope';
import type { ReportCapture, SavedReports } from '../../savedReports/SavedReports';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { validPaidRunLabel } from '../session/WorkshopPaidRunRecords';

export interface ReportBatchPorts {
  files: Pick<ProjectScopeFiles, 'configuredFiles'>;
  assistant: Pick<AssistantToolService, 'prepareReportBatchCall'>;
  reports: Pick<SavedReports, 'batchPin' | 'batchSource' | 'completed' | 'workspaceVersion' | 'durability'>;
}

type Pair = { toolId: WorkshopToolId; label: string } & (
  | { call: PreparedReportBatchCall; capture: ReportCapture }
  | { skip: 'too-large' | 'failed' }
);
export interface ReportBatchPlan {
  readonly key: string;
  readonly quote: WorkshopReportBatchPrice;
  readonly pairs: readonly Pair[];
  readonly current: () => boolean;
  readonly authorized: () => boolean;
}

async function sources(card: WorkshopReportBatchCard, ports: ReportBatchPorts, excerpt?: WorkshopExcerpt) {
  const scopes: Extract<ProjectScope, { kind: 'group' | 'file' }>[] = [];
  const needsPin = card.scopes.some(scope => scope.kind === 'excerpt');
  const pin = needsPin && excerpt && card.excerptVersion === excerpt.version ? ports.reports.batchPin(excerpt) : undefined;
  if (needsPin && !pin) { throw new Error('pin-unavailable'); }
  for (const scope of card.scopes) {
    if (scope.kind === 'group') { scopes.push(scope); }
    if (scope.kind === 'file') { scopes.push({ kind: 'file', file: { group: scope.group, path: scope.path } }); }
  }
  const files = scopes.length ? await ports.files.configuredFiles(scopes) : [];
  if (pin && !files.some(file => file.identity === pin.identity)) { files.push(pin); }
  if (!files.length || files.length > PROMPT_BUDGETS.passageSearch.files) { throw new Error('file-count'); }
  return files.map(file => ({ ...file, pinned: file.identity === pin?.identity ? excerpt : undefined }));
}

export async function planReportBatch(
  ports: ReportBatchPorts, card: WorkshopReportBatchCard, getExcerpt: () => WorkshopExcerpt | undefined, signal: AbortSignal
): Promise<ReportBatchPlan> {
  const { reports, assistant } = ports;
  // Explicit Run has its own consent. Resolve deferred storage before capturing the workspace generation.
  const storage = reports.durability;
  const generation = reports.workspaceVersion;
  const current = () => !signal.aborted && generation === reports.workspaceVersion
    && (card.excerptVersion === undefined || getExcerpt()?.version === card.excerptVersion);
  const files: WorkshopReportBatchPrice['files'][number][] = [];
  const pairs: Pair[] = [];
  const systemPrompts = new Map<string, string>();
  const hash = createHash('sha256').update(JSON.stringify([card.toolIds, card.scopes, card.excerptVersion, generation, storage]));
  let calls = 0;
  let amount = 0;
  let priced = true;
  let model = '';
  for (const file of await sources(card, ports, getExcerpt())) {
    const { label } = file;
    if (!validPaidRunLabel(label) || !current()) { throw new Error('stale'); }
    const source = await reports.batchSource(file.file, file.pinned);
    const tooLarge: WorkshopToolId[] = [];
    const unavailable: WorkshopToolId[] = [];
    files.push({ label, tooLarge, unavailable });
    hash.update(JSON.stringify([file.identity, label, source === 'too-large' ? source : [source.address, source.provenance]]));
    for (const toolId of card.toolIds) {
      if (!current()) { throw new Error('stale'); }
      const call = source === 'too-large' ? source : await assistant.prepareReportBatchCall(toolId, source.text, label, signal, systemPrompts);
      if (typeof call === 'string' || source === 'too-large') {
        const large = call === 'too-large';
        (large ? tooLarge : unavailable).push(toolId);
        pairs.push({ label, toolId, skip: large ? 'too-large' : 'failed' });
        hash.update(JSON.stringify([toolId, call]));
        continue;
      }
      hash.update(JSON.stringify([toolId, call.model, call.usd, call.fingerprint]));
      calls++;
      priced = priced && call.usd !== undefined && Number.isFinite(call.usd) && call.usd >= 0 && (!model || model === call.model);
      model = call.model;
      amount += call.usd ?? 0;
      pairs.push({ label, toolId, call, capture: { toolId, origin: 'batch', address: source.address, provenance: source.provenance } });
    }
  }
  if (!current()) { throw new Error('stale'); }
  const ready = () => current() && pairs.every(pair => 'skip' in pair || pair.call.current());
  const runnable = calls && priced && Number.isFinite(amount) && ready();
  return {
    key: hash.digest('hex'), pairs, current: ready, authorized: current,
    quote: { files, calls, storage, model, ...(runnable && { usd: amount, planKey: randomUUID() }) }
  };
}

type MutableCounts = { -readonly [K in keyof WorkshopReportBatchCounts]: WorkshopReportBatchCounts[K] };
function counter(gap: WorkshopReportBatchGap) {
  return gap === 'save-failed' ? 'saveFailed' : gap === 'too-large' ? 'tooLarge' : gap;
}

/** Dispatch serially. A Stop cannot revoke a save the store has already accepted. */
export async function runReportBatch(
  ports: ReportBatchPorts, plan: ReportBatchPlan, signal: AbortSignal, owns: () => boolean,
  progress: (dispatched: number, saved: number) => void
): Promise<WorkshopReportBatchReceipt> {
  const counts = new Map<WorkshopToolId, MutableCounts>();
  const gaps: WorkshopReportBatchReceipt['gaps'][number][] = [];
  let stopped = false;
  let knownCostUsd = 0;
  let charges: InferenceCharges | undefined;
  let unknownCosts = 0;
  let dispatched = 0;
  let saved = 0;
  for (const pair of plan.pairs) {
    const { toolId, label } = pair;
    const row = counts.get(toolId) ?? { toolId, planned: 0, dispatched: 0, saved: 0, saveFailed: 0, tooLarge: 0, failed: 0, stopped: 0, unsent: 0 };
    counts.set(toolId, row);
    row.planned++;
    let gap: WorkshopReportBatchGap | undefined;
    if ('skip' in pair) {
      gap = pair.skip;
    } else if (stopped || signal.aborted || !owns() || !plan.authorized() || !pair.call.current()) {
      gap = 'unsent';
      stopped = true;
    } else {
      let sent = false;
      let cost: number | undefined;
      let called: InferenceCharges | undefined;
      try {
        const answer = await pair.call.send(signal, () => {
          if (sent || signal.aborted || !owns() || !plan.authorized()) { return false; }
          sent = true;
          dispatched++;
          row.dispatched++;
          // Notify after the synchronous handoff, including while the first reply is still outstanding.
          const admitted = dispatched;
          queueMicrotask(() => { if (owns()) { progress(admitted, saved); } });
          return true;
        });
        cost = answer.costUsd;
        called = answer.charges;
        if (!sent) { gap = 'unsent'; stopped = true; }
        else if (answer.status === 'stopped' || signal.aborted || !owns() || !plan.authorized()) { gap = 'stopped'; stopped = true; }
        else if (answer.status !== 'success' || !answer.result) { gap = 'failed'; }
        else {
          gap = 'save-failed';
          const stored = await ports.reports.completed(pair.capture, answer.result);
          if (stored?.kind === 'saved' || stored?.kind === 'session') {
            gap = undefined;
            row.saved++;
            saved++;
          }
        }
      } catch {
        gap ??= sent ? signal.aborted ? 'stopped' : 'failed' : 'unsent';
        if (!sent) { stopped = true; }
      }
      if (sent) {
        if (cost !== undefined && Number.isFinite(cost) && cost >= 0) { knownCostUsd += cost; }
        else { unknownCosts++; }
        // A sent call with no evidence may still have been billed: it counts as unknown, never zero (D6e).
        const part = called ?? (cost !== undefined && Number.isFinite(cost) && cost >= 0
          ? { calls: 1, openRouter: { usd: cost, unknownCalls: 0 } } : unknownInferenceCharges());
        charges = charges ? addInferenceCharges(charges, part) : part;
      }
      if (owns()) { progress(dispatched, saved); }
    }
    if (gap) {
      row[counter(gap)]++;
      gaps.push({ label, toolId, outcome: gap });
    }
  }
  return { id: randomUUID(), files: plan.quote.files.length, storage: plan.quote.storage, stopped: stopped || signal.aborted,
    byTool: [...counts.values()], gaps, knownCostUsd, unknownCosts, ...(charges && { charges }) };
}
