/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MessageType, type CadenceDrawingView } from '@messages';
import { useCadence, type UseCadenceReturn } from '@hooks/domain/useCadence';
import { useScansionReport } from '@hooks/domain/useScansionReport';
import { CadencePanel } from '@components/metrics/cadence/CadencePanel';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

const source = { choice: 'selection' as const, fileName: 'tea-party.md', label: 'tea-party.md · line 41', startLine: 41, endLine: 41, words: 5, bytes: 30 };
const sentence = (id: string, text: string) => ({
  id, text, start: 0, end: text.length, words: [], stress: '', syllables: 0, twin: null, terminal: 'none' as const, breaths: [], sags: [], pileups: []
});
const measurement: CadenceDrawingView = {
  id: 'snapshot-1', textIdentity: 'same', measurementIdentity: 'scan', source,
  sentences: [sentence('F1:S1', 'The Hatter poured the tea. '), sentence('F1:S2', 'Alice nodded.')]
};

describe('useScansionReport', () => {
  const setup = (over: Partial<Parameters<typeof useScansionReport>[0]> = {}) => {
    const vscode = createMockVSCode();
    const onStarted = jest.fn();
    const hook = renderHook(() => useScansionReport({ vscode, measurement, contextText: '', analysisBusy: false, onStarted, ...over }));
    return { vscode, onStarted, hook };
  };

  it('names the measurement by id, carries the context brief, and never sends the passage', () => {
    const { vscode, onStarted, hook } = setup({ contextText: 'The seal is broken.' });
    expect(hook.result.current.canRun).toBe(true);
    act(() => hook.result.current.run());
    expect(vscode.postMessage).toHaveBeenCalledTimes(1);
    const message = vscode.postMessage.mock.calls[0][0];
    expect(message).toMatchObject({
      type: MessageType.CADENCE_SCANSION_REPORT, source: 'webview.metrics.cadence',
      payload: { snapshotId: 'snapshot-1', contextText: 'The seal is broken.' }
    });
    expect(JSON.stringify(message)).not.toContain('Hatter');
    expect(onStarted).toHaveBeenCalledTimes(1);
    // Copy and Save in the Assistant tab get the run's own excerpt, not whatever its text box holds.
    expect(hook.result.current.submission).toEqual({
      toolName: 'writing_tools_scansion', excerpt: 'The Hatter poured the tea. Alice nodded.',
      context: 'The seal is broken.', relativePath: 'tea-party.md'
    });
    expect(hook.result.current.persistedState).toEqual({});
  });

  it('leaves a blank context out', () => {
    const { vscode, hook } = setup({ contextText: '   ' });
    act(() => hook.result.current.run());
    expect(vscode.postMessage.mock.calls[0][0].payload).toEqual({ snapshotId: 'snapshot-1' });
  });

  it.each([
    ['nothing is measured', { measurement: undefined }],
    ['an analysis is already running', { analysisBusy: true }]
  ])('does nothing while %s', (_, over) => {
    const { vscode, onStarted, hook } = setup(over);
    expect(hook.result.current.canRun).toBe(false);
    act(() => hook.result.current.run());
    expect(vscode.postMessage).not.toHaveBeenCalled();
    expect(onStarted).not.toHaveBeenCalled();
  });
});

describe('the Cadence tab\'s Scansion Report button', () => {
  const host = { source: 'extension.metrics.cadence' as const, timestamp: 1 };
  function start(scansion: { run: jest.Mock; canRun: boolean; busy: boolean } | undefined) {
    const vscode = createMockVSCode();
    let state!: UseCadenceReturn;
    const Harness = () => {
      state = useCadence(vscode);
      return <CadencePanel cadence={state} scansion={scansion} />;
    };
    render(<Harness />);
    const measure = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Measure' }));
      const requestId = vscode.postMessage.mock.calls.at(-1)![0].payload.requestId as string;
      act(() => state.handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT,
        payload: { requestId, status: 'measured', snapshot: measurement, project: { available: true, storedCount: 0, entries: [] } } }));
    };
    return { measure };
  }

  it('appears once a passage is measured, says where the report opens, and runs the tool', () => {
    const scansion = { run: jest.fn(), canRun: true, busy: false };
    const ui = start(scansion);
    expect(screen.queryByRole('button', { name: 'Scansion Report' })).toBeNull();
    ui.measure();
    const button = screen.getByRole('button', { name: 'Scansion Report' });
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toContain('opens in the Assistant tab');
    fireEvent.click(button);
    expect(scansion.run).toHaveBeenCalledTimes(1);
  });

  it('stays focusable and says why while another analysis runs', () => {
    const scansion = { run: jest.fn(), canRun: false, busy: true };
    const ui = start(scansion);
    ui.measure();
    const button = screen.getByRole('button', { name: 'Scansion Report' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('An analysis is already running in the Assistant tab.');
    fireEvent.click(button);
    expect(scansion.run).not.toHaveBeenCalled();
  });

  it('is absent where no action is given, so the panel is as it was', () => {
    const ui = start(undefined);
    ui.measure();
    expect(screen.queryByRole('button', { name: 'Scansion Report' })).toBeNull();
  });
});
