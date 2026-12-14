/** @jest-environment jsdom */

/**
 * useWorkshopExportDiagrams (ADR 2026-12-09 D7; release review P3-6): each
 * diagram has its own outcome, and the answer always goes back inside the
 * host's wait: a render still running when it is due is `not-rendered`, the
 * diagrams after it are not started, and the ones before it keep theirs.
 */

import { act, renderHook } from '@testing-library/react';
import { MessageType } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');
jest.mock('@components/workshop/drawings/workshopMermaidDrawing', () => ({ renderWorkshopMermaid: jest.fn() }));

import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { renderWorkshopMermaid } from '@components/workshop/drawings/workshopMermaidDrawing';
import { useWorkshopExportDiagrams } from '@hooks/domain/workshop/useWorkshopExportDiagrams';

const render = renderWorkshopMermaid as jest.Mock;
const request = (sources: unknown[]) => ({
  type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_REQUEST, source: 'extension', timestamp: 1, payload: { requestId: 'r-1', sources }
}) as never;

describe('useWorkshopExportDiagrams', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  const answers = () => vscode.postMessage.mock.calls
    .map(([message]: [{ type: MessageType; payload: { requestId: string; diagrams: unknown[] } }]) => message)
    .filter((message) => message.type === MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT);

  beforeEach(() => {
    jest.useFakeTimers();
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    render.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it('answers each diagram, the unreadable one too, and persists nothing', async () => {
    render.mockResolvedValueOnce({ kind: 'rendered', svg: '<svg/>' }).mockResolvedValueOnce({ kind: 'not-drawn', reason: 'unsupported-diagram' });
    const { result } = renderHook(() => useWorkshopExportDiagrams());
    expect(result.current.persistedState).toEqual({});
    act(() => result.current.handleRequest(request(['flowchart LR\n A', 42, 'pie'])));
    await act(async () => { await jest.advanceTimersByTimeAsync(0); });
    expect(answers()).toHaveLength(1);
    expect(answers()[0].payload).toEqual({
      requestId: 'r-1',
      diagrams: [{ svg: '<svg/>' }, { reason: 'unreadable' }, { reason: 'unsupported-diagram' }]
    });
  });

  it('answers before the host stops waiting when a render hangs, keeping what was drawn', async () => {
    render.mockResolvedValueOnce({ kind: 'rendered', svg: '<svg/>' }).mockReturnValueOnce(new Promise(() => undefined));
    const { result } = renderHook(() => useWorkshopExportDiagrams());
    act(() => result.current.handleRequest(request(['flowchart LR\n A', 'sequenceDiagram\n A->>B: hi', 'mindmap\n root'])));
    await act(async () => { await jest.advanceTimersByTimeAsync(PROMPT_BUDGETS.workshopDrawings.exportWaitMs - 1); });
    expect(answers()).toHaveLength(1);
    expect(answers()[0].payload.diagrams).toEqual([{ svg: '<svg/>' }, { reason: 'not-rendered' }, { reason: 'not-rendered' }]);
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('reads a render that fails outright as not rendered', async () => {
    render.mockRejectedValueOnce(new Error('chunk failed'));
    const { result } = renderHook(() => useWorkshopExportDiagrams());
    act(() => result.current.handleRequest(request(['flowchart LR\n A'])));
    await act(async () => { await jest.advanceTimersByTimeAsync(0); });
    expect(answers()[0].payload.diagrams).toEqual([{ reason: 'not-rendered' }]);
  });
});
