/** One complete, preflighted Assistant request. No conversation, guide round or automatic retry. */
import type { InferenceCharges } from '@messages';
import { executionCharges } from '@orchestration/ExecutionCharges';
import { createHash } from 'node:crypto';
import type { WorkshopToolId } from '@messages';
import type { DialogueMicrobeatAssistant } from '@/tools/assist/dialogueMicrobeatAssistant';
import type { ProseAssistant } from '@/tools/assist/proseAssistant';
import type { WritingToolsAssistant } from '@/tools/assist/writingToolsAssistant';
import { AnalysisResultFactory, type AnalysisResult } from '@/domain/models/AnalysisResult';
import { countWords } from '@/utils/textUtils';
import { typicalThinkingTokens } from '@orchestration/ReasoningRequest';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import { inferenceCallsFromError, type AgentRunEngine } from '@orchestration/AgentRunEngine';
import type { ExecutionResult } from '@orchestration/AgentRunContracts';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { exceedsContextWindow, measureContextWindow } from '@orchestration/RequestContextPreflight';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { getModelRunPricing, getModelRunTokenLimits } from '@providers/ModelRunCapabilities';
import type { ToolOptionsProvider } from '../shared/ToolOptionsProvider';
import type { ScansionReports } from './scansion/ScansionReports';

export interface ReportBatchCallResult {
  readonly status: 'success' | 'failed' | 'stopped';
  readonly result?: AnalysisResult;
  readonly costUsd?: number;
  /** Who billed the call (#88; ADR 2026-11-29 addendum D6e), summed into the receipt. */
  readonly charges?: InferenceCharges;
}
export interface PreparedReportBatchCall {
  readonly model: string;
  readonly fingerprint: string;
  readonly usd?: number;
  readonly current: () => boolean;
  readonly send: (signal: AbortSignal, admit: () => boolean) => Promise<ReportBatchCallResult>;
}

interface Ports {
  manager: AIResourceManager;
  engine?: AgentRunEngine;
  dialogue?: DialogueMicrobeatAssistant;
  writing?: WritingToolsAssistant;
  prose?: ProseAssistant;
  options: ToolOptionsProvider;
  scansion?: ScansionReports;
}

const valid = (n: number | undefined): n is number => n !== undefined && Number.isFinite(n) && n >= 0;

function charge(calls?: ExecutionResult['inferenceCalls'] | ReturnType<typeof inferenceCallsFromError>, usage?: ExecutionResult['usage']) {
  const amount = calls?.length ? calls[0].billedCostUsd : usage?.isEstimate ? undefined : usage?.costUsd;
  const charges = calls?.length || usage ? executionCharges([{ inferenceCalls: calls ? [...calls] : undefined, usage }]) : undefined;
  return { ...(valid(amount) && { costUsd: amount }), ...(charges && { charges }) };
}

export async function prepareReportBatchCall(
  ports: Ports, toolId: WorkshopToolId, text: string, label: string, signal: AbortSignal,
  systemPrompts?: Map<string, string>
): Promise<PreparedReportBatchCall | 'too-large' | 'unavailable'> {
  const { manager, engine } = ports;
  if (!engine || signal.aborted || !text.trim()) { return 'unavailable'; }
  const generation = manager.getGeneration('assistant');
  const lifetime = engine.providerDetached;
  const model = engine.getModel();
  const isScansion = toolId === 'scansion';
  const limits = PROMPT_BUDGETS.personaExcerpt;
  const ceiling = isScansion ? PROMPT_BUDGETS.cadence.scansion.passageWords : limits.words;
  const bytes = isScansion ? PROMPT_BUDGETS.workshopMeasure.cadenceBytes : PROMPT_BUDGETS.fileExcerpt.bytes;
  if (Buffer.byteLength(text) > bytes || text.length > limits.characters || countWords(text) > ceiling) { return 'too-large'; }
  const measurement = isScansion ? await ports.scansion?.prepare(text, signal, 1) : undefined;
  if (isScansion && measurement?.status !== 'measured') { return 'unavailable'; }
  const measured = measurement?.status === 'measured' ? measurement : undefined;
  const input = { text, excerptSource: { displayPath: label, startLine: 1, wholeFile: true as const },
    ...(measured && { supplements: [{ heading: 'Host Measurements', body: measured.supplement }] }) };
  const request = await (toolId === 'dialogue' ? ports.dialogue?.render(input)
    : toolId === 'prose' ? ports.prose?.render(input) : ports.writing?.render(input, toolId));
  if (!request || !model || signal.aborted || lifetime.aborted) { return 'unavailable'; }
  // Reuse equal prompt bytes only within this plan. A new or changed prompt has its own key.
  if (systemPrompts) {
    const shared = systemPrompts.get(request.systemMessage);
    if (shared === undefined) { systemPrompts.set(request.systemMessage, request.systemMessage); }
    else { request.systemMessage = shared; }
  }
  const optionsNow = () => ports.options.getOptions(toolId === 'dialogue' || toolId === 'prose' ? undefined : toolId);
  const options = optionsNow();
  await OpenRouterModels.fetchModels().catch(() => undefined);
  const preferences = await manager.captureRunPreferences('assistant', model);
  const rates = getModelRunPricing(model, preferences.serviceTier);
  const route = getModelRunTokenLimits(model, preferences.serviceTier);
  if (route.output !== undefined && options.maxTokens > route.output) { return 'too-large'; }
  const length = route.context;
  const window = length && measureContextWindow([
    { role: 'system', content: request.systemMessage }, { role: 'user', content: request.userMessage }
  ], length, options.maxTokens);
  if (window && exceedsContextWindow(window)) { return 'too-large'; }
  // The reply's whole ceiling, and thinking's typical share: a heavy run can cost more, and the card says so.
  const thinking = typicalThinkingTokens(preferences.thinkingAllowance);
  const estimate = window && rates && valid(rates.promptUsdPerToken) && valid(rates.completionUsdPerToken)
    ? window.requestTokens * rates.promptUsdPerToken + (window.outputTokens + thinking) * rates.completionUsdPerToken : undefined;
  const usd = valid(estimate) ? estimate : undefined;
  const basis = JSON.stringify([options, preferences, thinking, rates, route]);
  const fingerprint = createHash('sha256').update(JSON.stringify([
    toolId, generation, model, request, basis, ceiling, bytes, limits.characters, measured?.section
  ])).digest('hex');
  const current = () => usd !== undefined && !lifetime.aborted && engine.providerDetached === lifetime
    && manager.getGeneration('assistant') === generation && manager.getEngine('assistant') === engine
    && manager.getResolvedModel('assistant') === model && engine.getModel() === model
    && basis === JSON.stringify([optionsNow(), manager.cachedRunPreferences('assistant', model), thinking,
      getModelRunPricing(model, preferences.serviceTier), getModelRunTokenLimits(model, preferences.serviceTier)]);
  let used = false;
  return {
    model, fingerprint, usd, current,
    async send(stop, admit) {
      if (used || stop.aborted || signal.aborted || !current()) { return { status: 'stopped' }; }
      used = true;
      let sent = false;
      // The minimum VS Code host predates AbortSignal.any.
      const cancellation = new AbortController();
      const abort = cancellation.signal;
      const forward = () => cancellation.abort();
      const sources = new Set([signal, stop, lifetime]);
      for (const source of sources) {
        source.addEventListener('abort', forward, { once: true });
        if (source.aborted) { forward(); }
      }
      let cost: { costUsd?: number; charges?: InferenceCharges } = {};
      try {
        const response = await engine.runInitial({
          ...request, policy: AGENT_RUN_POLICIES.assistantWithoutResources,
          options: {
            model, maxTokens: options.maxTokens, maxTokensIsSetting: true, temperature: options.temperature, signal: abort,
            serviceTier: preferences.serviceTier, requestedServiceTier: preferences.requestedServiceTier, reasoning: preferences.reasoning, thinkingAllowance: preferences.thinkingAllowance,
            admitProviderRequest(actual) {
              if (sent || abort.aborted || !current() || actual !== preferences.serviceTier || !admit()) { return false; }
              sent = true;
              return true;
            }
          }
        });
        cost = charge(response.inferenceCalls, response.usage);
        if (response.cancelled || abort.aborted) { return { status: 'stopped', ...cost }; }
        if (!sent || response.replySource !== 'provider' || response.finishReason !== 'stop' || !response.content.trim()
          || !response.models || response.finalReplyRejected) { return { status: 'failed', ...cost }; }
        const tail = measured ? await ports.scansion!.finish(response.content, measured.section, abort) : undefined;
        if (abort.aborted) { return { status: 'stopped', ...cost }; }
        const content = response.content + (tail ? '\n\n' + tail : '');
        const result = AnalysisResultFactory.createAnalysisResult(request.toolName, content, {
          finishReason: response.finishReason, replySource: response.replySource,
          model: { scope: 'assistant', requestedModelId: response.models.requestedModelId,
            servedModelIds: [...response.models.servedModelIds] },
          usage: response.usage, inferenceCalls: response.inferenceCalls, ...(measured && { finalizedScansion: true as const })
        });
        return { status: 'success', result, ...cost };
      } catch (error) {
        return { status: abort.aborted ? 'stopped' : 'failed', ...cost, ...charge(inferenceCallsFromError(error)) };
      } finally {
        for (const source of sources) { source.removeEventListener('abort', forward); }
      }
    }
  };
}
