import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { CadenceSnapshots, CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import type { CadenceListenReading, CadenceListenEstimateRefusal, CadenceListenFailure, CadenceListenSectionDiagnostics } from '@messages/cadenceListen';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import type { AgentRunEngine } from '@orchestration/AgentRunEngine';
import type { AgentRunOptions } from '@orchestration/AgentRunContracts';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { estimateRequestTokens, measureContextWindow } from '@orchestration/RequestContextPreflight';
import { getModelRunTokenLimits, getModelRunPricing } from '@providers/ModelRunCapabilities';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import type { PassageSearchPriceSource, PassageSearchCompletion } from '@services/search/passage/PassageSearchPrices';
import type { PromptLoader } from '@/tools/shared/prompts';
import { buildCadenceListenRequest, loadCadenceListenPrompt } from './cadenceListenPrompt';
import { decodeCadenceListenReply } from './CadenceListenReplyCodec';

export interface CadenceListenPlan {
  readonly planKey: string;
  readonly model: string;
  readonly snapshotId: string;
  readonly estimatedOutputTokens: number;
  readonly usd?: number;
}

export type CadenceListenEstimate =
  | { readonly status: 'ready'; readonly plan: CadenceListenPlan }
  | { readonly status: 'refused'; readonly reason: CadenceListenEstimateRefusal };

export type CadenceListenResult =
  | { readonly status: 'read'; readonly reading: CadenceListenReading }
  | ({ readonly status: 'failed'; readonly reason: CadenceListenFailure } & CadenceListenSectionDiagnostics)
  | { readonly status: 'priceChanged' | 'stopped' };

type Manager = Pick<AIResourceManager, 'ensureInitialized' | 'getEngine' | 'cachedRunPreferences'>;
type Snapshots = Pick<CadenceSnapshots, 'lookup' | 'isCurrentPronunciation' | 'measureSuggestedLine'>;
type Price = ReturnType<typeof getModelRunPricing>;

interface Held {
  readonly record: CadenceSnapshotRecord;
  readonly engine: AgentRunEngine;
  readonly lifetime: AbortSignal;
  readonly systemMessage: string;
  readonly userMessage: string;
  readonly completion: PassageSearchCompletion;
  readonly options: AgentRunOptions;
  readonly price: Price;
  readonly limits: ReturnType<typeof modelLimits>;
}

const bounds = PROMPT_BUDGETS.cadence.listen;
const refused = (reason: CadenceListenEstimateRefusal): CadenceListenEstimate => ({ status: 'refused', reason });

function completionOf(options: PassageSearchCompletion): PassageSearchCompletion {
  return { serviceTier: options.serviceTier, requestedServiceTier: options.requestedServiceTier,
    reasoning: options.reasoning && { ...options.reasoning } };
}

function modelLimits(model: string, completion: PassageSearchCompletion) {
  return {
    ...getModelRunTokenLimits(model, completion.serviceTier),
    mandatoryReasoning: OpenRouterModels.getCachedAlwaysReasons(model) === true
  };
}

/** OpenRouter counts reasoning and visible output against the same max_tokens. Keep the
 * writer's effort on the wire. These reserves are planning allowances, not provider guarantees. */
function reasoningReserve(reasoning: PassageSearchCompletion['reasoning'], mandatory: boolean): number {
  const { light, standard, deep } = PROMPT_BUDGETS.reasoning;
  if (!reasoning) { return mandatory ? standard : 0; }
  if ('maxTokens' in reasoning) { return reasoning.maxTokens; }
  switch (reasoning.effort) {
    case 'none': return 0;
    case 'minimal': case 'low': return light;
    case 'medium': return standard;
    default: return deep;
  }
}

/** A route holds its one preview. Dropping a plan releases its passage and model request;
 * accepting a plan consumes that approval synchronously, even if the request later fails. */
export class CadenceListenService {
  private readonly plans = new WeakMap<CadenceListenPlan, Held>();

  constructor(
    private readonly snapshots: Snapshots,
    private readonly manager: Manager,
    private readonly prompts: Pick<PromptLoader, 'loadPrompts'>,
    private readonly prices: PassageSearchPriceSource,
    private readonly currentPrice = getModelRunPricing
  ) {}

  async plan(snapshotId: string): Promise<CadenceListenEstimate> {
    const record = this.snapshots.lookup(snapshotId);
    if (!record) { return refused('expired'); }
    if (record.source.words > bounds.passageWords) { return refused('tooLong'); }
    if (!this.snapshots.isCurrentPronunciation(snapshotId)) { return refused('pronunciationsChanged'); }
    try {
      await this.manager.ensureInitialized();
      const engine = this.manager.getEngine('cadence');
      if (!engine?.isProviderAvailable()) { return refused('noKey'); }
      const model = engine.getModel();
      const lifetime = engine.providerDetached;
      const [systemMessage, facts] = await Promise.all([loadCadenceListenPrompt(this.prompts), this.prices.facts(model)]);
      if (this.snapshots.lookup(snapshotId) !== record) { return refused('expired'); }
      if (!this.snapshots.isCurrentPronunciation(snapshotId)) { return refused('pronunciationsChanged'); }
      const currentEngine = this.manager.getEngine('cadence');
      if (!currentEngine?.isProviderAvailable()) { return refused('noKey'); }
      if (lifetime.aborted || currentEngine !== engine || model !== engine.getModel()) { return refused('unavailable'); }
      const completion = completionOf(facts.completion ?? this.manager.cachedRunPreferences('cadence', model));
      const limits = modelLimits(model, completion);
      const price = facts.pricing && { ...facts.pricing };
      const userMessage = buildCadenceListenRequest(record);
      const messages = [{ role: 'system', content: systemMessage }, { role: 'user', content: userMessage }] as const;
      const context = Math.min(limits.context ?? Infinity, facts.contextLength ?? Infinity);
      const window = Number.isFinite(context) ? measureContextWindow(messages, context, 0) : undefined;
      const inputTokens = window?.requestTokens ?? estimateRequestTokens(messages);
      const requested = completion.reasoning;
      // The manager normally filters this combination. A mandatory reasoner cannot honor
      // 'none', even if stale endpoint preferences still contain it.
      const reasoning = limits.mandatoryReasoning && requested && 'effort' in requested && requested.effort === 'none'
        ? undefined : requested;
      if (reasoning && 'maxTokens' in reasoning && (!Number.isSafeInteger(reasoning.maxTokens) || reasoning.maxTokens <= 0)) {
        return refused('modelLimit');
      }
      const thinking = reasoningReserve(reasoning, limits.mandatoryReasoning);
      const maxTokens = Math.min(bounds.outputTokens + Math.min(thinking, PROMPT_BUDGETS.reasoning.deep),
        limits.output ?? Infinity, window?.freeInputTokens ?? Infinity);
      // An explicit numeric budget must fit as requested. Effort settings are adaptive, so
      // even a smaller model may still produce a useful short reading.
      const explicitThinking = reasoning && 'maxTokens' in reasoning ? thinking : 0;
      if (maxTokens - explicitThinking < bounds.minimumReplyTokens) { return refused('modelLimit'); }
      const options = { ...completion, model, maxTokens, reasoning };
      const rates = bounds.estimate;
      const typicalReply = Math.min(rates.maxTokens,
        rates.baseTokens + rates.perWord * record.source.words + rates.perSentence * record.sentences.length);
      const estimatedOutputTokens = Math.min(maxTokens, typicalReply + Math.round(thinking / 2));
      const usd = price && (inputTokens * price.promptUsdPerToken + estimatedOutputTokens * price.completionUsdPerToken);
      const plan = Object.freeze({ model, snapshotId, estimatedOutputTokens, planKey: randomUUID(), ...(usd !== undefined ? { usd } : {}) });
      this.plans.set(plan, { record, engine, lifetime, systemMessage, userMessage, options, completion, price, limits });
      return { status: 'ready', plan };
    } catch {
      return refused('unavailable');
    }
  }

  async run(plan: CadenceListenPlan, signal: AbortSignal, stillCurrent: () => boolean): Promise<CadenceListenResult> {
    const held = this.plans.get(plan);
    if (!held) { return { status: 'priceChanged' }; }
    this.plans.delete(plan);
    const retired = () => held.lifetime.aborted || !held.engine.isProviderAvailable() || this.manager.getEngine('cadence') !== held.engine;
    const interrupted = (): CadenceListenResult | undefined => {
      if (retired()) { return { status: 'failed', reason: 'keyChanged' }; }
      if (signal.aborted) { return { status: 'stopped' }; }
      if (!stillCurrent() || this.snapshots.lookup(plan.snapshotId) !== held.record) { return { status: 'failed', reason: 'expired' }; }
      return undefined;
    };
    const approved = (): boolean => {
      try {
        return !interrupted() && plan.model === held.engine.getModel()
          && this.snapshots.isCurrentPronunciation(plan.snapshotId)
          && isDeepStrictEqual(held.completion, completionOf(this.manager.cachedRunPreferences('cadence', plan.model)))
          && isDeepStrictEqual(held.price, this.currentPrice(plan.model, held.completion.serviceTier))
          && isDeepStrictEqual(held.limits, modelLimits(plan.model, held.completion));
      } catch {
        return false;
      }
    };
    const controller = new AbortController();
    const abort = () => controller.abort();
    let dispatched = false;
    let approvalChanged = false;
    let failure: CadenceListenFailure = 'provider';
    try {
      if (signal.aborted) { return { status: 'stopped' }; }
      if (!approved()) { return { status: 'priceChanged' }; }
      signal.addEventListener('abort', abort);
      held.lifetime.addEventListener('abort', abort);
      const reply = await held.engine.runInitial({
        toolName: 'cadence-listen', systemMessage: held.systemMessage, userMessage: held.userMessage,
        policy: AGENT_RUN_POLICIES.cadenceListen,
        options: { ...held.options, signal: controller.signal, admitProviderRequest: tier => {
          if (dispatched) {
            if (tier === 'standard' && (held.options.serviceTier === 'fast' || held.options.serviceTier === 'economy')) {
              failure = 'tierFallback';
            }
            return false;
          }
          if (!approved()) { approvalChanged = true; return false; }
          dispatched = true;
          return true;
        } }
      });
      const ended = interrupted();
      if (ended) { return ended; }
      if (reply.cancelled) { return { status: 'stopped' }; }
      if (reply.finishReason === 'provider-interrupted') { return { status: 'failed', reason: 'provider' }; }
      const content = reply.rawContent ?? reply.content;
      const cutOff = reply.finishReason === 'length';
      if (cutOff && !content.trim() && (reply.reasoningTokens ?? 0) > 0) {
        return { status: 'failed', reason: 'reasoningCutoff' };
      }
      const decoded = await decodeCadenceListenReply(content, cutOff, held.record,
        async text => interrupted() ? undefined : this.snapshots.measureSuggestedLine(plan.snapshotId, text));
      const afterDecode = interrupted();
      if (afterDecode) { return afterDecode; }
      const diagnostics: CadenceListenSectionDiagnostics = decoded.droppedSections
        ? { droppedSections: decoded.droppedSections, sectionOmissions: decoded.sectionOmissions } : {};
      if (decoded.status === 'failed') { return { status: 'failed', reason: decoded.reason, ...diagnostics }; }
      const { claims, cutoff, completeClaims, ignoredFields, dropped } = decoded;
      return { status: 'read', reading: { model: plan.model, textIdentity: held.record.textIdentity,
        measurementIdentity: held.record.measurementIdentity, sections: decoded.sections, ...diagnostics, claims, cutoff, completeClaims, ignoredFields, dropped } };
    } catch {
      const ended = interrupted();
      if (ended?.status === 'stopped') { return ended; }
      if (approvalChanged || (!dispatched && ended)) { return { status: 'priceChanged' }; }
      return ended ?? { status: 'failed', reason: failure };
    } finally {
      signal.removeEventListener('abort', abort);
      held.lifetime.removeEventListener('abort', abort);
    }
  }
}
