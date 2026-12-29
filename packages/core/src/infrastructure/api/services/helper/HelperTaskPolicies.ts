/**
 * The helper's tasks (ADR 2026-11-05 D1): one policy per `HelperTask`.
 * Adding a task adds a policy here, its prompt section, a worked example
 * that decodes through the policy's codec, and a sync test; the engine
 * never changes.
 */

import type { HelperAgentService } from '@services/helper/HelperAgentService';
import type { AnyHelperTaskPolicy } from '@services/helper/HelperTaskPolicy';
import { MEMORY_DRAFT_POLICY } from '@services/helper/tasks/MemoryDraftTask';
import { PROJECT_LOCATIONS_POLICY } from '@services/helper/tasks/ProjectLocationsTask';
import { TOOL_CALL_REPAIR_POLICY } from '@services/helper/tasks/ToolCallRepairTask';
import { READING_WEIGHT_POLICY } from '@services/helper/tasks/ReadingWeightTask';
import { SESSION_DRAFT_POLICY } from '@services/helper/tasks/SessionDraftTask';

export const HELPER_TASK_POLICIES = {
  // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the task's kebab-case name (ADR 2026-11-05 D1).
  'memory-draft': MEMORY_DRAFT_POLICY,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the task's kebab-case name (ADR 2026-11-19 D21).
  'project-locations': PROJECT_LOCATIONS_POLICY,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the task's kebab-case name (ADR 2026-12-29 D5a).
  'reading-weight': READING_WEIGHT_POLICY,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the task's kebab-case name (ADR 2026-11-05 amendment D7).
  'session-draft': SESSION_DRAFT_POLICY,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- keyed by the task's kebab-case name (ADR 2026-12-04 D8).
  'tool-call-repair': TOOL_CALL_REPAIR_POLICY
} as const satisfies Readonly<Record<string, AnyHelperTaskPolicy>>;

export type HelperTaskPolicies = typeof HELPER_TASK_POLICIES;
export type HelperTask = keyof HelperTaskPolicies;

/** The helper as the composition root builds it: the service over this registry. */
export type HelperAgent = HelperAgentService<HelperTaskPolicies>;
