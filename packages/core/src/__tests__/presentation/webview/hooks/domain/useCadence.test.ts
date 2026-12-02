/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import {
  MessageType, type CadenceActionResultPayload, type CadenceDrawingView, type CadenceMeasureResultPayload,
  type CadencePronunciationTarget, type CadenceSourcePayload
} from '@messages';
import { useCadence } from '@hooks/domain/useCadence';

const { CADENCE_SOURCE_REQUEST, CADENCE_MEASURE, CADENCE_EDIT_PRONUNCIATION, CADENCE_COPY, CADENCE_SHOW_SENTENCE } = MessageType;
const selection = { choice: 'selection', fileName: 'tea.md', startLine: 2, endLine: 3, words: 2, bytes: 10,
  label: 'tea.md · lines 2–3 · 2 words selected' } as const;
const drawing = (id: string): CadenceDrawingView => ({ id, source: selection, sentences: [], textIdentity: 'host-only-match', measurementIdentity: 'held-scan' });
const entry = { entryId: 'held-entry', word: 'Quillaby', stress: '100' };
const project = { available: true, storedCount: 1, entries: [entry] };
const target: CadencePronunciationTarget = { kind: 'word', sentenceId: 'F1:S2', wordOrdinal: 3 };
const entryTarget: CadencePronunciationTarget = { kind: 'entry', entryId: entry.entryId };
const sheet = { target, editId: 'held-revision', word: 'Quillaby', stress: '???', available: true, canRemove: true };
const meta = { timestamp: 1, source: 'extension.metrics' } as const;

function setup(persisted?: unknown) {
  const port = { getState: () => persisted, postMessage: jest.fn() };
  const hook = renderHook(() => useCadence(port));
  const get = () => hook.result.current;
  const last = () => port.postMessage.mock.calls.at(-1)![0];
  const source = (payload: CadenceSourcePayload) => act(() => get().handleSource({ ...meta, type: MessageType.CADENCE_SOURCE, payload }));
  const answer = (payload: CadenceMeasureResultPayload) => act(() => get().handleMeasureResult({
    ...meta, type: MessageType.CADENCE_MEASURE_RESULT, payload
  }));
  const action = (payload: CadenceActionResultPayload) => act(() => get().handleActionResult({
    ...meta, type: MessageType.CADENCE_ACTION_RESULT, payload
  }));
  const measure = () => { act(() => get().measure()); return last().payload.requestId as string; };
  const measured = (id = 'held-old') => answer({ status: 'measured', requestId: measure(), snapshot: drawing(id), project });
  const open = () => {
    act(() => get().openSheet(target));
    action({ status: 'editing', requestId: last().payload.requestId, sheet });
  };
  return { port, get, last, source, answer, action, measure, measured, open, unmount: hook.unmount };
}

describe('useCadence', () => {
  it('restores only the five preferences, normalizes malformed state and waits for an explicit Measure', () => {
    const a = setup({ cadenceSource: 'old-mode', cadenceOverlays: { twins: false, breaths: 'off' },
      measurement: drawing('stale'), sheet, project, preview: selection, refusal: 'stale', cadenceKeyOpen: false });
    expect(a.port.postMessage).not.toHaveBeenCalled();
    expect(a.get().persistedState).toEqual({ cadenceSource: 'selection',
      cadenceOverlays: { twins: false, sags: true, breaths: true, pileups: true } });
    expect(a.get().measurement).toBeUndefined();
    expect(a.get().sheet).toBeUndefined();
    expect(a.get().project).toBeUndefined();
    act(() => { a.get().setChoice('file'); a.get().toggleOverlay('pileups'); });
    a.measured();
    a.open();
    const saved = a.get().persistedState;
    expect(saved).toEqual({ cadenceSource: 'file', cadenceOverlays: { twins: false, sags: true, breaths: true, pileups: false } });
    a.unmount();
    const b = setup(saved);
    expect(b.get().persistedState).toEqual(saved);
    expect(b.get().measurement).toBeUndefined();
    expect(b.get().sheet).toBeUndefined();
    expect(b.port.postMessage).not.toHaveBeenCalled();
  });

  it('keeps a live preview separate from a frozen drawing and ignores an older or wrong-mode preview', () => {
    const h = setup();
    act(() => h.get().requestSource());
    const old = h.last().payload.requestId;
    expect(h.last()).toMatchObject({ type: CADENCE_SOURCE_REQUEST, payload: { source: 'selection' } });
    h.source({ status: 'ready', requestId: old, source: 'selection', preview: selection });
    h.measured('first');
    act(() => h.get().setChoice('file'));
    const requestId = h.last().payload.requestId;
    const file = { ...selection, choice: 'activeFile', label: 'two.md · the whole file' } as const;
    expect(requestId).not.toBe(old);
    h.source({ status: 'ready', requestId: old, source: 'selection', preview: selection });
    h.source({ status: 'ready', requestId, source: 'selection', preview: selection });
    expect(h.get().preview).toBeUndefined();
    h.source({ status: 'ready', requestId, source: 'file', preview: file });
    expect(h.get().preview).toMatchObject({ preview: file });
    h.source({ status: 'refused', requestId, source: 'file', reason: 'noEditor', message: 'No file is open.' });
    expect(h.get().preview).toMatchObject({ status: 'refused' });
    expect(h.get().measurement).toEqual(drawing('first'));
    expect(h.port.postMessage.mock.calls.filter(([m]) => m.type === CADENCE_MEASURE)).toHaveLength(1);
  });

  it('accepts only the latest measure, clears a refused result and drops requests superseded by a source switch', () => {
    const h = setup();
    const old = h.measure();
    const latest = h.measure();
    expect(h.get().measuring).toBe(true);
    h.answer({ status: 'refused', requestId: old, reason: 'unavailable', message: 'no asset' });
    expect(h.get().measuring).toBe(true);
    h.answer({ status: 'measured', requestId: latest, snapshot: drawing('new'), project });
    h.answer({ status: 'measured', requestId: old, snapshot: drawing('stale'), project });
    expect(h.get().measurement?.id).toBe('new');
    const pending = h.measure();
    act(() => h.get().setChoice('file'));
    h.answer({ status: 'measured', requestId: pending, snapshot: drawing('old-choice'), project });
    expect(h.get().measurement?.id).toBe('new');
    const requestId = h.measure();
    h.answer({ status: 'refused', requestId, reason: 'tooLong', message: 'Choose a shorter passage.', source: selection });
    expect(h.get().refusal?.reason).toBe('tooLong');
    expect(h.get().measurement).toBeUndefined();
    expect(h.get().project).toBeUndefined();
    expect(h.get().measuring).toBe(false);
  });

  it('retains a file refusal across caret previews and clears it when the document revision changes', () => {
    const h = setup();
    act(() => h.get().setChoice('file'));
    const watch = h.last().payload.requestId;
    const preview = { choice: 'activeFile', fileName: 'tea.md', label: 'tea.md · the whole file', fileRevision: 'v1' } as const;
    const refusal = { status: 'refused', reason: 'tooLong', message: 'Select a shorter passage.',
      source: { ...selection, ...preview, bytes: 100_000 } } as const;
    h.answer({ ...refusal, requestId: h.measure() });
    h.source({ status: 'ready', source: 'file', requestId: watch, preview });
    expect(h.get().refusal?.reason).toBe('tooLong');
    h.source({ status: 'ready', source: 'file', requestId: watch, preview: { ...preview, fileRevision: 'v2' } });
    expect(h.get().refusal).toBeUndefined();
  });

  it('copies and reveals only by host IDs and rejects late utility feedback', () => {
    const h = setup();
    act(() => { h.get().copy(); h.get().showSentence('F1:S1'); });
    expect(h.port.postMessage).not.toHaveBeenCalled();
    h.measured();
    act(() => h.get().copy());
    const old = h.last().payload.requestId;
    expect(h.last()).toMatchObject({ type: CADENCE_COPY, payload: { requestId: old, snapshotId: 'held-old' } });
    act(() => h.get().showSentence('F1:S2'));
    const requestId = h.last().payload.requestId;
    expect(h.last().type).toBe(CADENCE_SHOW_SENTENCE);
    expect(h.last().payload).toEqual({ requestId, snapshotId: 'held-old', sentenceId: 'F1:S2' });
    h.action({ status: 'copied', requestId: old });
    expect(h.get().actionNotice).toBeUndefined();
    h.action({ status: 'refused', requestId, reason: 'changed', message: 'The file has changed since this was measured.' });
    expect(h.get().actionNotice).toEqual({ status: 'refused', message: 'The file has changed since this was measured.' });
  });

  it('keeps the refusal for the same source, and never revives it after a newer editor preview', () => {
    const h = setup();
    act(() => h.get().requestSource());
    const watch = h.last().payload.requestId;
    const refused = { status: 'refused', reason: 'tooLong', message: 'Choose a shorter passage.', source: selection } as const;
    h.answer({ ...refused, requestId: h.measure() });
    h.source({ status: 'ready', requestId: watch, source: 'selection', preview: selection });
    expect(h.get().refusal?.reason).toBe('tooLong');
    const measure = h.measure();
    h.source({ status: 'ready', requestId: watch, source: 'selection', preview: { ...selection, fileName: 'short.md' } });
    h.answer({ ...refused, requestId: measure });
    expect(h.get().refusal).toBeUndefined();
  });

  it('saves the open revision once, keeps a failed sheet editable and restores focus after a successful held remeasure', () => {
    const h = setup();
    h.measured();
    h.open();
    act(() => { h.get().savePronunciation('1 0 0'); h.get().savePronunciation('1 0 0'); });
    const first = h.last().payload.requestId;
    expect(h.last().type).toBe(CADENCE_EDIT_PRONUNCIATION);
    expect(h.last().payload).toEqual({ requestId: first, snapshotId: 'held-old', editId: sheet.editId, intent: 'save', pattern: '1 0 0' });
    expect(h.port.postMessage.mock.calls.filter(([m]) => m.payload.intent === 'save')).toHaveLength(1);
    h.action({ requestId: first, status: 'refused', reason: 'full', message: 'The project list is full.' });
    expect(h.get().sheet).toEqual(sheet);
    expect(h.get().editing).toBe(false);
    act(() => h.get().savePronunciation('0 1 0'));
    const requestId = h.last().payload.requestId;
    h.action({ requestId, status: 'saved', snapshot: drawing('remeasured'), project, target });
    expect(h.get().measurement?.id).toBe('remeasured');
    expect(h.get().sheet).toBeUndefined();
    expect(h.get().focusRequest?.target).toEqual(target);
    expect(h.port.postMessage.mock.calls.filter(([m]) => m.type === CADENCE_MEASURE)).toHaveLength(1);
  });

  it('resolves a list Remove handle before posting the deletion and installs the refreshed list', () => {
    const h = setup();
    h.measured();
    act(() => h.get().removePronunciation(entryTarget));
    expect(h.last().payload).toMatchObject({ intent: 'open', target: entryTarget });
    h.action({ requestId: h.last().payload.requestId, status: 'editing', sheet: { ...sheet, target: entryTarget } });
    expect(h.last().payload).toEqual({ requestId: expect.any(String), snapshotId: 'held-old', intent: 'remove', editId: sheet.editId });
    h.action({ requestId: h.last().payload.requestId, status: 'removed', snapshot: drawing('new'),
      project: { ...project, storedCount: 0, entries: [] }, target: entryTarget });
    expect(h.get().project?.entries).toEqual([]);
    expect(h.get().focusRequest?.target).toEqual(entryTarget);
  });

  it('ignores a cancelled opening, a superseded edit reply and completions delivered after disposal', () => {
    const h = setup();
    h.measured();
    act(() => h.get().openSheet(target));
    const opening = h.last().payload.requestId;
    act(() => h.get().closeSheet());
    h.action({ status: 'editing', requestId: opening, sheet });
    expect(h.get().sheet).toBeUndefined();
    expect(h.get().focusRequest?.target).toEqual(target);
    h.open();
    act(() => h.get().savePronunciation('1 0 0'));
    const save = h.last().payload.requestId;
    const saving = h.port.postMessage.mock.calls.length;
    act(() => h.get().measure());
    expect(h.port.postMessage).toHaveBeenCalledTimes(saving);
    expect(h.get().writingPronunciation).toBe(true);
    // A different editor can still update its live choice while the frozen passage waits for the save.
    act(() => h.get().setChoice('file'));
    expect(h.last().type).toBe(CADENCE_SOURCE_REQUEST);
    h.action({ status: 'saved', requestId: save, snapshot: drawing('saved'), project, target });
    expect(h.get().measurement?.id).toBe('saved');
    expect(h.get().writingPronunciation).toBe(false);
    h.measured('later');
    h.action({ status: 'saved', requestId: save, snapshot: drawing('old-save'), project, target });
    expect(h.get().measurement?.id).toBe('later');
    act(() => h.get().removePronunciation(entryTarget));
    const removal = h.last().payload.requestId;
    act(() => h.get().measure());
    expect(h.last().payload.requestId).toBe(removal);
    const handler = h.get().handleActionResult;
    h.unmount();
    expect(h.last()).toMatchObject({ type: CADENCE_SOURCE_REQUEST, payload: { source: 'file', watch: false } });
    const count = h.port.postMessage.mock.calls.length;
    handler({ ...meta, type: MessageType.CADENCE_ACTION_RESULT, payload: { requestId: removal, status: 'editing', sheet } });
    expect(h.port.postMessage).toHaveBeenCalledTimes(count);
    const next = setup();
    expect(next.measure()).not.toBe(removal);
  });
});


it('fences pronunciation writes synchronously when Listen starts before the controls rerender', () => {
  const h = setup();
  h.measured();
  const offer = h.last().payload;
  h.open();
  act(() => h.get().handleListenEstimate({ ...meta, type: MessageType.CADENCE_LISTEN_ESTIMATE,
    payload: { ...offer, status: 'ready', model: 'reader', planKey: 'offered', usd: 0.02 } }));
  act(() => {
    h.get().startListen();
    h.get().savePronunciation('1');
    h.get().removePronunciation();
    h.get().removePronunciation(entryTarget);
  });
  expect(h.get().listenRun).toBe('running');
  expect(h.port.postMessage.mock.calls.filter(([m]) => m.type === CADENCE_EDIT_PRONUNCIATION).map(([m]) => m.payload.intent)).toEqual(['open']);
  expect(h.get().sheet).toEqual(sheet);
});
