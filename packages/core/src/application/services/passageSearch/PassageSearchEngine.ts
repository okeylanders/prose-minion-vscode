/**
 * PassageSearchEngine — what a caller of Passage Search holds (ADR
 * 2026-11-20 D1, D2). It resolves a request's scopes to files, then asks
 * `PassageSearchService` to plan and run the model work.
 *
 * - **Callers own consent.** The engine asks the writer nothing and shows
 *   nothing. `plan` sends nothing to a model; only `run` does, and it runs
 *   exactly the plan it is given: the plan's texts, the plan's model.
 * - **No caller is named.** Every caller holds the same engine, and nothing
 *   here knows which one is asking.
 * - **Built once,** in `extension.ts`, and placed in `CoreServices`. Nothing
 *   else constructs it.
 * - **The organizing pass afterwards is the caller's explicit action**
 *   (D12a): `planOrganize(result)`, then `organize(result, organizePlan)`.
 *   A caller that never offers it never calls it.
 *
 * Logs carry counts and closed reasons only (D22).
 */

import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { passageSearchChangedFilesLine } from '@shared/utils/passageSearchWords';
import type { LogSink } from '@/platform';
import type {
  PassageSearchPlan,
  PassageSearchPlanOutcome,
  PassageSearchRefusal,
  PassageSearchResult,
  PassageSearchRunOptions
} from '@services/search/passage/PassageSearchContracts';
import type { PassageSearchOrganizePlan, PassageSearchOrganizePlanOutcome } from '@services/search/passage/PassageSearchOrganizer';
import { passageSearchRefusal } from '@services/search/passage/PassageSearchRefusals';
import type { PassageSearchService } from '@services/search/passage/PassageSearchService';
import { passageSearchRequestRefusal, type PassageSearchRequest } from '@/application/services/passageSearch/PassageSearchRequest';
import { mergePassageSearchRecovery, passageSearchRetry } from '@services/search/passage/PassageSearchRecovery';
import { projectScopeDisplayLabel, type ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';

export interface PassageSearchEngine {
  /** Resolve, read, chunk and price: the plan, or a refusal in host words. Sends nothing to a model. */
  plan(request: PassageSearchRequest): Promise<PassageSearchPlanOutcome>;
  /** Price only missing reads of a live result, after verifying their source in the current scopes. */
  planRetry(result: PassageSearchResult, request: PassageSearchRequest): Promise<PassageSearchPlanOutcome>;
  /** Run exactly `plan`. Stop is the caller's signal; what was found comes back either way. */
  run(plan: PassageSearchPlan, options?: PassageSearchRunOptions): Promise<PassageSearchResult>;
  /** Whether an organizing pass can be made at all. Read-only: it prices nothing and needs no key. */
  organizerAvailable(): boolean;
  /** Price an organizing pass over a result, exactly. Sends nothing to a model. */
  planOrganize(result: PassageSearchResult): Promise<PassageSearchOrganizePlanOutcome>;
  /** Make the pass the caller priced; the result comes back with its analysis, or as it was with why not. */
  organize(result: PassageSearchResult, plan: PassageSearchOrganizePlan, options?: Pick<PassageSearchRunOptions, 'signal'>): Promise<PassageSearchResult>;
}

/** The model work the engine asks for. */
export type PassageSearchModelWork = Pick<PassageSearchService, 'model' | 'plan' | 'run' | 'organizerAvailable' | 'planOrganize' | 'organize'>;

export class ProjectPassageSearchEngine implements PassageSearchEngine {
  constructor(
    private readonly scopeFiles: Pick<ProjectScopeFiles, 'editorNow' | 'resolve'>,
    private readonly service: PassageSearchModelWork,
    private readonly log: LogSink
  ) {}

  plan(request: PassageSearchRequest): Promise<PassageSearchPlanOutcome> {
    return this.price(request);
  }

  planRetry(result: PassageSearchResult, request: PassageSearchRequest): Promise<PassageSearchPlanOutcome> {
    const original = result.sourcePlan;
    if (!original || result.reads?.length !== original.chunks.length || !result.reads.some(read => read.outcome !== 'answered')) {
      return Promise.resolve(this.refused(passageSearchRefusal('nothing-to-retry'), request));
    }
    if (result.instances.length >= PROMPT_BUDGETS.passageSearch.instances) {
      return Promise.resolve(this.refused(passageSearchRefusal('instance-limit-reached'), request));
    }
    return this.price(request, { original, previous: result });
  }

  private async price(request: PassageSearchRequest, held?: { original: PassageSearchPlan; previous: PassageSearchResult }): Promise<PassageSearchPlanOutcome> {
    const malformed = passageSearchRequestRefusal(request);
    if (malformed) {
      return this.refused(malformed, request);
    }
    // Taken now, before anything is awaited: the editor the writer is in at the press, never one they have left.
    const editor = this.scopeFiles.editorNow();
    // Read once, before any file is listed or read: the plan is priced for this model and runs on it.
    const model = await this.service.model();
    if (!model) {
      return this.refused(passageSearchRefusal('no-key'), request);
    }
    const bounds = PROMPT_BUDGETS.passageSearch;
    const only = held && new Set(held.original.chunks.flatMap((chunk, index) =>
      held.previous.reads![index].outcome === 'answered' ? [] : [held.original.files[chunk.file].identity]));
    const resolved = only
      ? await this.scopeFiles.resolve(request.scopes, editor, bounds, only)
      : await this.scopeFiles.resolve(request.scopes, editor, bounds);
    if (resolved.kind === 'refused') {
      const { reason, count } = resolved.refusal;
      return this.refused(passageSearchRefusal(reason, count), request);
    }
    const retry = held && passageSearchRetry(held.original, held.previous, resolved.files,
      file => projectScopeDisplayLabel(file.displayPath, file.absolutePath));
    if (retry && retry.indices.length === 0) {
      const refusal = passageSearchRefusal('source-changed');
      const message = passageSearchChangedFilesLine(retry.changedFiles) ?? refusal.message;
      return this.refused({ ...refusal, message }, request);
    }
    if (resolved.files.length === 0) {
      return this.refused(passageSearchRefusal('no-files'), request);
    }
    return this.service.plan({
      model: held?.original.model ?? model,
      question: held?.original.question ?? request.question.trim(),
      organize: !retry && request.organize,
      ...(retry ? { retry } : {}),
      files: resolved.files,
      leftOut: resolved.leftOut
    });
  }

  async run(plan: PassageSearchPlan, options?: PassageSearchRunOptions): Promise<PassageSearchResult> {
    const result = await this.service.run(plan, options);
    if (plan.retry) {
      return mergePassageSearchRecovery(plan.retry, result);
    }
    return result.reads?.some(read => read.outcome !== 'answered') ? { ...result, sourcePlan: plan } : result;
  }

  organizerAvailable(): boolean {
    return this.service.organizerAvailable();
  }

  planOrganize(result: PassageSearchResult): Promise<PassageSearchOrganizePlanOutcome> {
    return this.service.planOrganize(result);
  }

  organize(result: PassageSearchResult, plan: PassageSearchOrganizePlan, options?: Pick<PassageSearchRunOptions, 'signal'>): Promise<PassageSearchResult> {
    return this.service.organize(result, plan, options);
  }

  private refused(refusal: PassageSearchRefusal, request: PassageSearchRequest): PassageSearchPlanOutcome {
    this.log.appendLine(`[PassageSearch] Plan refused (${refusal.reason}): ${request.scopes.length} scope(s).`);
    return { kind: 'refused', refusal };
  }
}
