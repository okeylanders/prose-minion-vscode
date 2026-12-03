/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MessageType, type CadenceDrawingView } from '@messages';
import { useCadence, type UseCadenceReturn } from '@hooks/domain/useCadence';
import { useScansionReport } from '@hooks/domain/useScansionReport';
import { CadencePanel } from '@components/metrics/cadence/CadencePanel';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

const source = { choice: 'selection' as const, fileName: 'tea-party.md', label: 'tea-party.md · lines 41–43 · 7 words selected', startLine: 41, endLine: 43, words: 7, bytes: 42 };
const sentence = (id: string, text: string) => ({
  id, text, start: 0, end: text.length, words: [], stress: '', syllables: 0, twin: null, terminal: 'none' as const, breaths: [], sags: [], pileups: []
});
const measurement: CadenceDrawingView = {
  id: 'snapshot-1', textIdentity: 'same', measurementIdentity: 'scan', source,
  sentences: [sentence('F1:S1', 'The Hatter poured the tea. '), sentence('F1:S2', 'Alice nodded.')]
};
const host = { source: 'extension.analysis', timestamp: 1 } as const;
const started = (snapshotId: string, excerpt: string, sourceLabel: string) =>
  ({ ...host, type: MessageType.CADENCE_SCANSION_STARTED as const, payload: { snapshotId, excerpt, sourceLabel } });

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
    expect(hook.result.current.sourceLabel).toBe(source.label);
    act(() => hook.result.current.run());
    expect(vscode.postMessage).toHaveBeenCalledTimes(1);
    const message = vscode.postMessage.mock.calls[0][0];
    expect(message).toMatchObject({
      type: MessageType.CADENCE_SCANSION_REPORT, source: 'webview.metrics.cadence',
      payload: { snapshotId: 'snapshot-1', contextText: 'The seal is broken.' }
    });
    expect(JSON.stringify(message)).not.toContain('Hatter');
    expect(onStarted).toHaveBeenCalledTimes(1);
    expect(hook.result.current.persistedState).toEqual({});
  });

  it('records for Copy and Save what the host says was read: the frozen passage with its breaks, and its own source', () => {
    const { hook } = setup({ contextText: 'The seal is broken.' });
    act(() => hook.result.current.run());
    // Nothing is rebuilt from sentence rows while the host's word is awaited.
    expect(hook.result.current.submission).toBeUndefined();
    act(() => hook.result.current.handleStarted(started('snapshot-1', 'The Hatter poured the tea.\n\nAlice nodded.', source.label)));
    expect(hook.result.current.submission).toEqual({
      toolName: 'writing_tools_scansion', excerpt: 'The Hatter poured the tea.\n\nAlice nodded.',
      context: 'The seal is broken.', relativePath: source.label, external: true
    });
  });

  it('takes only the answer for the run it is waiting on', () => {
    const { hook } = setup();
    act(() => hook.result.current.handleStarted(started('snapshot-1', 'stray', source.label)));
    expect(hook.result.current.submission).toBeUndefined();
    act(() => hook.result.current.run());
    act(() => hook.result.current.handleStarted(started('another', 'other passage', 'looking-glass.md · the whole file')));
    expect(hook.result.current.submission).toBeUndefined();
  });

  it('names no source for an untitled document, and forgets its record when the Assistant tab runs its own tool', () => {
    const { hook } = setup();
    act(() => hook.result.current.run());
    act(() => hook.result.current.handleStarted(started('snapshot-1', 'Alice nodded.', 'Untitled · line 1')));
    expect(hook.result.current.submission).toEqual({ toolName: 'writing_tools_scansion', excerpt: 'Alice nodded.', context: '', external: true });
    act(() => hook.result.current.clearSubmission());
    expect(hook.result.current.submission).toBeUndefined();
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
  const metrics = { source: 'extension.metrics.cadence' as const, timestamp: 1 };
  function start(scansion: { run: jest.Mock; canRun: boolean; busy: boolean; sourceLabel: string | undefined } | undefined) {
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
      act(() => state.handleMeasureResult({ ...metrics, type: MessageType.CADENCE_MEASURE_RESULT,
        payload: { requestId, status: 'measured', snapshot: measurement, project: { available: true, storedCount: 0, entries: [] } } }));
    };
    const editorMovesTo = (fileName: string) => {
      const request = vscode.postMessage.mock.calls.map(([m]) => m).filter(m => m.type === MessageType.CADENCE_SOURCE_REQUEST).at(-1)!;
      act(() => state.handleSource({ ...metrics, type: MessageType.CADENCE_SOURCE, payload: {
        requestId: request.payload.requestId, source: request.payload.source, status: 'ready',
        preview: { choice: 'selection', fileName, label: `${fileName} · lines 1–9 · 80 words selected`, startLine: 1, endLine: 9, words: 80, bytes: 400 }
      } } as never));
    };
    return { measure, editorMovesTo };
  }
  const frozenLine = () => document.querySelector('[data-cadence-scansion-source]')?.textContent;

  it('appears once a passage is measured, names the frozen passage, and runs the tool', () => {
    const scansion = { run: jest.fn(), canRun: true, busy: false, sourceLabel: source.label };
    const ui = start(scansion);
    expect(screen.queryByRole('button', { name: 'Scansion Report' })).toBeNull();
    expect(frozenLine()).toBeUndefined();
    ui.measure();
    const button = screen.getByRole('button', { name: 'Scansion Report' });
    const described = document.getElementById(button.getAttribute('aria-describedby')!)?.textContent;
    expect(described).toContain(`Reads the measured passage: ${source.label}.`);
    expect(described).toContain('opens in the Assistant tab');
    expect(frozenLine()).toBe(`Scansion Report reads what was measured: ${source.label}`);
    fireEvent.click(button);
    expect(scansion.run).toHaveBeenCalledTimes(1);
  });

  it('still names the measured passage when the editor has moved to another file without a new measurement', () => {
    const ui = start({ run: jest.fn(), canRun: true, busy: false, sourceLabel: source.label });
    ui.measure();
    ui.editorMovesTo('looking-glass.md');
    // The live source line follows the editor; the report's line and description stay with what was measured.
    expect(document.querySelector('.pm-cad-source-line:not([data-cadence-scansion-source])')?.textContent).toContain('looking-glass.md');
    expect(frozenLine()).toBe(`Scansion Report reads what was measured: ${source.label}`);
    const button = screen.getByRole('button', { name: 'Scansion Report' });
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toContain(`Reads the measured passage: ${source.label}.`);
  });

  it('stays focusable and says why while another analysis runs', () => {
    const scansion = { run: jest.fn(), canRun: false, busy: true, sourceLabel: source.label };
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
    expect(frozenLine()).toBeUndefined();
  });
});
