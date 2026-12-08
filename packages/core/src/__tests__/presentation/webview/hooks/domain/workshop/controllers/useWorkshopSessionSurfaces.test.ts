/** @jest-environment jsdom */

import { act, renderHook } from '@testing-library/react';
import {
  useWorkshopSessionSurfaces,
  UseWorkshopSessionSurfacesOptions
} from '@hooks/domain/workshop/controllers/useWorkshopSessionSurfaces';
import { WorkshopSessionSummary } from '@messages';

const savedSession: WorkshopSessionSummary = {
  sessionId: 'saved-1',
  title: 'Chapter room',
  fileName: 'saved-1.json',
  kind: 'named',
  startedAt: 1,
  updatedAt: 2,
  savedAt: 2,
  timezone: 'America/Chicago',
  hostPersonaId: 'jill',
  participantPersonaIds: ['jill'],
  turnCount: 4,
  excerptWordCount: 300
};

const options = (
  overrides: Partial<UseWorkshopSessionSurfacesOptions> = {}
): UseWorkshopSessionSurfacesOptions => ({
  sessionReady: true,
  persistenceAvailable: true,
  sessionMutationsDisabled: false,
  hasReplaceableSessionState: false,
  hasWorkingSet: false,
  roomReplaceable: true,
  roomRevision: 1,
  sessionSearchQuery: '',
  requestSessions: jest.fn(),
  setSessionSearchQuery: jest.fn(),
  resetSession: jest.fn(),
  openSession: jest.fn(),
  openSessionElsewhere: jest.fn(),
  rewindTo: jest.fn(),
  branchFrom: jest.fn(),
  consumeSessionActionResult: jest.fn(),
  onResult: jest.fn(),
  ...overrides
});

describe('useWorkshopSessionSurfaces', () => {
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it('initializes the list once and debounces browser searches', () => {
    const props = options();
    const { result, rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
    expect(props.requestSessions).toHaveBeenCalledWith('');

    act(() => result.current.openSessionBrowser());
    expect(props.setSessionSearchQuery).toHaveBeenCalledWith('');
    expect(result.current.sessionBrowserOpen).toBe(true);

    act(() => jest.advanceTimersByTime(219));
    expect(props.requestSessions).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1));
    expect(props.requestSessions).toHaveBeenCalledTimes(2);

    rerender();
    expect(props.requestSessions).toHaveBeenCalledTimes(2);
  });

  it('owns New’s and the shelf’s confirmations and returns only the shelf resume command', () => {
    const props = options({ hasReplaceableSessionState: true, hasWorkingSet: true });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current.startNewSession());
    expect(result.current.sessionConfirm).toEqual({ kind: 'new' });
    act(() => result.current.acceptSessionConfirm());
    expect(props.resetSession).toHaveBeenCalledWith('carry');

    act(() => result.current.requestShelfReplacement('paste'));
    let resumption: { resume: 'paste' | 'choose' } | undefined;
    act(() => { resumption = result.current.acceptSessionConfirm(); });
    expect(resumption).toEqual({ resume: 'paste' });
    expect(result.current.sessionConfirm).toBeNull();
  });

  it('opens a session in place, unasked, only when this room has nothing to lose (#74 U2)', () => {
    const props = options({ roomReplaceable: true });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.openStoredSession(savedSession));
    expect(result.current.sessionConfirm).toBeNull();
    expect(props.openSession).toHaveBeenCalledWith('saved-1');
    expect(props.openSessionElsewhere).not.toHaveBeenCalled();
  });

  it('opens a session in another tab when this room has work, with no confirmation, closing the browser (#74 U2)', () => {
    const props = options({ hasReplaceableSessionState: true, hasWorkingSet: true, roomReplaceable: false });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.openSessionBrowser());
    act(() => result.current.openStoredSession(savedSession));
    expect(result.current.sessionConfirm).toBeNull();
    expect(result.current.sessionBrowserOpen).toBe(false);
    expect(props.openSession).not.toHaveBeenCalled();
    expect(props.openSessionElsewhere).toHaveBeenCalledWith(savedSession);
  });

  it('opens this room’s own named session in place even with unsaved work (the host keeps the differing local copy)', () => {
    const props = options({ hasReplaceableSessionState: true, roomReplaceable: false, activeNamedSessionId: 'saved-1' });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.openStoredSession(savedSession));
    expect(props.openSession).toHaveBeenCalledWith('saved-1');
    expect(props.openSessionElsewhere).not.toHaveBeenCalled();
  });

  it.each([
    ['startNewSession', 'new', 'carry'],
    ['startFullReset', 'new-full', 'full-reset'],
    ['startEmptyReset', 'new-empty', 'empty']
  ] as const)('%s confirms %s, then sends %s', (action, kind, start) => {
    const props = options({ hasReplaceableSessionState: true, hasWorkingSet: true });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current[action]());
    expect(result.current.sessionConfirm).toEqual({ kind });
    expect(props.resetSession).not.toHaveBeenCalled();
    act(() => result.current.acceptSessionConfirm());
    expect(props.resetSession).toHaveBeenCalledWith(start);
  });

  it.each([
    ['startNewSession', 'carry'],
    ['startFullReset', 'full-reset'],
    ['startEmptyReset', 'empty']
  ] as const)('%s in an empty room sends %s without asking', (action, start) => {
    const props = options({ hasReplaceableSessionState: false, hasWorkingSet: false });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current[action]());
    expect(result.current.sessionConfirm).toBeNull();
    expect(props.resetSession).toHaveBeenCalledWith(start);
  });

  it('confirms a rewind before posting it, and forgets it on cancel', () => {
    const props = options({ hasReplaceableSessionState: true });
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current.requestRewind('turn-3-assistant-3', 2));
    expect(result.current.sessionConfirm).toEqual({
      kind: 'rewind',
      roomRevision: 1,
      turnId: 'turn-3-assistant-3',
      removedCount: 2
    });
    expect(props.rewindTo).not.toHaveBeenCalled();
    act(() => result.current.cancelSessionConfirm());
    expect(result.current.sessionConfirm).toBeNull();

    act(() => result.current.requestRewind('turn-2-user-2', 3, 'composer'));
    expect(result.current.sessionConfirm).toMatchObject({ edit: 'composer' });
    let resumption: ReturnType<typeof result.current.acceptSessionConfirm>;
    act(() => { resumption = result.current.acceptSessionConfirm(); });
    expect(resumption!).toBeUndefined();
    expect(props.rewindTo).toHaveBeenCalledWith('turn-2-user-2');
    expect(result.current.sessionConfirm).toBeNull();
  });

  it('branches directly from the selected turn without a confirmation', () => {
    const props = options();
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current.requestBranch('turn-3-assistant-3'));

    expect(props.branchFrom).toHaveBeenCalledWith('turn-3-assistant-3', 1);
    expect(result.current.sessionConfirm).toBeNull();
  });

  it('branches at the selected rewind point and dismisses the confirmation', () => {
    const props = options();
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current.requestRewind('turn-3-assistant-3', 2));
    act(() => result.current.requestBranch('turn-3-assistant-3'));

    expect(props.branchFrom).toHaveBeenCalledWith('turn-3-assistant-3', 1);
    expect(props.rewindTo).not.toHaveBeenCalled();
    expect(result.current.sessionConfirm).toBeNull();
    expect(result.current.saveSessionModalOpen).toBe(false);
  });

  it.each([true, false])('settles a branch without re-reading the saved-session list (ok=%s)', (ok) => {
    const props = options();
    const { rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
    (props.requestSessions as jest.Mock).mockClear();

    props.sessionActionResult = { action: 'branch', ok, message: 'Branch result.' };
    rerender();

    expect(props.requestSessions).not.toHaveBeenCalled();
    expect(props.onResult).toHaveBeenCalledWith(props.sessionActionResult);
  });

  it('settles session results, closes matching surfaces, and refreshes authoritatively', () => {
    const props = options();
    const { result, rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.openSaveSessionModal());
    expect(result.current.saveSessionModalOpen).toBe(true);

    props.sessionActionResult = {
      action: 'save',
      ok: true,
      message: 'Saved.'
    };
    rerender();

    expect(props.onResult).toHaveBeenCalledWith(props.sessionActionResult);
    expect(props.requestSessions).toHaveBeenLastCalledWith('');
    expect(props.consumeSessionActionResult).toHaveBeenCalledTimes(1);
    expect(result.current.saveSessionModalOpen).toBe(false);
  });

  it('keeps the save surface open and skips hidden-list refresh when save fails', () => {
    const props = options();
    const { result, rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.openSaveSessionModal());
    (props.requestSessions as jest.Mock).mockClear();

    props.sessionActionResult = {
      action: 'save',
      ok: false,
      message: 'Could not save.'
    };
    rerender();

    expect(result.current.saveSessionModalOpen).toBe(true);
    expect(props.onResult).toHaveBeenCalledWith(props.sessionActionResult);
    expect(props.requestSessions).not.toHaveBeenCalled();
    expect(props.consumeSessionActionResult).toHaveBeenCalledTimes(1);
  });

  it('closes the export sheet on success without refreshing the session index', () => {
    const props = options();
    const { result, rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.setSessionsMenuVisibility(true));
    act(() => result.current.openExportSessionModal());
    expect(result.current.sessionsMenuOpen).toBe(false);
    expect(result.current.exportSessionModalOpen).toBe(true);
    (props.requestSessions as jest.Mock).mockClear();

    props.sessionActionResult = {
      action: 'export',
      ok: true,
      message: 'Exported “Room” as Markdown to prose-minion/exports/room.md.'
    };
    rerender();

    expect(result.current.exportSessionModalOpen).toBe(false);
    expect(props.onResult).toHaveBeenCalledWith(props.sessionActionResult);
    expect(props.requestSessions).not.toHaveBeenCalled();
  });

  it('keeps the export sheet open when the export fails', () => {
    const props = options();
    const { result, rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
    act(() => result.current.openExportSessionModal());

    props.sessionActionResult = { action: 'export', ok: false, message: 'Could not export.' };
    rerender();

    expect(result.current.exportSessionModalOpen).toBe(true);
    expect(props.onResult).toHaveBeenCalledWith(props.sessionActionResult);
  });

  it('shows one session sheet at a time', () => {
    const props = options();
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => result.current.openExportSessionModal());
    act(() => result.current.openSaveSessionModal());
    expect(result.current.exportSessionModalOpen).toBe(false);
    expect(result.current.saveSessionModalOpen).toBe(true);

    act(() => result.current.openExportSessionModal());
    expect(result.current.saveSessionModalOpen).toBe(false);
    expect(result.current.exportSessionModalOpen).toBe(true);
  });

  it.each(['open', 'new'] as const)(
    'keeps the browser open and preserves its filter when %s fails',
    (action) => {
      const props = options({ sessionSearchQuery: 'chapter' });
      const { result, rerender } = renderHook(() => useWorkshopSessionSurfaces(props));
      act(() => result.current.openSessionBrowser());
      (props.requestSessions as jest.Mock).mockClear();

      props.sessionActionResult = {
        action,
        ok: false,
        message: `Could not ${action}.`
      };
      rerender();

      expect(result.current.sessionBrowserOpen).toBe(true);
      expect(props.requestSessions).toHaveBeenCalledWith();
      expect(props.requestSessions).not.toHaveBeenCalledWith('');
    }
  );

  it('routes shortcuts only outside editable controls and behind mutation gates', () => {
    const props = options();
    const { result } = renderHook(() => useWorkshopSessionSurfaces(props));

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', {
      key: 's', metaKey: true, bubbles: true
    })));
    expect(result.current.saveSessionModalOpen).toBe(true);

    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'n', metaKey: true, shiftKey: true, bubbles: true
    })));
    expect(props.resetSession).not.toHaveBeenCalled();
    input.remove();
  });
});
