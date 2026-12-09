/**
 * What a run's user messages cost beyond their text (ADR 2026-12-09 D7).
 * Feature-neutral: the owner's resolver says it, message by message; this
 * only adds it up for the preflight and the estimates. It reads no part
 * and names no feature.
 */

import type { OpenRouterMessage } from '@providers/OpenRouterChatContracts';
import type { AgentUserContentResolver } from '@orchestration/AgentRunContracts';

export function agentUserContentExtraTokens(
  messages: readonly OpenRouterMessage[],
  resolver: AgentUserContentResolver | undefined
): number {
  if (!resolver) {
    return 0;
  }
  return messages.reduce((total, message) =>
    message.role === 'user' ? total + Math.max(0, resolver.extraTokens(message.content)) : total, 0);
}
