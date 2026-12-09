/** @jest-environment jsdom */

/**
 * Copy and Save for a Scansion Report the Cadence tab started (PR #360 P2):
 * the record is the measured passage and its own source, never whatever the
 * Assistant tab's text box or the editor's selection holds when it is saved.
 */

import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AnalysisTab } from '@components/tabs/AnalysisTab';
import { useAnalysis, type UseAnalysisReturn } from '@hooks/domain/useAnalysis';
import { useContext } from '@hooks/domain/useContext';
import { useRecentWorkshopSessions, useUnsavedWorkshopSessions } from '@hooks/domain/useWorkshopSessions';
import { useModelsSettings } from '@hooks/domain/useModelsSettings';
import { useSelection, type UseSelectionReturn } from '@hooks/domain/useSelection';
import { useSettings } from '@hooks/domain/useSettings';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { MessageType } from '@messages';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

type Submission = React.ComponentProps<typeof AnalysisTab>['externalSubmission'];
const measuredA = 'The Hatter poured the tea.\n\nAlice nodded.';

describe('AnalysisTab Copy and Save for a Cadence-tab Scansion Report', () => {
  let vscode: ReturnType<typeof createMockVSCode>;
  let analysis!: UseAnalysisReturn;
  let selection!: UseSelectionReturn;
  const onOwnSubmission = jest.fn();

  // eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
  function Harness({ submission }: { submission: Submission }) {
    analysis = useAnalysis();
    selection = useSelection();
    const context = useContext();
    const modelsSettings = useModelsSettings();
    const settings = useSettings();
    return (
      <AnalysisTab
        vscode={vscode} analysis={analysis} context={context} selection={selection}
        modelsSettings={modelsSettings} settings={settings}
        recentSessions={useRecentWorkshopSessions()} unsavedSessions={useUnsavedWorkshopSessions()}
        onManageUnsavedSessions={settings.open}
        externalSubmission={submission} onOwnSubmission={onOwnSubmission}
      />
    );
  }

  const host = { source: 'extension.test', timestamp: 1 } as const;
  /** The report arrives, and the editor has since moved to file B with its own selection. */
  function reportThenMoveToB(submission: Submission) {
    render(<Harness submission={submission} />);
    act(() => analysis.handleAnalysisResult({ ...host, type: MessageType.ANALYSIS_RESULT, payload: { result: 'REPORT', toolName: 'writing_tools_scansion' } }));
    act(() => {
      selection.handleSelectionUpdated({
        ...host, type: MessageType.SELECTION_UPDATED,
        payload: { text: 'Text selected in file B.', sourceUri: 'file:///b/looking-glass.md', relativePath: 'looking-glass.md' }
      }, jest.fn());
    });
    vscode.postMessage.mockClear();
  }
  const sent = (type: MessageType) => vscode.postMessage.mock.calls.map(([message]) => message).find(message => message.type === type);

  beforeEach(() => {
    vscode = createMockVSCode();
    (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
    onOwnSubmission.mockClear();
  });

  it('saves the measured excerpt with its breaks and its own source, not file B', () => {
    reportThenMoveToB({ toolName: 'writing_tools_scansion', excerpt: measuredA, context: 'The seal is broken.', relativePath: 'tea-party.md · lines 2–4', external: true });
    fireEvent.click(screen.getByRole('button', { name: 'Save analysis' }));
    const metadata = sent(MessageType.SAVE_RESULT).payload.metadata;
    expect(metadata).toMatchObject({ excerpt: measuredA, context: 'The seal is broken.', relativePath: 'tea-party.md · lines 2–4' });
    expect(metadata.sourceFileUri).toBeUndefined();
    expect(JSON.stringify(metadata)).not.toContain('looking-glass');
  });

  it('copies the measured excerpt, not the Assistant tab\'s text box', () => {
    reportThenMoveToB({ toolName: 'writing_tools_scansion', excerpt: measuredA, context: '', relativePath: 'tea-party.md · lines 2–4', external: true });
    fireEvent.click(screen.getByRole('button', { name: 'Copy analysis' }));
    const content = sent(MessageType.COPY_RESULT).payload.content as string;
    expect(content).toContain(`# Excerpt\n\n${measuredA}\n`);
    expect(content).not.toContain('file B');
  });

  it('names no source at all for an untitled measured passage', () => {
    reportThenMoveToB({ toolName: 'writing_tools_scansion', excerpt: 'Alice nodded.', context: '', external: true });
    fireEvent.click(screen.getByRole('button', { name: 'Save analysis' }));
    const metadata = sent(MessageType.SAVE_RESULT).payload.metadata;
    expect(metadata.excerpt).toBe('Alice nodded.');
    expect(metadata.sourceFileUri).toBeUndefined();
    expect(metadata.relativePath).toBeUndefined();
  });

  it('tells the Cadence hook when the Assistant tab starts a run of its own', () => {
    reportThenMoveToB({ toolName: 'writing_tools_scansion', excerpt: measuredA, context: '', external: true });
    fireEvent.click(screen.getByRole('button', { name: /Gestures/ }));
    expect(onOwnSubmission).toHaveBeenCalledTimes(1);
  });

  it('never pairs a later Assistant-tab result with the measured passage after the tab is left and reopened', () => {
    // As App wires it: the hook's record is dropped when the Assistant tab starts its own run.
    // eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
    function AppLike({ assistantOpen }: { assistantOpen: boolean }) {
      const [submission, setSubmission] = React.useState<Submission>({
        toolName: 'writing_tools_scansion', excerpt: measuredA, context: 'The seal is broken.', relativePath: 'tea-party.md · lines 2–4', external: true
      });
      onOwnSubmission.mockImplementation(() => setSubmission(undefined));
      // The hooks live above the tab, as in App, so a result outlives the tab's unmount.
      analysis = useAnalysis();
      selection = useSelection();
      const context = useContext();
      const modelsSettings = useModelsSettings();
      const settings = useSettings();
      const recentSessions = useRecentWorkshopSessions();
      const unsavedSessions = useUnsavedWorkshopSessions();
      return assistantOpen ? (
        <AnalysisTab
          vscode={vscode} analysis={analysis} context={context} selection={selection}
          modelsSettings={modelsSettings} settings={settings} recentSessions={recentSessions} unsavedSessions={unsavedSessions}
          onManageUnsavedSessions={settings.open} externalSubmission={submission} onOwnSubmission={onOwnSubmission}
        />
      ) : null;
    }
    const ui = render(<AppLike assistantOpen />);
    act(() => analysis.handleAnalysisResult({ ...host, type: MessageType.ANALYSIS_RESULT, payload: { result: 'SCANSION OF A', toolName: 'writing_tools_scansion' } }));
    act(() => {
      selection.handleSelectionUpdated({
        ...host, type: MessageType.SELECTION_UPDATED,
        payload: { text: 'Text selected in file B.', sourceUri: 'file:///b/looking-glass.md', relativePath: 'looking-glass.md' }
      }, jest.fn());
    });
    fireEvent.click(screen.getByRole('button', { name: /Gestures/ }));
    act(() => analysis.handleAnalysisResult({ ...host, type: MessageType.ANALYSIS_RESULT, payload: { result: 'GESTURES OF B', toolName: 'writing_tools_gestures' } }));
    ui.rerender(<AppLike assistantOpen={false} />);
    ui.rerender(<AppLike assistantOpen />);
    vscode.postMessage.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Save analysis' }));
    const saved = sent(MessageType.SAVE_RESULT).payload;
    expect(JSON.stringify(saved)).not.toContain('Hatter');
    expect(JSON.stringify(saved)).not.toContain('tea-party');
    expect(saved.metadata.context).not.toBe('The seal is broken.');
  });
});
