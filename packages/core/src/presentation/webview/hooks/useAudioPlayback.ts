import * as React from 'react';
import { MessageType } from '@messages';
import { onPlayingHere, pauseAudioHere } from '@utils/audioPlayback';
import type { AppMessagePort } from '../ports/AppMessagePort';
import { useMessageRouter } from './useMessageRouter';

const ROUTES = { [MessageType.READ_ALOUD_PAUSE]: pauseAudioHere };

/** Joins this view's players to the window's: a press here pauses the others, and theirs pauses these. */
export function useAudioPlayback(vscode: Pick<AppMessagePort, 'postMessage'>): void {
  React.useEffect(() => onPlayingHere(() =>
    vscode.postMessage({ type: MessageType.READ_ALOUD_PLAYING, source: 'webview.audio', payload: {}, timestamp: Date.now() })), [vscode]);
  useMessageRouter(ROUTES);
}
