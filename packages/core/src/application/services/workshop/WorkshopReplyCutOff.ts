/**
 * Whether a persona reply was cut off at its output ceiling (ADR 2026-11-05,
 * amendment 2026-12-17b), for the trailer reader. Decided from the run's
 * finish reason alone, never from the text or its length: only a reply the
 * provider stopped at `max_tokens` (`length`) is cut off. A provider that
 * interrupted a stream is not: raising the limit would not help it.
 */

import { AGENT_RUN_TRUNCATED_SUFFIX } from '@orchestration/AgentRunContracts';
import type { WorkshopReplyCutOff } from '@/utils/workshopReplyControls';

const CUT_OFF: WorkshopReplyCutOff = Object.freeze({ suffix: AGENT_RUN_TRUNCATED_SUFFIX });

export function workshopReplyCutOff(finishReason: string | undefined): WorkshopReplyCutOff | undefined {
  return finishReason === 'length' ? CUT_OFF : undefined;
}
