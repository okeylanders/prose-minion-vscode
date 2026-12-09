/**
 * The optional instruction sets, as the Workshop tab holds and changes them
 * (`proseMinion.workshop.instructions.<id>`, ADR 2026-12-09 D8):
 * Conversation settings → Advanced, one row per table entry.
 *
 * - **Heard, never guessed.** The states are the host's, from each
 *   `WORKSHOP_SESSION_STATE`. An absent or malformed id reads as its entry's
 *   default.
 * - **Written through the settings route.** A press posts `UPDATE_SETTING`.
 *   The host's watcher rebuilds the persona prompts and sends the session
 *   state again, and only then does the state here move.
 * - It persists nothing: the settings are the host's. No renderer reads them:
 *   a drawing draws either way (D5).
 */

import * as React from 'react';
import { MessageType, type WorkshopSessionStateMessage } from '@messages';
import {
  workshopOptionalInstructionKey,
  workshopOptionalInstructionsFrom,
  type WorkshopOptionalInstructionId,
  type WorkshopOptionalInstructionStates
} from '@shared/constants/workshopOptionalInstructions';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

export interface WorkshopOptionalInstructionsState {
  /** Whether each set is taught, as the host last said it. */
  readonly states: WorkshopOptionalInstructionStates;
}

export interface WorkshopOptionalInstructionsActions {
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
  /** Ask the host to save `next` for `id`; the state here moves when the host says so. */
  setEnabled: (id: WorkshopOptionalInstructionId, next: boolean) => void;
}

export interface WorkshopOptionalInstructionsPersistence {
  // Nothing: the host owns the settings.
}

export type UseWorkshopOptionalInstructionsReturn = WorkshopOptionalInstructionsState &
  WorkshopOptionalInstructionsActions & { persistedState: WorkshopOptionalInstructionsPersistence };

const SOURCE = 'webview.hooks.useWorkshopOptionalInstructions';

export function useWorkshopOptionalInstructions(): UseWorkshopOptionalInstructionsReturn {
  const vscode = useVSCodeApi();
  const [states, setStates] = React.useState<WorkshopOptionalInstructionStates>(() => workshopOptionalInstructionsFrom(undefined));

  const handleSessionState = React.useCallback((message: WorkshopSessionStateMessage) => {
    setStates(workshopOptionalInstructionsFrom(message.payload?.optionalInstructions));
  }, []);

  const setEnabled = React.useCallback((id: WorkshopOptionalInstructionId, next: boolean) => {
    vscode.postMessage({
      type: MessageType.UPDATE_SETTING,
      source: SOURCE,
      payload: { key: workshopOptionalInstructionKey(id), value: next },
      timestamp: Date.now()
    });
  }, [vscode]);

  return { states, handleSessionState, setEnabled, persistedState: {} };
}
