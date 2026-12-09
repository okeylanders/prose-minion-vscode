/**
 * Drawings in replies, as the Workshop tab holds and changes it
 * (`proseMinion.workshop.drawings`, ADR 2026-12-09 D4): Conversation
 * settings → Advanced.
 *
 * - **Heard, never guessed.** The value is the host's, from each
 *   `WORKSHOP_SESSION_STATE`. Absent or malformed reads the setting's default.
 * - **Written through the settings route.** A press posts `UPDATE_SETTING`.
 *   The host's watcher rebuilds the persona prompts and sends the session
 *   state again, and only then does the value here move.
 * - It persists nothing: the setting is the host's. The renderer never reads
 *   it: a drawing draws either way (D5).
 */

import * as React from 'react';
import { MessageType, type WorkshopSessionStateMessage } from '@messages';
import { coerceWorkshopDrawings, WORKSHOP_DRAWINGS_SETTING } from '@shared/constants/workshopDrawings';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

export interface WorkshopDrawingsSettingState {
  /** Whether personas are taught to draw, as the host last said it. */
  readonly enabled: boolean;
}

export interface WorkshopDrawingsSettingActions {
  handleSessionState: (message: WorkshopSessionStateMessage) => void;
  /** Ask the host to save `next`; the value here moves when the host says so. */
  setEnabled: (next: boolean) => void;
}

export interface WorkshopDrawingsSettingPersistence {
  // Nothing: the host owns the setting.
}

export type UseWorkshopDrawingsSettingReturn = WorkshopDrawingsSettingState &
  WorkshopDrawingsSettingActions & { persistedState: WorkshopDrawingsSettingPersistence };

const SOURCE = 'webview.hooks.useWorkshopDrawingsSetting';

export function useWorkshopDrawingsSetting(): UseWorkshopDrawingsSettingReturn {
  const vscode = useVSCodeApi();
  const [enabled, setEnabledState] = React.useState<boolean>(WORKSHOP_DRAWINGS_SETTING.default);

  const handleSessionState = React.useCallback((message: WorkshopSessionStateMessage) => {
    setEnabledState(coerceWorkshopDrawings(message.payload?.drawings));
  }, []);

  const setEnabled = React.useCallback((next: boolean) => {
    vscode.postMessage({
      type: MessageType.UPDATE_SETTING,
      source: SOURCE,
      payload: { key: WORKSHOP_DRAWINGS_SETTING.key, value: next },
      timestamp: Date.now()
    });
  }, [vscode]);

  return { enabled, handleSessionState, setEnabled, persistedState: {} };
}
