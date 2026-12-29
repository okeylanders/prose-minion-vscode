import * as React from 'react';
import { MessageType, type AssistantExcerptFileAction, type AssistantExcerptFileReplyMessage,
  type AssistantExcerptCatalogEntry, type AssistantExcerptSource, type ConfiguredResourceRef,
  type ConfiguredResourceSearchResults } from '@messages';
import { useVSCodeApi } from '../useVSCodeApi';
import { EXCERPT_UNSAVED_CHANGES } from './useAssistantExcerptReload';

/** Catalog, search and full-file replies have independent lifetimes. Picking a row closes the
 * modal immediately, but its selection still owns the pending read until the next writer action. */
export function useAssistantExcerptFile(onRead: () => void, adopt: (text: string, source: AssistantExcerptSource) => void) {
  const vscode = useVSCodeApi();
  const [isOpen, setOpen] = React.useState(false);
  const [catalog, setCatalog] = React.useState<AssistantExcerptCatalogEntry[] | null>(null);
  const [unreadable, setUnreadable] = React.useState(false);
  const [results, setResults] = React.useState<ConfiguredResourceSearchResults | null>(null);
  const [notice, setNotice] = React.useState('');
  const next = React.useRef(0);
  const pending = React.useRef<{ catalog?: string; search?: string; file?: string }>({});
  const ask = React.useCallback((action: AssistantExcerptFileAction, lane: keyof typeof pending.current) => {
    const requestId = `excerpt-file-${Date.now()}-${++next.current}`;
    pending.current[lane] = requestId;
    vscode.postMessage({type: MessageType.ASSISTANT_EXCERPT_FILE_REQUEST, source: 'webview.selection',
      timestamp: Date.now(), payload: { ...action, requestId }});
  }, [vscode]);

  const invalidateRead = React.useCallback(() => {
    delete pending.current.file;
    setNotice('');
  }, []);
  const clearNotice = React.useCallback(() => setNotice(''), []);
  const clearSearch = React.useCallback(() => {
    delete pending.current.search;
    setResults(null);
  }, []);
  const open = () => {
    invalidateRead();
    clearSearch();
    setCatalog(null);
    setUnreadable(false);
    setOpen(true);
    ask({action: 'catalog'}, 'catalog');
  };
  const close = React.useCallback(() => {
    delete pending.current.catalog;
    clearSearch();
    setOpen(false);
  }, [clearSearch]);
  const search = React.useCallback((query: string) => {
    clearSearch();
    ask({action: 'search', query}, 'search');
  }, [ask, clearSearch]);
  const pick = (item: ConfiguredResourceRef) => {
    const row = catalog?.find(entry => entry.group === item.group && entry.path === item.path);
    if (row) { onRead(); ask({action: 'pick', fileKey: row.fileKey}, 'file'); }
  };
  const explore = () => { onRead(); ask({action: 'explore'}, 'file'); };
  const handleReply = ({payload}: AssistantExcerptFileReplyMessage) => {
    if (payload.kind === 'catalog' && pending.current.catalog === payload.requestId) {
      delete pending.current.catalog;
      setCatalog(payload.entries);
      setUnreadable(!!payload.unreadable);
    } else if (pending.current.search === payload.requestId) {
      delete pending.current.search;
      if (payload.kind === 'search') { setResults(payload.results); }
      if (payload.kind === 'refused') { setNotice(payload.message); }
    } else if (pending.current.file === payload.requestId) {
      invalidateRead();
      if (payload.kind === 'file') {
        adopt(payload.text, payload.source);
        if (payload.unsaved) { setNotice(EXCERPT_UNSAVED_CHANGES); }
      }
      if (payload.kind === 'refused') { setNotice(payload.message); }
    }
  };
  return {isOpen, catalog, unreadable, results, notice, open, close, search, clearSearch, pick, explore, handleReply, invalidateRead, clearNotice};
}
