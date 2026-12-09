/** Presentation owner for named-session menus, sheets, confirmation, and shortcuts. */

import * as React from 'react';
import {
  WorkshopSessionActionResultMessage,
  WorkshopSessionStart,
  WorkshopSessionSummary
} from '@messages';

/**
 * What a writer-message rewind hands back for editing: its text to the
 * composer, or a widget commit's released config to its widget sheet.
 */
export type WorkshopRewindEdit = 'composer' | 'widget';

export type WorkshopSessionConfirm =
  | { kind: 'new' }
  | { kind: 'new-full' }
  /** New session: full reset, empty context (ADR 2026-11-04 D2). */
  | { kind: 'new-empty' }
  | { kind: 'replace-shelf'; resume: 'paste' | 'choose' }
  /**
   * Rewind to one bubble (ADR 2026-09-30, D4: Rewind confirms). `edit` marks a
   * writer message, which returns for editing; a reply has none.
   */
  | { kind: 'rewind'; turnId: string; roomRevision: number; removedCount: number; edit?: WorkshopRewindEdit };

/** Work this controller cannot resolve alone; the shell must finish it. */
export type WorkshopSessionConfirmResumption = { resume: 'paste' | 'choose' };

export interface UseWorkshopSessionSurfacesOptions {
  sessionReady: boolean;
  persistenceAvailable: boolean;
  sessionMutationsDisabled: boolean;
  hasReplaceableSessionState: boolean;
  hasWorkingSet: boolean;
  /**
   * Nothing to lose (#74 U2): an empty room, or a named session with nothing
   * unsaved. Only then does an Open replace this room; otherwise it goes to
   * `openSessionElsewhere`.
   */
  roomReplaceable: boolean;
  /** This room's own named session: opening it again stays here (the host keeps differing local work). */
  activeNamedSessionId?: string;
  roomRevision: number;
  sessionSearchQuery: string;
  sessionActionResult?: WorkshopSessionActionResultMessage['payload'];
  requestSessions: (query?: string) => void;
  setSessionSearchQuery: (query: string) => void;
  resetSession: (start: WorkshopSessionStart) => void;
  openSession: (sessionId: string) => void;
  /** The tab that has the session, or a new one (#74 U2); this room stays as it is. */
  openSessionElsewhere: (session: Pick<WorkshopSessionSummary, 'sessionId' | 'title'>) => void;
  rewindTo: (turnId: string) => void;
  branchFrom: (turnId: string, roomRevision: number) => void;
  consumeSessionActionResult: () => void;
  onResult: (result: WorkshopSessionActionResultMessage['payload']) => void;
}

export interface WorkshopSessionSurfacesState {
  sessionsMenuOpen: boolean;
  saveSessionModalOpen: boolean;
  exportSessionModalOpen: boolean;
  sessionBrowserOpen: boolean;
  sessionConfirm: WorkshopSessionConfirm | null;
}

export interface WorkshopSessionSurfacesActions {
  setSessionsMenuVisibility: (open: boolean) => void;
  openSaveSessionModal: () => void;
  closeSaveSessionModal: () => void;
  openExportSessionModal: () => void;
  closeExportSessionModal: () => void;
  openSessionBrowser: () => void;
  closeSessionBrowser: () => void;
  startNewSession: () => void;
  startFullReset: () => void;
  startEmptyReset: () => void;
  /**
   * Only the id and title are read, so the saved-item screens can open a
   * session they know by those. It never asks first: a room with work keeps
   * its tab, and the session opens in another (#74 U2).
   */
  openStoredSession: (session: Pick<WorkshopSessionSummary, 'sessionId' | 'title'>) => void;
  requestShelfReplacement: (resume: 'paste' | 'choose') => void;
  requestRewind: (turnId: string, removedCount: number, edit?: WorkshopRewindEdit) => void;
  requestBranch: (turnId: string) => void;
  acceptSessionConfirm: () => WorkshopSessionConfirmResumption | undefined;
  cancelSessionConfirm: () => void;
}

export interface WorkshopSessionSurfacesPersistence {
  // Host/session storage owns every durable value in this domain.
}

export type UseWorkshopSessionSurfacesReturn = WorkshopSessionSurfacesState &
  WorkshopSessionSurfacesActions & {
    persistedState: WorkshopSessionSurfacesPersistence;
  };

export function useWorkshopSessionSurfaces({
  sessionReady,
  persistenceAvailable,
  sessionMutationsDisabled,
  hasReplaceableSessionState,
  hasWorkingSet,
  roomReplaceable,
  activeNamedSessionId,
  roomRevision,
  sessionSearchQuery,
  sessionActionResult,
  requestSessions,
  setSessionSearchQuery,
  resetSession,
  openSession,
  openSessionElsewhere,
  rewindTo,
  branchFrom,
  consumeSessionActionResult,
  onResult
}: UseWorkshopSessionSurfacesOptions): UseWorkshopSessionSurfacesReturn {
  const [sessionsMenuOpen, setSessionsMenuOpen] = React.useState(false);
  const [saveSessionModalOpen, setSaveSessionModalOpen] = React.useState(false);
  const [exportSessionModalOpen, setExportSessionModalOpen] = React.useState(false);
  const [sessionBrowserOpen, setSessionBrowserOpen] = React.useState(false);
  const [pendingConfirm, setSessionConfirm] = React.useState<WorkshopSessionConfirm | null>(null);
  const sessionConfirm = pendingConfirm?.kind === 'rewind' && pendingConfirm.roomRevision !== roomRevision
    ? null
    : pendingConfirm;
  const sessionListInitializedRef = React.useRef(false);

  React.useEffect(() => {
    if (!sessionReady || sessionListInitializedRef.current) {
      return;
    }
    sessionListInitializedRef.current = true;
    requestSessions('');
  }, [requestSessions, sessionReady]);

  React.useEffect(() => {
    if (!sessionBrowserOpen) {
      return undefined;
    }
    const timer = window.setTimeout(() => requestSessions(), 220);
    return () => window.clearTimeout(timer);
  }, [requestSessions, sessionBrowserOpen, sessionSearchQuery]);

  React.useEffect(() => {
    if (!sessionActionResult) {
      return;
    }
    onResult(sessionActionResult);
    if (sessionActionResult.ok && sessionActionResult.action === 'save') {
      setSaveSessionModalOpen(false);
    }
    if (sessionActionResult.ok && sessionActionResult.action === 'export') {
      setExportSessionModalOpen(false);
    }
    if (
      sessionActionResult.ok && (
        sessionActionResult.action === 'open' ||
        sessionActionResult.action === 'new'
      )
    ) {
      setSessionBrowserOpen(false);
    }
    // Branch opens an unsaved tab. Its result leaves the saved-session index alone.
    const sessionIndexChanged =
      sessionActionResult.ok &&
      sessionActionResult.action !== 'reveal' &&
      sessionActionResult.action !== 'export' &&
      sessionActionResult.action !== 'branch';
    const activeRoomIdentityChanged = sessionActionResult.ok && (
      sessionActionResult.action === 'save' ||
      sessionActionResult.action === 'open' ||
      sessionActionResult.action === 'new'
    );
    if (activeRoomIdentityChanged) {
      requestSessions('');
    } else if (sessionBrowserOpen || sessionsMenuOpen || sessionIndexChanged) {
      requestSessions();
    }
    consumeSessionActionResult();
  }, [
    consumeSessionActionResult,
    onResult,
    requestSessions,
    sessionActionResult,
    sessionBrowserOpen,
    sessionsMenuOpen
  ]);

  const setSessionsMenuVisibility = React.useCallback((open: boolean) => {
    setSessionsMenuOpen(open);
    if (open) {
      requestSessions('');
    }
  }, [requestSessions]);

  const openSaveSessionModal = React.useCallback(() => {
    setSessionsMenuOpen(false);
    setSessionBrowserOpen(false);
    setExportSessionModalOpen(false);
    setSaveSessionModalOpen(true);
  }, []);

  const closeSaveSessionModal = React.useCallback(() => setSaveSessionModalOpen(false), []);

  const openExportSessionModal = React.useCallback(() => {
    setSessionsMenuOpen(false);
    setSessionBrowserOpen(false);
    setSaveSessionModalOpen(false);
    setExportSessionModalOpen(true);
  }, []);

  const closeExportSessionModal = React.useCallback(() => setExportSessionModalOpen(false), []);

  const openSessionBrowser = React.useCallback(() => {
    setSessionsMenuOpen(false);
    setSaveSessionModalOpen(false);
    setExportSessionModalOpen(false);
    setSessionSearchQuery('');
    setSessionBrowserOpen(true);
  }, [setSessionSearchQuery]);

  const closeSessionBrowser = React.useCallback(() => setSessionBrowserOpen(false), []);

  const startNewSession = React.useCallback(() => {
    if (hasReplaceableSessionState) {
      setSessionConfirm({ kind: 'new' });
      return;
    }
    resetSession('carry');
  }, [hasReplaceableSessionState, resetSession]);

  const startFullReset = React.useCallback(() => {
    if (hasReplaceableSessionState || hasWorkingSet) {
      setSessionConfirm({ kind: 'new-full' });
      return;
    }
    resetSession('full-reset');
  }, [hasReplaceableSessionState, hasWorkingSet, resetSession]);

  const startEmptyReset = React.useCallback(() => {
    if (hasReplaceableSessionState || hasWorkingSet) {
      setSessionConfirm({ kind: 'new-empty' });
      return;
    }
    resetSession('empty');
  }, [hasReplaceableSessionState, hasWorkingSet, resetSession]);

  const openStoredSession = React.useCallback((session: Pick<WorkshopSessionSummary, 'sessionId' | 'title'>) => {
    if (roomReplaceable || session.sessionId === activeNamedSessionId) {
      openSession(session.sessionId);
      return;
    }
    setSessionsMenuOpen(false);
    setSessionBrowserOpen(false);
    openSessionElsewhere(session);
  }, [activeNamedSessionId, openSession, openSessionElsewhere, roomReplaceable]);

  const requestShelfReplacement = React.useCallback((resume: 'paste' | 'choose') => {
    setSessionConfirm({ kind: 'replace-shelf', resume });
  }, []);

  const requestRewind = React.useCallback(
    (turnId: string, removedCount: number, edit?: WorkshopRewindEdit) => {
      setSessionConfirm({ kind: 'rewind', turnId, roomRevision, removedCount, ...(edit ? { edit } : {}) });
    },
    [roomRevision]
  );

  const requestBranch = React.useCallback((turnId: string) => {
    setSessionConfirm(null);
    branchFrom(turnId, roomRevision);
  }, [branchFrom, roomRevision]);

  const acceptSessionConfirm = React.useCallback(() => {
    if (!sessionConfirm) {
      return undefined;
    }
    setSessionConfirm(null);
    if (sessionConfirm.kind === 'new') {
      resetSession('carry');
    } else if (sessionConfirm.kind === 'new-full') {
      resetSession('full-reset');
    } else if (sessionConfirm.kind === 'new-empty') {
      resetSession('empty');
    } else if (sessionConfirm.kind === 'rewind') {
      rewindTo(sessionConfirm.turnId);
    } else {
      return { resume: sessionConfirm.resume };
    }
    return undefined;
  }, [resetSession, rewindTo, sessionConfirm]);

  const cancelSessionConfirm = React.useCallback(() => setSessionConfirm(null), []);

  React.useEffect(() => {
    const handleSessionShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (event.key.toLocaleLowerCase() === 's' && !event.shiftKey) {
        event.preventDefault();
        if (sessionReady && persistenceAvailable && !sessionMutationsDisabled) {
          openSaveSessionModal();
        }
      }
      if (event.key.toLocaleLowerCase() === 'n' && event.shiftKey) {
        event.preventDefault();
        if (sessionReady && !sessionMutationsDisabled) {
          startNewSession();
        }
      }
    };
    window.addEventListener('keydown', handleSessionShortcut);
    return () => window.removeEventListener('keydown', handleSessionShortcut);
  }, [
    openSaveSessionModal,
    persistenceAvailable,
    sessionMutationsDisabled,
    sessionReady,
    startNewSession
  ]);

  return {
    sessionsMenuOpen,
    saveSessionModalOpen,
    exportSessionModalOpen,
    sessionBrowserOpen,
    sessionConfirm,
    setSessionsMenuVisibility,
    openSaveSessionModal,
    closeSaveSessionModal,
    openExportSessionModal,
    closeExportSessionModal,
    openSessionBrowser,
    closeSessionBrowser,
    startNewSession,
    startFullReset,
    startEmptyReset,
    openStoredSession,
    requestShelfReplacement,
    requestRewind,
    requestBranch,
    acceptSessionConfirm,
    cancelSessionConfirm,
    persistedState: {}
  };
}
