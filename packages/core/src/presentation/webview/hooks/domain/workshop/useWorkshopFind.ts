import * as React from 'react';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { MessageType, type WorkshopFindInChatResultMessage } from '@messages';

type Answer = Extract<WorkshopFindInChatResultMessage['payload'], { outcome: 'found' }>;
const DEBOUNCE_MS = 150;

/** Find belongs to this Workshop webview and room. Its query and matches live only while the bar is open. */
export function useWorkshopFind(roomRevision: number | undefined, cancelMove: () => void) {
  const vscode = useVSCodeApi();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const opener = React.useRef<HTMLElement>();
  const ids = React.useRef({ prefix: `ws-find-${Math.random().toString(36).slice(2, 10)}`, next: 0 });
  const pendingId = React.useRef<string>();
  const debounceTimer = React.useRef<number>();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [answer, setAnswer] = React.useState<Answer>();
  const [refused, setRefused] = React.useState(false);
  const [cursor, setCursor] = React.useState({ index: 0 });

  const invalidate = React.useCallback(() => {
    window.clearTimeout(debounceTimer.current);
    pendingId.current = undefined;
    setAnswer(undefined);
    setRefused(false);
    setCursor({ index: 0 });
    cancelMove();
  }, [cancelMove]);
  const changeQuery = React.useCallback((value: string) => {
    const bounded = Array.from(value).slice(0, PROMPT_BUDGETS.workshopFindInChat.queryCharacters).join('');
    if (query !== bounded) {
      invalidate();
      setQuery(bounded);
    }
  }, [query, invalidate]);
  const close = React.useCallback(() => {
    invalidate();
    setQuery('');
    setOpen(false);
    if (opener.current?.isConnected) { opener.current.focus({ preventScroll: true }); }
    opener.current = undefined;
  }, [invalidate]);

  // A replacement snapshot and a delayed search answer can arrive in the same event batch.
  const revisionRef = React.useRef(roomRevision);
  const handleRoomRevision = React.useCallback((revision: number | undefined) => {
    if (revisionRef.current !== revision) {
      revisionRef.current = revision;
      close();
    }
  }, [close]);
  React.useLayoutEffect(() => handleRoomRevision(roomRevision), [handleRoomRevision, roomRevision]);

  React.useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || roomRevision === undefined
        || document.querySelector('[role="dialog"][aria-modal="true"]')) { return; }
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        close();
        return;
      }
      if (event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f') { return; }
      // VS Code forwards uncancelled keys from the iframe's window to the workbench.
      event.preventDefault();
      event.stopPropagation();
      if (open) {
        inputRef.current?.focus();
        inputRef.current?.select();
      } else {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
        setOpen(true);
      }
    };
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [open, roomRevision, close]);
  React.useLayoutEffect(() => {
    if (open) { inputRef.current?.focus(); }
  }, [open]);

  React.useEffect(() => {
    if (!open || !query.trim() || roomRevision === undefined) { return; }
    const requestId = `${ids.current.prefix}-${++ids.current.next}`;
    debounceTimer.current = window.setTimeout(() => {
      pendingId.current = requestId;
      vscode.postMessage({
        type: MessageType.WORKSHOP_FIND_IN_CHAT, source: 'webview.workshop', timestamp: Date.now(),
        payload: { requestId, roomRevision, query }
      });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(debounceTimer.current);
      if (pendingId.current === requestId) { pendingId.current = undefined; }
    };
  }, [vscode, query, open, roomRevision]);

  const handleResult = React.useCallback(({ payload }: WorkshopFindInChatResultMessage) => {
    if (pendingId.current !== payload.requestId || revisionRef.current !== payload.roomRevision) { return; }
    pendingId.current = undefined;
    if (payload.outcome === 'found') { setAnswer(payload); } else { setRefused(true); }
  }, []);

  const hits = React.useMemo(() => new Map(answer?.hits.map(hit => [hit.turnId, hit.matchCount])), [answer]);
  const total = React.useMemo(() => Array.from(hits.values()).reduce((sum, count) => sum + count, 0), [hits]);
  const current = React.useMemo(() => {
    let occurrence = cursor.index;
    for (const [turnId, count] of hits) {
      if (occurrence < count) { return { turnId, occurrence }; }
      occurrence -= count;
    }
    return undefined;
  }, [cursor, hits]);
  const move = (step: number) => {
    if (total) { setCursor(old => ({ index: (old.index + step + total) % total })); }
  };
  let countLabel = '';
  if (answer) {
    const count = `${total}${answer.truncated ? '+' : ''} ${total === 1 && !answer.truncated ? 'result' : 'results'}`;
    countLabel = total ? `${cursor.index + 1} of ${count}` : count;
  } else if (query.trim()) {
    countLabel = refused ? 'Search unavailable' : 'Searching…';
  }
  return { open, query, inputRef, hits, current, countLabel, canNavigate: total > 0, changeQuery, close,
    previous: () => move(-1), next: () => move(1), handleResult, handleRoomRevision };
}
