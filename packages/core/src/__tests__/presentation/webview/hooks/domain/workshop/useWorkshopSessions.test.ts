/** @jest-environment jsdom */

import { act, renderHook } from '@testing-library/react';
import { useWorkshopSessions } from '@hooks/domain/workshop/useWorkshopSessions';
import { WorkshopRoomReplacementPort } from '@hooks/domain/workshop/useWorkshopRoom';
import {
  MessageType,
  WorkshopSessionActionResultMessage,
  WorkshopSessionRecoveryNoticeMessage
} from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

import { useVSCodeApi } from '@hooks/useVSCodeApi';

describe('useWorkshopSessions', () => {
  beforeEach(() => {
    (useVSCodeApi as jest.Mock).mockReturnValue(createMockVSCode());
  });

  afterEach(() => jest.clearAllMocks());

  it('owns named-session posts independently of room state', () => {
    const replacement: WorkshopRoomReplacementPort = {
      clearStatus: jest.fn(),
      beginReplacement: jest.fn(() => ({ turns: [], totalTurns: 0, errorMessage: '' })),
      restoreReplacement: jest.fn()
    };
    const { result } = renderHook(() => useWorkshopSessions(replacement));
    const vscode = useVSCodeApi() as ReturnType<typeof createMockVSCode>;

    act(() => {
      result.current.saveSession('Room');
      result.current.openSession('saved-1');
      result.current.renameSession('saved-1', 'Renamed');
      result.current.deleteSession('saved-1');
    });

    expect(vscode.postMessage.mock.calls.map(([message]) => message.type)).toEqual([
      MessageType.WORKSHOP_SAVE_SESSION,
      MessageType.WORKSHOP_OPEN_SESSION,
      MessageType.WORKSHOP_RENAME_SESSION,
      MessageType.WORKSHOP_DELETE_SESSION
    ]);
  });

  it('posts a rewind without resetting the room optimistically, and settles on its result', () => {
    const replacement: WorkshopRoomReplacementPort = {
      clearStatus: jest.fn(),
      beginReplacement: jest.fn(() => ({ turns: [], totalTurns: 0, errorMessage: '' })),
      restoreReplacement: jest.fn()
    };
    const { result } = renderHook(() => useWorkshopSessions(replacement));
    const vscode = useVSCodeApi() as ReturnType<typeof createMockVSCode>;

    act(() => result.current.rewindTo('turn-4-assistant-9'));

    expect(vscode.postMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageType.WORKSHOP_REWIND_SESSION,
      payload: { turnId: 'turn-4-assistant-9' }
    }));
    // The host snapshot replaces the thread; nothing is cleared ahead of it.
    expect(replacement.beginReplacement).not.toHaveBeenCalled();
    expect(result.current.sessionActionPending).toBe('rewind');

    const settled: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'rewind', ok: true, message: 'Rewound: 2 turns removed.' },
      timestamp: 1
    };
    act(() => result.current.handleSessionActionResult(settled));
    expect(result.current.sessionActionPending).toBeUndefined();
    expect(result.current.sessionActionResult).toEqual(settled.payload);
  });

  it('posts a branch without resetting the room optimistically, and settles on its result', () => {
    const replacement: WorkshopRoomReplacementPort = {
      clearStatus: jest.fn(),
      beginReplacement: jest.fn(() => ({ turns: [], totalTurns: 0, errorMessage: '' })),
      restoreReplacement: jest.fn()
    };
    const { result } = renderHook(() => useWorkshopSessions(replacement));
    const vscode = useVSCodeApi() as ReturnType<typeof createMockVSCode>;

    act(() => result.current.branchFrom('turn-4-assistant-9', 7));

    expect(vscode.postMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageType.WORKSHOP_BRANCH_SESSION,
      source: 'webview.workshop',
      payload: { turnId: 'turn-4-assistant-9', roomRevision: 7 }
    }));
    expect(replacement.clearStatus).toHaveBeenCalledTimes(1);
    expect(replacement.beginReplacement).not.toHaveBeenCalled();
    expect(result.current.sessionActionPending).toBe('branch');

    const settled: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'branch', ok: true, message: 'Opened an unsaved branch in a new Workshop tab.' },
      timestamp: 1
    };
    act(() => result.current.handleSessionActionResult(settled));
    expect(result.current.sessionActionPending).toBeUndefined();
    expect(result.current.sessionActionResult).toEqual(settled.payload);
  });

  it('posts an export without touching the room, and settles on its result', () => {
    const replacement: WorkshopRoomReplacementPort = {
      clearStatus: jest.fn(),
      beginReplacement: jest.fn(() => ({ turns: [], totalTurns: 0, errorMessage: '' })),
      restoreReplacement: jest.fn()
    };
    const { result } = renderHook(() => useWorkshopSessions(replacement));
    const vscode = useVSCodeApi() as ReturnType<typeof createMockVSCode>;

    act(() => result.current.exportSession('html', 'Dock scene'));

    expect(vscode.postMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: MessageType.WORKSHOP_EXPORT_SESSION,
      source: 'webview.workshop',
      payload: { format: 'html', title: 'Dock scene' }
    }));
    expect(replacement.clearStatus).not.toHaveBeenCalled();
    expect(replacement.beginReplacement).not.toHaveBeenCalled();
    expect(result.current.sessionActionPending).toBe('export');

    const settled: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      payload: { action: 'export', ok: true, message: 'Exported “Dock scene”.' },
      timestamp: 1
    };
    act(() => result.current.handleSessionActionResult(settled));
    expect(result.current.sessionActionPending).toBeUndefined();
    expect(result.current.sessionActionResult).toEqual(settled.payload);
  });

  it('restores the exact room snapshot when New Session is rejected', () => {
    const snapshot = {
      turns: [{ id: 'prior' } as never],
      totalTurns: 9,
      errorMessage: 'Keep the prior room error visible.'
    };
    const replacement: WorkshopRoomReplacementPort = {
      clearStatus: jest.fn(),
      beginReplacement: jest.fn(() => snapshot),
      restoreReplacement: jest.fn()
    };
    const { result } = renderHook(() => useWorkshopSessions(replacement));

    act(() => result.current.resetSession('carry'));
    expect(replacement.beginReplacement).toHaveBeenCalledTimes(1);
    expect(result.current.sessionActionPending).toBe('new');

    const failure: WorkshopSessionActionResultMessage = {
      type: MessageType.WORKSHOP_SESSION_ACTION_RESULT,
      source: 'extension.workshop',
      timestamp: 1,
      payload: { action: 'new', ok: false, message: 'Could not replace the room.' }
    };
    act(() => result.current.handleSessionActionResult(failure));

    expect(replacement.restoreReplacement).toHaveBeenCalledWith(snapshot);
    expect(result.current.sessionActionPending).toBeUndefined();
  });

  it('queues recovery notices in order, deduplicates them, and consumes one at a time', () => {
    const replacement: WorkshopRoomReplacementPort = {
      clearStatus: jest.fn(),
      beginReplacement: jest.fn(() => ({ turns: [], totalTurns: 0, errorMessage: '' })),
      restoreReplacement: jest.fn()
    };
    const { result } = renderHook(() => useWorkshopSessions(replacement));
    const notice = (
      code: string,
      configId: string
    ): WorkshopSessionRecoveryNoticeMessage => ({
      type: MessageType.WORKSHOP_SESSION_RECOVERY_NOTICE,
      source: 'extension.workshop',
      timestamp: 1,
      payload: {
        code,
        configId,
        widgetId: 'lexical-gravity',
        message: `Recovered ${configId}`
      }
    });

    act(() => {
      result.current.handleSessionRecoveryNotice(notice('v1', 'wc-1'));
      result.current.handleSessionRecoveryNotice(notice('v1', 'wc-1'));
      result.current.handleSessionRecoveryNotice(notice('v1', 'wc-2'));
    });

    expect(result.current.recoveryNotices.map((notice) => 'configId' in notice ? notice.configId : undefined))
      .toEqual(['wc-1', 'wc-2']);
    act(() => result.current.consumeRecoveryNotice());
    expect(result.current.recoveryNotices.map((notice) => 'configId' in notice ? notice.configId : undefined))
      .toEqual(['wc-2']);
  });
});
