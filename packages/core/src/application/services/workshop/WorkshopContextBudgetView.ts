/**
 * The Context panel's projection for the chat target (Sprint 12 Phase 7;
 * ADR 2026-11-18). Moved from `WorkshopRoomHandler` and extended with the
 * breakdown by part. The conversation id never leaves this module, and every
 * row is projected on its way out, so no host-private field reaches the
 * webview however it was stored (PR #187 F-02).
 */

import type { LabeledContextBudgetSnapshot, ModelServiceTier, WorkshopColdReadEstimate } from '@messages';
import { projectContextSource } from '@orchestration/ContextSourceRecord';
import { getModelRunInputPrice } from '@providers/ModelRunCapabilities';
import { OpenRouterModels } from '@providers/OpenRouterModels';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import { workshopToolLabel } from '@shared/constants/workshopTools';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { AgentUserContentResolver } from '@orchestration/AgentRunContracts';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { buildWorkshopContextBreakdown } from '@/application/services/workshop/WorkshopContextBreakdown';

type ContextBudgetSession = Pick<
  WorkshopSessionService,
  | 'getChatTarget'
  | 'getToolSidecarConversationId'
  | 'getPersonaGuestConversationId'
  | 'getSelectedPersonaId'
  | 'getHostConversationId'
  | 'collectWriterSources'
>;

type ContextBudgetAssistant = Pick<
  AssistantToolService,
  'getConversationCacheEstimate' | 'getConversationContextBudget' | 'getConversationContextSources'
  | 'measureWorkshopConversation' | 'estimateConversationInputTokens'
>;

function priceColdRead(
  modelId: string, serviceTier: ModelServiceTier, contextTokens: () => number | undefined
): WorkshopColdReadEstimate | undefined {
  const inputPrice = getModelRunInputPrice(modelId, serviceTier);
  if (inputPrice === undefined) return undefined;
  const tokens = contextTokens();
  if (tokens === undefined || !Number.isSafeInteger(tokens) || tokens <= 0) return undefined;
  const usd = tokens * inputPrice;
  if (!Number.isFinite(usd)) return undefined;
  return { usd, contextTokens: tokens, modelLabel: OpenRouterModels.getDisplayName(modelId) ?? modelId, serviceTier };
}

/** The chat target's manifest name and retained conversation; the id never leaves the host. */
export function workshopChatTargetConversation(
  session: ContextBudgetSession
): { label: string; conversationId: string | undefined } {
  const target = session.getChatTarget();
  return target.kind === 'tool'
    ? {
        label: `${workshopToolLabel(target.toolId)} context`,
        conversationId: session.getToolSidecarConversationId(target.toolId)
      }
    : target.kind === 'personaGuest'
      ? {
          label: `${workshopPersonaLabel(target.personaId)} context`,
          conversationId: session.getPersonaGuestConversationId(target.personaId)
        }
      : {
          label: `${workshopPersonaLabel(session.getSelectedPersonaId())} context`,
          conversationId: session.getHostConversationId()
        };
}

/**
 * The manifest (writer-declared rows first, then this conversation's
 * agent-fetched deliveries in delivery order) and, for a persona, its
 * context by part, with or without a provider total. A tool sidecar shows
 * no breakdown (D9).
 */
export function projectWorkshopContextBudget(
  session: ContextBudgetSession,
  assistant: ContextBudgetAssistant,
  personaModelId?: string,
  personaServiceTier?: ModelServiceTier,
  /** A persona's images, counted in the held request's estimate (ADR 2026-12-09 D7); a tool has none. */
  personaUserContent?: AgentUserContentResolver
): LabeledContextBudgetSnapshot {
  const target = session.getChatTarget();
  const { label, conversationId } = workshopChatTargetConversation(session);
  const readIn = assistant.getConversationContextSources(conversationId);
  const sources = [...session.collectWriterSources(target), ...readIn].map(projectContextSource);
  const modelId = target.kind !== 'tool' ? personaModelId : undefined;
  const serviceTier = target.kind !== 'tool' ? personaServiceTier : undefined;
  const snapshot = assistant.getConversationContextBudget(conversationId, modelId, serviceTier);
  const estimate = assistant.getConversationCacheEstimate(conversationId, modelId, serviceTier);
  // All retained text becomes input on the next read, including the latest
  // reply. On restore the provider total is unavailable, but the full held
  // request can still be measured with the preflight estimate.
  const coldRead = estimate && priceColdRead(estimate.cacheRequestModelId, estimate.cacheRequestServiceTier ?? 'standard',
    () => snapshot?.contextTokens ?? (target.kind !== 'tool' && personaUserContent
      ? assistant.estimateConversationInputTokens(conversationId, personaUserContent)
      : assistant.estimateConversationInputTokens(conversationId)));
  // Known parts show without a fresh total (after Open, Rewind or a behavior change); the webview
  // then withholds shares and Conversation's remainder (PR #285 F-01).
  const measure = target.kind !== 'tool' ? assistant.measureWorkshopConversation(conversationId) : undefined;
  return {
    label,
    snapshot,
    ...(estimate && { cacheEstimate: {
      estimatedCacheExpiresAt: estimate.estimatedCacheExpiresAt,
      cacheRequestModelId: estimate.cacheRequestModelId,
      ...(estimate.cacheRequestServiceTier !== undefined && { cacheRequestServiceTier: estimate.cacheRequestServiceTier }),
      ...(coldRead && { coldRead })
    } }),
    sources: sources.length > 0 ? sources : undefined,
    ...(measure ? { breakdown: buildWorkshopContextBreakdown(measure, readIn.map(projectContextSource)) } : {})
  };
}
