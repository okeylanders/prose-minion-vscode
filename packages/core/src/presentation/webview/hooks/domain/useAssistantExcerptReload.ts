import * as React from 'react';
import { MessageType, type AssistantExcerptFileReplyMessage, type AssistantExcerptSource } from '@messages';
import { useVSCodeApi } from '../useVSCodeApi';

export const EXCERPT_UNSAVED_CHANGES = 'Unsaved changes in the editor aren’t included.';
const EXCERPT_MOVED_ON = 'The excerpt changed before the run started, so nothing was sent.';
/** A local read answers well before this. Only a slow one says so, or the line would flash at every run. */
const SLOW_AFTER_MS = 250;

/** An analysis and a context brief can run at once, so each waits for its own read. */
export type ExcerptRunKind = 'analysis' | 'context';
export type ExcerptRun = (text: string, source?: AssistantExcerptSource) => void;

/**
 * A run on a chosen file waits here for the file's text as it's saved now (ADR 2026-12-15 D4b).
 * The run is sent only from the answer it waits for. Whatever moves the excerpt on, or Stop, drops it unsent.
 */
export function useAssistantExcerptReload(heldText: string, adopt: (text: string, source: AssistantExcerptSource) => void) {
  const vscode = useVSCodeApi();
  const next = React.useRef(0);
  const pending = React.useRef<Partial<Record<ExcerptRunKind, { requestId: string; run: ExcerptRun }>>>({});
  const [waiting, setWaiting] = React.useState({ analysis: false, context: false });
  const [slow, setSlow] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const sync = React.useCallback(() => {
    setWaiting({ analysis: !!pending.current.analysis, context: !!pending.current.context });
  }, []);
  const active = waiting.analysis || waiting.context;
  React.useEffect(() => {
    if (!active) { return; }
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [active]);

  const start = (kind: ExcerptRunKind, uri: string, run: ExcerptRun) => {
    const requestId = `excerpt-reload-${Date.now()}-${++next.current}`;
    pending.current[kind] = { requestId, run };
    setNotice('');
    sync();
    vscode.postMessage({ type: MessageType.ASSISTANT_EXCERPT_FILE_REQUEST, source: 'webview.selection',
      timestamp: Date.now(), payload: { action: 'reload', uri, requestId } });
  };

  /** Ends every waiting run unsent. One edit or paste can call this more than once, so its own note outlasts the next call. */
  const drop = React.useCallback((said = EXCERPT_MOVED_ON) => {
    const waited = !!pending.current.analysis || !!pending.current.context;
    pending.current = {};
    setNotice(earlier => waited ? said : earlier === EXCERPT_MOVED_ON ? earlier : '');
    if (waited) { sync(); }
  }, [sync]);
  const clearNotice = React.useCallback(() => setNotice(''), []);
  const stop = React.useCallback(() => drop('Stopped. Nothing was sent.'), [drop]);

  /** False when the answer isn't one a run waits for. */
  const handleReply = ({ payload }: AssistantExcerptFileReplyMessage): boolean => {
    const kind = (['analysis', 'context'] as const).find(each => pending.current[each]?.requestId === payload.requestId);
    const held = kind && pending.current[kind];
    if (!held) { return false; }
    delete pending.current[kind];
    sync();
    if (payload.kind === 'refused') { setNotice(payload.message); }
    if (payload.kind !== 'file') { return true; }
    const { text, source, unsaved } = payload;
    adopt(text, source);
    const notes = [
      ...(text === heldText ? [] : [`${source.displayPath.slice(source.displayPath.lastIndexOf('/') + 1)} changed, so it was reloaded.`]),
      ...(unsaved ? [EXCERPT_UNSAVED_CHANGES] : [])
    ];
    if (notes.length) { setNotice(notes.join(' ')); }
    const { reportSourceRef: _, ...forRun } = source;
    held.run(text, forRun);
    return true;
  };

  return { waiting, slow: active && slow, notice, start, drop, clearNotice, stop, handleReply };
}
