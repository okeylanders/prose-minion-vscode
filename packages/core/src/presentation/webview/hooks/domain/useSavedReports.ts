/** A source reply names the host binding. Later replies must match that file and the last request. */
import * as React from 'react';
import {
  MessageType, type SavedReportRow, type SavedReportsAction, type SavedReportsPage, type SavedReportsReplyMessage,
  type SavedReportsSource
} from '@messages';
import { useVSCodeApi } from '../useVSCodeApi';

export type SavedReportsController = ReturnType<typeof useSavedReports>;

// undefined tracks the active editor. null marks an explicit excerpt with no reference. A persisted reference can also
// be one the host has since forgotten, so the excerpt's own file goes with it for the host to check.
export function useSavedReports(excerptRef?: string | null, excerptUri?: string) {
  const vscode = useVSCodeApi();
  const [source, setSource] = React.useState<SavedReportsSource>();
  const [page, setPage] = React.useState<SavedReportsPage>();
  const [detail, setDetail] = React.useState<{ entry: SavedReportRow; markdown: string }>();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  // The file whose last save failed. Only a later save that lands clears it, or a move to another file: a delete or
  // a rebind to the same file says nothing about that save.
  const [failedSaveOn, setFailedSaveOn] = React.useState<string>();
  // Kept through a rebind, so the note beside the button does not flicker.
  const [savesAutomatically, setSavesAutomatically] = React.useState(true);
  const [status, setStatus] = React.useState<'loading' | 'unavailable' | 'failed' | 'ready'>('loading');
  const sequence = React.useRef(0);
  const pending = React.useRef<string>();
  // Transport replies may arrive together before React commits the updated source.
  const acceptedKey = React.useRef<string>();
  const acceptedPath = React.useRef<string>();
  const refreshLater = React.useRef(false);

  const ask = React.useCallback((action: SavedReportsAction) => {
    const requestId = 'saved-reports-' + Date.now() + '-' + ++sequence.current;
    pending.current = requestId;
    setBusy(true);
    vscode.postMessage({
      type: MessageType.SAVED_REPORTS_REQUEST, source: 'webview.analysis.tab', timestamp: Date.now(),
      payload: { requestId, ...action }
    });
  }, [vscode]);

  const bind = React.useCallback(() => {
    acceptedKey.current = undefined;
    setOpen(false);
    setPage(undefined);
    setDetail(undefined);
    setSource(undefined);
    setStatus('loading');
    setNotice('');
    refreshLater.current = false;
    ask({ action: 'source', ...(excerptRef !== undefined && { excerptRef, ...(excerptUri && { excerptUri }) }) });
  }, [ask, excerptRef, excerptUri]);

  React.useEffect(() => { bind(); }, [bind]);

  const list = (all = false, number = 1) => {
    if (!source || source.sourceKey !== acceptedKey.current) { return; }
    refreshLater.current = false;
    ask({ action: 'list', sourceKey: source.sourceKey, page: number, all });
  };

  function handleReply({ payload }: SavedReportsReplyMessage) {
    if (payload.kind === 'refresh') {
      if (payload.reason === 'source-changed') { bind(); return; }
      if (acceptedKey.current !== payload.sourceKey) { return; }
      if (payload.reason === 'save-failed') { setFailedSaveOn(acceptedPath.current); return; }
      if (payload.reason === 'saved') { setFailedSaveOn(undefined); }
      if (pending.current || detail) { refreshLater.current = true; }
      else if (open && source?.sourceKey === acceptedKey.current) { list(page?.all, page?.page); }
      else { bind(); }
      return;
    }
    if (payload.kind === 'saving') { setSavesAutomatically(payload.savesAutomatically); return; }
    if (pending.current !== payload.requestId) { return; }
    if ('sourceKey' in payload && payload.kind !== 'source' && payload.sourceKey !== acceptedKey.current) { return; }
    pending.current = undefined;
    setBusy(false);
    switch (payload.kind) {
      case 'unavailable':
        setStatus('unavailable');
        setSource(undefined);
        break;
      case 'source':
        acceptedKey.current = payload.sourceKey;
        acceptedPath.current = payload.displayPath;
        setFailedSaveOn(on => payload.lastSave === 'save-failed' ? payload.displayPath
          : payload.lastSave === 'saved' || on !== payload.displayPath ? undefined : on);
        setStatus('ready');
        setSource(payload);
        setSavesAutomatically(payload.savesAutomatically);
        break;
      case 'list':
        setPage(payload);
        setSavesAutomatically(payload.savesAutomatically);
        setSource({
          savesAutomatically: payload.savesAutomatically,
          sourceKey: payload.sourceKey, displayPath: payload.displayPath, durability: payload.durability,
          sessionReason: payload.sessionReason, total: payload.total
        });
        if (refreshLater.current) { list(payload.all, payload.page); }
        break;
      case 'open':
        setDetail(payload);
        break;
      case 'deleted':
        setNotice('Report deleted.');
        list(page?.all, page?.page);
        break;
      case 'record-changed':
        setNotice(payload.action === 'delete'
          ? 'Couldn’t delete this report. Check the latest versions before trying again.'
          : 'This report changed or couldn’t be opened. Check the latest versions.');
        list(page?.all, page?.page);
        break;
      case 'changed':
        // The current host binding or the observed bytes expired. Never replay the command.
        bind();
        setNotice('The file or report changed. Open Saved reports again to check the latest versions.');
        break;
      case 'failed':
        if (!open) { setStatus('failed'); }
        else { setPage(undefined); }
        setNotice('Couldn’t read saved reports. Try again.');
        break;
    }
  }

  const actOn = (action: 'open' | 'delete', entry: SavedReportRow) => {
    if (!source || source.sourceKey !== acceptedKey.current || pending.current) { return; }
    setNotice('');
    ask({ action, sourceKey: source.sourceKey, id: entry.id, revision: entry.revision });
  };

  const close = () => {
    if (detail) {
      setDetail(undefined);
      if (refreshLater.current) { list(page?.all, page?.page); }
      return;
    }
    setOpen(false);
    setPage(undefined);
    setNotice('');
    // An in-flight snapshot can no longer open a dialog after Escape.
    if (pending.current || refreshLater.current) { bind(); }
  };

  return {
    source, status, page, detail, open, busy, notice, saveWarning: failedSaveOn !== undefined, savesAutomatically, handleReply, close, actOn, bind,
    openSavingSetting() {
      // Not a lookup: it takes no reply and leaves the pending request alone.
      vscode.postMessage({
        type: MessageType.SAVED_REPORTS_REQUEST, source: 'webview.analysis.tab', timestamp: Date.now(),
        payload: { requestId: 'saved-reports-setting-' + Date.now(), action: 'open-setting' }
      });
    },
    show() {
      if (!source || source.sourceKey !== acceptedKey.current || pending.current) { return; }
      setNotice('');
      setOpen(true);
      list();
    },
    list(all: boolean, number = 1) { setNotice(''); list(all, number); }
  };
}
