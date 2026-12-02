/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MessageType, type CadenceDrawingView, type CadencePronunciationSheetView } from '@messages';
import { useCadence, type UseCadenceReturn } from '@hooks/domain/useCadence';
import { CadencePanel } from '@components/metrics/cadence/CadencePanel';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

const source = { choice: 'selection' as const, fileName: 'tea-party.md', label: 'tea-party.md · line 41 · 1 word selected', startLine: 41, endLine: 41, words: 1, bytes: 12 };
const project = { available: true, storedCount: 0, entries: [] };
const sheet: CadencePronunciationSheetView = { editId: 'edit-1', target: { kind: 'word', sentenceId: 'F1:S1', wordOrdinal: 1 }, word: 'Quillaby', spelling: 'Quillaby’s', stress: '???', available: true, canRemove: false };
const drawing = (saved = false): CadenceDrawingView => ({ id: saved ? 'new' : 'old', textIdentity: 'same', source, sentences: [{
  id: 'F1:S1', text: 'Quillaby’s.', start: 0, end: 11, words: [{ spelling: 'Quillaby’s', start: 0, end: 10, stress: saved ? '100' : '???', origin: saved ? 'project' : 'fallback' }],
  stress: saved ? '100' : '???', syllables: 3, twin: null, terminal: saved ? 'weak' : 'unknown', breaths: [{start: 0, end: 11, syllables: 3}], sags: [], pileups: []
}] });

const button = (name: string) => screen.getByRole('button', { name });
const host = { source: 'extension.metrics.cadence' as const, timestamp: 1 };
function start() {
  const vscode = createMockVSCode();
  let state!: UseCadenceReturn;
  const Harness = () => {
    state = useCadence(vscode);
    return <CadencePanel cadence={state} />;
  };
  render(<Harness />);
  const last = () => vscode.postMessage.mock.calls.at(-1)![0];
  const requestId = () => last().payload.requestId as string;
  function measured() {
    fireEvent.click(button('Measure'));
    act(() => state.handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT,
      payload: { requestId: requestId(), status: 'measured', snapshot: drawing(), project } }));
  }
  return { state: () => state, vscode, last, requestId, measured };
}

it('previews without scanning, waits for Measure, describes first load and shows an actionable refusal in the source box', () => {
  const ui = start();
  expect(ui.last().type).toBe(MessageType.CADENCE_SOURCE_REQUEST);
  expect(document.getElementById(button('Measure').getAttribute('aria-describedby')!)?.textContent).toBe('Measuring is instant and free. It never calls a model.');
  expect(screen.getByText('Nothing measured yet.')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Read the selection' }).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('tab', { name: 'Read the active file' }));
  expect(ui.last().payload.source).toBe('file');
  expect(ui.vscode.postMessage.mock.calls.every(([m]) => m.type === MessageType.CADENCE_SOURCE_REQUEST)).toBe(true);
  fireEvent.click(button('Measure'));
  expect(button('Measuring…').getAttribute('aria-disabled')).toBe('true');
  expect(screen.getByRole('status').textContent).toBe('Loading the pronunciation table…');
  const calls = ui.vscode.postMessage.mock.calls.length;
  fireEvent.click(button('Measuring…'));
  expect(ui.vscode.postMessage).toHaveBeenCalledTimes(calls);
  const message = 'This file is too long to measure at once: about 14,200 words. Cadence reads up to about 11,000 words (64 KiB) at a time. Select one chapter or one passage, then Measure.';
  act(() => ui.state().handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT, payload: { requestId: ui.requestId(), status: 'refused', reason: 'tooLong', message } }));
  expect(screen.getByRole('alert').textContent).toBe(message);
  expect(screen.getByRole('alert').closest('.input-container')).toBeTruthy();
  expect(screen.getByText('Nothing measured.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Copy the measures as text' })).toBeNull();
});

it('opens the inline sheet, preserves the frozen header and returns focus to the same word on cancel or successful save', () => {
  const ui = start();
  ui.measured();
  fireEvent.click(screen.getByRole('tab', { name: 'Read the active file' }));
  const preview = { ...source, choice: 'activeFile' as const, fileName: 'next.md', label: 'next.md · the whole file' };
  act(() => ui.state().handleSource({ ...host, type: MessageType.CADENCE_SOURCE, payload: { requestId: ui.requestId(), source: 'file', status: 'ready', preview } }));
  expect(screen.getByText('next.md').parentElement?.textContent).toBe(preview.label);
  expect(screen.getByRole('heading', { name: 'tea-party.md · line 41' })).toBeTruthy();
  expect(screen.getByText('1 sentence · 3 syllables · 1 word')).toBeTruthy();
  fireEvent.click(button('Copy the measures as text'));
  expect(ui.last().payload.snapshotId).toBe('old');
  const edit = () => act(() => ui.state().handleActionResult({ ...host, type: MessageType.CADENCE_ACTION_RESULT, payload: { requestId: ui.requestId(), status: 'editing', sheet } }));
  fireEvent.click(button('Say how it’s stressed'));
  expect(ui.last().payload.target).toEqual(sheet.target);
  edit();
  expect(screen.getByRole('group', { name: 'How Quillaby is stressed' }).closest('li')).toBeTruthy();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.activeElement).toBe(button('Say how Quillaby’s is stressed'));
  fireEvent.click(button('Say how Quillaby’s is stressed'));
  edit();
  fireEvent.click(button('Save for this project'));
  expect(ui.last().payload).toMatchObject({ snapshotId: 'old', editId: 'edit-1', intent: 'save', pattern: '1 0 0' });
  const list = { available: true, storedCount: 1, entries: [{ word: 'Quillaby', entryId: 'entry-1', stress: '100' }] };
  act(() => ui.state().handleActionResult({ ...host, type: MessageType.CADENCE_ACTION_RESULT,
    payload: { requestId: ui.requestId(), status: 'saved', target: sheet.target, snapshot: drawing(true), project: list } }));
  expect(document.activeElement?.getAttribute('data-cadence-word')).toBe('F1:S1/1');
  expect(document.activeElement?.closest('.is-project')).toBeTruthy();
  expect(screen.getByText('Pronunciations in this project (1)')).toBeTruthy();
  fireEvent.click(button('Edit Quillaby'));
  expect(ui.last().payload).toMatchObject({ snapshotId: 'new', intent: 'open', target: { kind: 'entry', entryId: 'entry-1' } });
  const entry = { ...sheet, target: { kind: 'entry' as const, entryId: 'entry-1' }, canRemove: true, stress: '100' };
  act(() => ui.state().handleActionResult({ ...host, type: MessageType.CADENCE_ACTION_RESULT,
    payload: { requestId: ui.requestId(), status: 'editing', sheet: entry } }));
  fireEvent.click(button('Cancel'));
  expect(document.activeElement).toBe(button('Edit Quillaby'));
  fireEvent.click(button('Remove Quillaby'));
  act(() => ui.state().handleActionResult({ ...host, type: MessageType.CADENCE_ACTION_RESULT,
    payload: { requestId: ui.requestId(), status: 'editing', sheet: entry } }));
  expect(ui.last().payload).toMatchObject({ snapshotId: 'new', intent: 'remove', editId: 'edit-1' });
});

const refusals = [
  ['emptySelection', 'Nothing is selected. Select a passage in the editor, then Measure.'],
  ['noEditor', 'No file is open. Open a file, then Measure.'],
  ['noSentences', 'There is nothing to measure here: no sentences were found.'],
  ['unavailable', "Cadence couldn't load its pronunciation table. Try Measure again."]
] as const;
it.each(refusals)('shows the %s refusal at the source box and clears the earlier results', (reason, message) => {
  const ui = start();
  ui.measured();
  fireEvent.click(button('Measure again'));
  act(() => ui.state().handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT, payload: { requestId: ui.requestId(), status: 'refused', reason, message } }));
  expect(screen.getByRole('alert').textContent).toBe(message);
  expect(screen.getByRole('alert').closest('.input-container')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Copy the measures as text' })).toBeNull();
});
