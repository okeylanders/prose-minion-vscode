/**
 * The Workshop tool catalog, mapped onto the analysis contracts: `dialogue`,
 * `prose`, and WritingToolsFocus modes (ADR 2026-07-03). Labels and grouping
 * extend the reference comp's TOOLS table (docs/design/pm-frames-fulltab.js).
 *
 * The writing tools come from `WRITING_TOOL_DEFINITIONS` (./writingTools), the
 * one place a writing tool is added (ADR 2026-07-03, addendum of 2026-12-19).
 *
 * This is the single deterministic source for tool ids ↔ labels: the webview
 * palette renders from it and WorkshopRoomHandler labels turns with it, so the two
 * can't drift — and the LLM never names buttons (epic invariant). Icons are
 * presentation-only and stay in the webview layer.
 */

import type { WorkshopToolId, WritingToolsFocus } from '@messages';
import { WRITING_TOOL_DEFINITIONS, WRITING_TOOL_IDS, WritingToolGroup } from './writingTools';

export type WorkshopToolGroup = WritingToolGroup;

export interface WorkshopToolDescriptor {
  id: WorkshopToolId;
  label: string;
  group: WorkshopToolGroup;
  description: string;
}

/** The two passage tools that aren't writing tools; they lead the catalog. */
export const ASSISTANT_PASSAGE_TOOLS = {
  dialogue: { label: 'Dialogue & Beats', group: 'Primary', description: 'Cadence, subtext, and the microbeats between lines.' },
  prose: { label: 'Prose', group: 'Primary', description: 'Line-level rewrite suggestions for flow and clarity.' }
} as const satisfies Record<Exclude<WorkshopToolId, WritingToolsFocus>, Omit<WorkshopToolDescriptor, 'id'>>;

/** Dialogue & Beats and Prose, then every writing tool in the table's order (ADR 2026-07-03, addendum W3). */
export const WORKSHOP_TOOL_CATALOG: readonly WorkshopToolDescriptor[] = [
  { id: 'dialogue', ...ASSISTANT_PASSAGE_TOOLS.dialogue },
  { id: 'prose', ...ASSISTANT_PASSAGE_TOOLS.prose },
  ...WRITING_TOOL_IDS.map((id): WorkshopToolDescriptor => {
    const { label, group, description } = WRITING_TOOL_DEFINITIONS[id];
    return { id, label, group, description };
  })
];

const LABELS_BY_ID: ReadonlyMap<WorkshopToolId, string> = new Map(
  WORKSHOP_TOOL_CATALOG.map((tool) => [tool.id, tool.label])
);

/** Display label for a tool id; falls back to the raw id for forward compat. */
export function workshopToolLabel(id: WorkshopToolId): string {
  return LABELS_BY_ID.get(id) ?? id;
}

/** True when the wire value names a tool this build knows how to route. */
export function isWorkshopToolId(value: unknown): value is WorkshopToolId {
  return typeof value === 'string' && LABELS_BY_ID.has(value as WorkshopToolId);
}
