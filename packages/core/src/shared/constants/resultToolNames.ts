/**
 * Result tool-name contracts for copy/save flows.
 *
 * These strings are wire values sent by webviews and interpreted by
 * FileOperationsHandler. Keep the mapping here so Workshop variation actions
 * and host-side file naming cannot drift independently.
 */

import type { WorkshopToolId, WritingToolsFocus } from '@messages';
import { WRITING_TOOL_DEFINITIONS, WRITING_TOOL_IDS, mapWritingTools } from './writingTools';

export const PROSE_RESULT_TOOL_NAME = 'prose_analysis';
export const DIALOGUE_RESULT_TOOL_NAME = 'dialogue_analysis';
export const WORKSHOP_PERSONA_RESULT_TOOL_NAME = 'workshop_persona';
export const GESTURE_DICTIONARY_RESULT_TOOL_NAME = 'gesture_dictionary';

/** A writing tool's saved-report tool name: a saved format, never changed. */
const writingToolResultName = (id: WritingToolsFocus): string => `writing_tools_${id}`;

export const WORKSHOP_RESULT_TOOL_NAMES: Readonly<Record<WorkshopToolId, string>> = {
  dialogue: DIALOGUE_RESULT_TOOL_NAME,
  prose: PROSE_RESULT_TOOL_NAME,
  ...mapWritingTools((_definition, id) => writingToolResultName(id))
};

export const ASSISTANT_RESULT_FILE_PREFIXES: Readonly<Record<string, string>> = {
  [PROSE_RESULT_TOOL_NAME]: 'excerpt-assistant-prose-',
  [DIALOGUE_RESULT_TOOL_NAME]: 'excerpt-assistant-dialog-beats-',
  ...Object.fromEntries(
    WRITING_TOOL_IDS.map((id) => [writingToolResultName(id), WRITING_TOOL_DEFINITIONS[id].filePrefix])
  ),
  [GESTURE_DICTIONARY_RESULT_TOOL_NAME]: 'gesture-dictionary-',
  [WORKSHOP_PERSONA_RESULT_TOOL_NAME]: 'workshop-persona-'
};

export function resultToolNameForWorkshopTool(toolId: WorkshopToolId): string {
  return WORKSHOP_RESULT_TOOL_NAMES[toolId];
}

export function assistantResultFilePrefix(toolName: string): string | undefined {
  return ASSISTANT_RESULT_FILE_PREFIXES[toolName];
}
