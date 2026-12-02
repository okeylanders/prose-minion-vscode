/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MessageType, type CadenceDrawingView, type CadenceListenClaim, type CadenceListenReading,
  type CadenceListenFailure, type CadenceListenEstimateRefusal } from '@messages';
import { useCadence, type UseCadenceReturn } from '@hooks/domain/useCadence';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { useModelsSettings } from '@hooks/domain/useModelsSettings';
import { CadencePanel } from '@components/metrics/cadence/CadencePanel';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

const model = 'test/reader';
const drawing = (id = 'first', textIdentity = 'text', words = 2, measurementIdentity = textIdentity + '-scan'): CadenceDrawingView => ({ id, textIdentity, measurementIdentity,
  source: { choice: 'selection', fileName: 'scene.md', startLine: 1, endLine: 1, bytes: 11, words, label: 'scene.md · line 1' },
  sentences: [0, 1].map(i => ({ id: `F1:S${i + 1}`, text: 'Tea.', start: i * 5, end: i * 5 + 4, syllables: 1, stress: '1', twin: null,
    words: [{ start: i * 5, end: i * 5 + 3, stress: '1', origin: 'dictionary', spelling: 'Tea' }], terminal: 'stressed', breaths: [], sags: [], pileups: [] })) });
const claim: CadenceListenClaim = { sentences: ['F1:S1'], stance: 'serves', measure: 'terminal', evidence: 'Ending · stressed',
  who: 'Alice', moment: 'Alice considers the question.', reading: 'The ending gives the reply weight.', suggestion: null, line: null };
const second: CadenceListenClaim = { ...claim, stance: 'works-against', sentences: ['F1:S2'], suggestion: 'A clipped word could close the line.',
  line: { text: 'Front.', syllables: 1, stress: '1', terminal: 'stressed', words: [{ start: 0, end: 5, spelling: 'Front', origin: 'dictionary', stress: '1' }] } };
const claims = [claim, second, claim, claim, second, claim];
const reading = (overrides: Partial<CadenceListenReading> = {}): CadenceListenReading => ({ model, textIdentity: 'text', measurementIdentity: 'text-scan', claims,
  completeClaims: claims.length, dropped: 0, ignoredFields: 0, cutoff: false, ...overrides });
const host = { source: 'extension.metrics.cadence' as const, timestamp: 1 };
const button = (name: string | RegExp) => screen.getByRole('button', { name });

function setup(words = 2, entries: { entryId: string; word: string; stress: string }[] = []) {
  const vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  let cadence!: UseCadenceReturn;
  const Harness = () => {
    cadence = useCadence(vscode, model);
    const modelState = useModelsSettings();
    return <CadencePanel cadence={cadence} modelsSettings={{ ...modelState, modelSelections: { cadence: model, assistant: model },
      modelOptions: [{ id: model, label: 'Claude Sonnet 5' }], followingModelScopes: ['cadence'] }} />;
  };
  render(<Harness />);
  const sent = (type: MessageType) => vscode.postMessage.mock.calls.map(([m]) => m).filter(m => m.type === type);
  const last = (type: MessageType) => sent(type).at(-1)?.payload;
  function measure(snapshot: CadenceDrawingView) {
    fireEvent.click(button(/^Measure( again)?$/));
    act(() => cadence.handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT, payload: {
      requestId: last(MessageType.CADENCE_MEASURE).requestId, status: 'measured', snapshot, project: { available: true, entries, storedCount: entries.length } } }));
  }
  measure(drawing('first', 'text', words));
  function price(usd?: number) {
    act(() => cadence.handleListenEstimate({ ...host, type: MessageType.CADENCE_LISTEN_ESTIMATE, payload: {
      ...last(MessageType.CADENCE_LISTEN_PLAN), status: 'ready', model, usd, planKey: 'plan' } }));
  }
  function refuse(reason: CadenceListenEstimateRefusal) {
    act(() => cadence.handleListenEstimate({ ...host, type: MessageType.CADENCE_LISTEN_ESTIMATE, payload: {
      ...last(MessageType.CADENCE_LISTEN_PLAN), status: 'refused', reason } }));
  }
  function start() { price(0.02); fireEvent.click(button(/^Listen\./)); }
  type Outcome = {status: 'read'; reading: CadenceListenReading} | {status: 'failed'; reason: CadenceListenFailure} | {status: 'stopped' | 'priceChanged'};
  function done(outcome: Outcome) {
    act(() => cadence.handleListenResult({ ...host, type: MessageType.CADENCE_LISTEN_RESULT, payload: { ...last(MessageType.CADENCE_LISTEN_RUN), ...outcome } }));
  }
  function editWord() {
    fireEvent.click(button('Edit Tea'));
    const { requestId, target } = last(MessageType.CADENCE_EDIT_PRONUNCIATION);
    act(() => cadence.handleActionResult({ ...host, type: MessageType.CADENCE_ACTION_RESULT, payload: { requestId, status: 'editing',
      sheet: { target, editId: 'edit-tea', word: 'Tea', available: true, canRemove: true, stress: '1' } } }));
  }
  return { sent, price, refuse, measure, start, done, editWord };
}

it('names the effective Workshop model on the inline trigger and keeps the following choice selected in its browser', () => {
  setup();
  const trigger = button('Browse listen model options. Current model: Claude Sonnet 5');
  expect(trigger.textContent).toBe('Claude Sonnet 5');
  expect(screen.getByText('Following the Workshop model.')).toBeTruthy();
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: 'Listen Model browser' });
  expect(within(dialog).getByRole('button', { name: /Same as Workshop \(Claude Sonnet 5\)/ }).getAttribute('aria-pressed')).toBe('true');
});

it('shows the picker before and during a run, keeps a completed reading compact and restores it for a new measurement', () => {
  const ui = setup();
  const picker = () => screen.queryByRole('button', { name: /Browse listen model options/ });
  expect(picker()).toBeTruthy();
  ui.start();
  expect(picker()?.hasAttribute('disabled')).toBe(true);
  ui.done({ status: 'read', reading: reading() });
  ui.price(0.02);
  expect(picker()).toBeNull();
  expect(button('Listen again. About 2 cents, one call to Claude Sonnet 5.')).toBeTruthy();
  ui.measure(drawing('new', 'new passage'));
  expect(picker()).toBeTruthy();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it.each([
  [0.02, '≈ $0.02 · 1 call', 'About 2 cents'],
  [0.001, '< $0.01 · 1 call', 'Less than one cent'],
  [undefined, 'No price is listed for this model.', 'No listed price']
] as const)('presents the host estimate %s and gates the priced run on a writer press', (usd, shown, spoken) => {
  const ui = setup();
  expect(screen.getByText('Pricing…')).toBeTruthy();
  fireEvent.click(button('Listen'));
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  ui.price(usd);
  expect(screen.getByText(shown)).toBeTruthy();
  expect(screen.getByText('Sends the passage and its measures: 2 sentences, 2 words.')).toBeTruthy();
  fireEvent.click(button(`Listen. ${spoken}, one call to Claude Sonnet 5.`));
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
  expect(button('Measure again').getAttribute('aria-disabled')).toBe('true');
  expect(screen.getByRole('status').textContent).toBe('Listening.');
  fireEvent.click(button('S1'));
  expect(button('Show in editor')).toBeTruthy();
  fireEvent.click(button('Stop'));
  expect(screen.getByText('Stopping…')).toBeTruthy();
  ui.done({ status: 'stopped' });
  expect(screen.getByRole('status').textContent).toBe('Stopped. Nothing was read. The call may still be charged.');
  expect(screen.getByText('Listen again')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Browse listen model options/ })).toBeNull();
});

it.each([['noKey', 'Add an OpenRouter key in Settings to use Listen.'], ['tooLong', 'This one is about 4,300.']] as const)('leaves the measures usable on %s', (reason, copy) => {
  const ui = setup(4300);
  ui.refuse(reason);
  const listen = button('Listen');
  listen.focus();
  expect(document.activeElement).toBe(listen);
  const refusal = screen.getByRole('alert');
  expect(document.getElementById(listen.getAttribute('aria-describedby')!)).toBe(refusal);
  expect(refusal.textContent).toContain(copy);
  expect(!!screen.queryByRole('button', { name: /Browse listen model options/ })).toBe(reason !== 'tooLong');
  expect(screen.getByRole('status').textContent).toBe('');
  fireEvent.click(listen);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  expect(button('Copy the measures as text')).toBeTruthy();
});

it.each([['provider', 'provider returned an error'], ['unreadable', 'a form Cadence couldn’t read'], ['allInvalid', 'didn’t match the measures'],
  ['keyChanged', 'The API key changed'], ['cutoffEmpty', 'before any claim was complete']] as const)('announces a %s error once and prices the retry', (reason, text) => {
  const ui = setup(); ui.start(); ui.done({ status: 'failed', reason });
  expect(screen.getByRole('alert').textContent).toContain(text);
  expect(screen.queryByRole('button', { name: /Browse listen model options/ })).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('');
  ui.price(0.02);
  expect(button('Listen again. About 2 cents, one call to Claude Sonnet 5.').classList.contains('btn-primary')).toBe(true);
});

it('reports a changed price and asks for a fresh press', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'priceChanged' });
  expect(screen.getByRole('status').textContent).toBe('The price changed. Check it, then Listen.');
  ui.price(0.04);
  expect(button('Listen. About 4 cents, one call to Claude Sonnet 5.')).toBeTruthy();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('shows a normal empty reading and the model, without a charge amount', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'read', reading: reading({ claims: [], completeClaims: 0 }) });
  const result = screen.getByRole('region', { name: 'Cadence reading' });
  expect(within(result).getByRole('heading', { name: 'No claims' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Browse listen model options/ })).toBeNull();
  expect(result.textContent).toContain('That is a common answer');
  expect(result.textContent).toContain('Claude Sonnet 5');
  expect(result.textContent).not.toContain('$');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('uses original claim ordinals through filtering, links focus both ways and makes an earlier reading inert', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'read', reading: reading({ completeClaims: 7, dropped: 1, cutoff: true }) });
  expect(screen.getByText(/7 claims were read whole/)).toBeTruthy();
  expect(screen.getByText(/1 claim was left out/)).toBeTruthy();
  expect(screen.getAllByText(/measured by Prose Minion/)).toHaveLength(2);
  fireEvent.click(screen.getByRole('tab', { name: 'Works against 2' }));
  const head = button('Works against the moment, claim 2');
  act(() => head.focus());
  fireEvent.keyDown(head, { key: 'End' });
  expect(document.activeElement).toBe(button('Works against the moment, claim 5'));
  fireEvent.click(head);
  expect(head.getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('status').textContent).toBe('Claim 2. Showing sentence S2.');
  fireEvent.click(within(head.closest('li')!).getByRole('button', { name: 'S2' }));
  expect(document.activeElement?.getAttribute('data-cadence-sentence-id')).toBe('F1:S2');
  expect(document.activeElement?.closest('li')?.classList.contains('is-lit')).toBe(true);
  fireEvent.click(button('serves · claim 1'));
  expect(document.activeElement).toBe(button('Serves the moment, claim 1'));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.querySelector('.pm-cad-s.is-lit')).toBeNull();
  ui.measure(drawing('same', 'text'));
  expect(button('Serves the moment, claim 1').getAttribute('aria-disabled')).toBe('false');
  ui.measure(drawing('changed', 'different text'));
  expect(within(screen.getByRole('region', { name: 'Cadence reading' })).getByText('Read from an earlier version of this text')).toBeTruthy();
  expect(button('Serves the moment, claim 1').getAttribute('aria-disabled')).toBe('true');
  expect(screen.queryByRole('button', { name: 'serves · claim 1' })).toBeNull();
  fireEvent.click(button('Serves the moment, claim 1'));
  expect(document.querySelector('.pm-cad-s.is-lit')).toBeNull();
});

it('retains paid evidence but disables both directions of a citation after only the measured pronunciation changes', () => {
  const ui = setup();
  ui.start();
  ui.done({ status: 'read', reading: reading() });
  const claimButton = () => button('Serves the moment, claim 1');
  const chip = () => within(claimButton().closest('li')!).getByRole('button', { name: 'S1' });
  fireEvent.click(claimButton());
  expect(claimButton().getAttribute('aria-pressed')).toBe('true');

  const original = drawing();
  const newer = drawing('changed-pronunciation', original.textIdentity, 2, 'corrected');
  ui.measure({ ...newer, sentences: newer.sentences.map(s => ({ ...s, stress: '0', terminal: 'weak',
    words: s.words.map(w => ({ ...w, stress: '0', origin: 'project' })) })) });
  const label = 'Read from an earlier measurement of this text';
  expect(screen.getByRole('status').textContent).toBe(label);
  expect(document.getElementById(chip().getAttribute('aria-describedby')!)?.textContent).toBe(label);
  expect(claimButton().getAttribute('aria-disabled')).toBe('true');
  expect(chip().getAttribute('aria-disabled')).toBe('true');
  expect(screen.queryByRole('button', { name: 'serves · claim 1' })).toBeNull();
  fireEvent.click(chip());
  expect(claimButton().getAttribute('aria-pressed')).toBe('false');
  expect(document.querySelector('.pm-cad-s.is-lit')).toBeNull();

  ui.measure({ ...original, id: 'restored' });
  expect(chip().getAttribute('aria-disabled')).toBe('false');
  expect(button('serves · claim 1')).toBeTruthy();
  fireEvent.click(chip());
  expect(document.activeElement?.getAttribute('data-cadence-sentence-id')).toBe('F1:S1');
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('keeps the pronunciation draft open and disables Save and Remove until the paid run finishes', () => {
  const ui = setup(2, [{ entryId: 'tea', word: 'Tea', stress: '1' }]);
  ui.editWord();
  ui.start();
  const save = button('Save for this project');
  const remove = button('Remove Tea');
  for (const control of [save, remove]) {
    expect(control.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(control.getAttribute('aria-describedby')!)?.textContent).toBe('Wait for the reading, or Stop.');
    fireEvent.click(control);
  }
  expect(ui.sent(MessageType.CADENCE_EDIT_PRONUNCIATION).map(m => m.payload.intent)).toEqual(['open']);
  expect(button('Cancel').getAttribute('aria-disabled')).toBe('false');
  ui.done({ status: 'read', reading: reading() });
  expect(save.getAttribute('aria-disabled')).toBe('false');
  expect(remove.getAttribute('aria-disabled')).toBe('false');
  fireEvent.click(save);
  expect(ui.sent(MessageType.CADENCE_EDIT_PRONUNCIATION).map(m => m.payload.intent)).toEqual(['open', 'save']);
});
