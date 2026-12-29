/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MessageType, type CadenceDrawingView, type CadenceListenClaim, type CadenceListenReading,
  type CadenceListenFailure, type CadenceListenSectionDiagnostics, type CadenceListenEstimateRefusal } from '@messages';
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
const results = () => within(screen.getByRole('tablist', { name: 'Cadence results' }));
const tab = (name: 'Measured' | 'Analysis') => results().getByRole('tab', { name });
const selectTab = (name: 'Measured' | 'Analysis') => fireEvent.click(tab(name));

function openEstimate() {
  const listen = button('Rhythm reading');
  if (listen.getAttribute('aria-expanded') !== 'true') { fireEvent.click(listen); }
  return within(screen.getByRole('region', { name: 'Rhythm reading' }));
}

function setup(words = 2, entries: { entryId: string; word: string; stress: string }[] = [], startMeasured = true) {
  const vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  let cadence!: UseCadenceReturn;
  let modelState!: ReturnType<typeof useModelsSettings>;
  const Harness = ({ visible = true }: { visible?: boolean }) => {
    modelState = useModelsSettings();
    const selected = modelState.followingModelScopes.includes('cadence') ? modelState.modelSelections.assistant : modelState.modelSelections.cadence;
    cadence = useCadence(vscode, selected, true, modelState.confirmedCadenceModel);
    return visible ? <CadencePanel cadence={cadence} modelsSettings={modelState} /> : null;
  };
  const view = render(<Harness />);
  function confirmModel(selected: string, follows: boolean) {
    act(() => modelState.handleModelData({ ...host, type: MessageType.MODEL_DATA, payload: {
      options: [{ id: model, label: 'Claude Sonnet 5' }, { id: 'test/reader-b', label: 'Reader B' }],
      selections: { cadence: selected, assistant: model }, following: follows ? ['cadence'] : [] } }));
  }
  confirmModel(model, true);
  const sent = (type: MessageType) => vscode.postMessage.mock.calls.map(([m]) => m).filter(m => m.type === type);
  const last = (type: MessageType) => sent(type).at(-1)?.payload;
  function measure(snapshot: CadenceDrawingView) {
    fireEvent.click(button(/^Measure( again)?$/));
    act(() => cadence.handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT, payload: {
      requestId: last(MessageType.CADENCE_MEASURE).requestId, status: 'measured', snapshot, project: { available: true, entries, storedCount: entries.length } } }));
  }
  if (startMeasured) { measure(drawing('first', 'text', words)); }
  function previewSelection(preview: CadenceDrawingView['source']) {
    act(() => cadence.handleSource({ ...host, type: MessageType.CADENCE_SOURCE, payload: {
      requestId: last(MessageType.CADENCE_SOURCE_REQUEST).requestId, source: 'selection', status: 'ready', preview } }));
  }
  function price(usd?: number, estimatedOutputTokens?: number, quotedModel = model, planKey = 'plan') {
    act(() => cadence.handleListenEstimate({ ...host, type: MessageType.CADENCE_LISTEN_ESTIMATE, payload: {
      ...last(MessageType.CADENCE_LISTEN_PLAN), status: 'ready', model: quotedModel, usd, estimatedOutputTokens, planKey } }));
  }
  function refuse(reason: CadenceListenEstimateRefusal) {
    act(() => cadence.handleListenEstimate({ ...host, type: MessageType.CADENCE_LISTEN_ESTIMATE, payload: {
      ...last(MessageType.CADENCE_LISTEN_PLAN), status: 'refused', reason } }));
  }
  function start() { const disclosure = openEstimate(); price(0.02); fireEvent.click(disclosure.getByRole('button', { name: /^Start reading\./ })); }
  type Outcome = {status: 'read'; reading: CadenceListenReading} | ({status: 'failed'; reason: CadenceListenFailure} & CadenceListenSectionDiagnostics) | {status: 'stopped' | 'priceChanged'};
  function done(outcome: Outcome) {
    act(() => cadence.handleListenResult({ ...host, type: MessageType.CADENCE_LISTEN_RESULT, payload: { ...last(MessageType.CADENCE_LISTEN_RUN), ...outcome } }));
  }
  function editWord() {
    fireEvent.click(button('Edit Tea'));
    const { requestId, target } = last(MessageType.CADENCE_EDIT_PRONUNCIATION);
    act(() => cadence.handleActionResult({ ...host, type: MessageType.CADENCE_ACTION_RESULT, payload: { requestId, status: 'editing',
      sheet: { target, editId: 'edit-tea', word: 'Tea', available: true, canRemove: true, stress: '1' } } }));
  }
  return { sent, price, confirmModel, refuse, measure, previewSelection, start, done, editWord, showPanel: (visible: boolean) => view.rerender(<Harness visible={visible} />) };
}

it('names the effective Workshop model on the inline trigger and keeps the following choice selected in its browser', () => {
  setup();
  openEstimate();
  const trigger = button('Browse cadence model (rhythm reading) options. Current model: Claude Sonnet 5');
  expect(trigger.textContent).toBe('Claude Sonnet 5');
  expect(screen.getByText('Following the Workshop model.')).toBeTruthy();
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: 'Cadence model (Rhythm reading) browser' });
  expect(within(dialog).getByRole('button', { name: /Same as Workshop \(Claude Sonnet 5\)/ }).getAttribute('aria-pressed')).toBe('true');
});

it('brings Rhythm reading into view on the press that opens it, and once more with its price', () => {
  const seen: (string | null)[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.getAttribute('aria-label')); };
  try {
    const ui = setup();
    fireEvent.click(button('Rhythm reading'));
    ui.price(0.01);
    ui.price(0.02);
    fireEvent.click(button('Rhythm reading'));
    expect(seen).toEqual(['Rhythm reading', 'Rhythm reading']);
  } finally {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  }
});

it('opens Rhythm reading beside Measure before measuring without sending or scanning the passage', () => {
  const ui = setup(2, [], false);
  const measure = button('Measure');
  const listen = button('Rhythm reading');
  expect(measure.parentElement).toBe(listen.parentElement);
  expect(measure.nextElementSibling).toBe(listen);
  expect(listen.getAttribute('aria-expanded')).toBe('false');
  const estimate = openEstimate();
  expect(estimate.getByText('Measure a passage first to see the price.')).toBeTruthy();
  expect(estimate.queryByRole('button', { name: /^Start reading/ })).toBeNull();
  expect(listen.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(listen);
  expect(screen.queryByRole('region', { name: 'Rhythm reading' })).toBeNull();
  expect(ui.sent(MessageType.CADENCE_MEASURE)).toHaveLength(0);
  expect(ui.sent(MessageType.CADENCE_LISTEN_PLAN)).toHaveLength(0);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
});

it('exposes Measured and Analysis as linked, roving tabs and keeps browsing independent of Listen', () => {
  const ui = setup();
  expect(results().getAllByRole('tab')).toEqual([tab('Measured'), tab('Analysis')]);
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  expect(tab('Measured').tabIndex).toBe(0);
  expect(tab('Analysis').tabIndex).toBe(-1);
  const measured = screen.getByRole('tabpanel', { name: 'Measured' });
  expect(tab('Measured').getAttribute('aria-controls')).toBe(measured.id);
  expect(measured.getAttribute('aria-labelledby')).toBe(tab('Measured').id);
  expect(within(measured).getByRole('list', { name: 'Measured sentences' })).toBeTruthy();
  expect(screen.queryByRole('tabpanel', { name: 'Analysis' })).toBeNull();
  act(() => tab('Measured').focus());
  for (const [key, next] of [['ArrowRight', 'Analysis'], ['ArrowRight', 'Measured'], ['End', 'Analysis'], ['Home', 'Measured'], ['ArrowLeft', 'Analysis']] as const) {
    fireEvent.keyDown(document.activeElement!, { key });
    expect(document.activeElement).toBe(tab(next));
    expect(tab(next).getAttribute('aria-selected')).toBe('true');
    expect(tab(next).tabIndex).toBe(0);
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(tab(next).getAttribute('aria-controls')).toBe(screen.getByRole('tabpanel', { name: next }).id);
  }
  const analysis = screen.getByRole('tabpanel', { name: 'Analysis' });
  expect(analysis.getAttribute('aria-labelledby')).toBe(tab('Analysis').id);
  expect(analysis.textContent).toMatch(/Listen|reading/i);
  expect(within(analysis).queryByRole('list', { name: 'Measured sentences' })).toBeNull();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  expect(ui.sent(MessageType.CADENCE_MEASURE)).toHaveLength(1);
  ui.measure(drawing('again', 'text'));
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
});

it('can inspect and dismiss a ready price repeatedly and switch results before authorizing exactly one reading', () => {
  const ui = setup();
  ui.price(0.02);
  openEstimate();
  expect(button('Start reading. About 2 cents, one call to Claude Sonnet 5.')).toBeTruthy();
  selectTab('Analysis');
  fireEvent.click(button('Rhythm reading'));
  selectTab('Measured');
  openEstimate();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  fireEvent.click(button('Start reading. About 2 cents, one call to Claude Sonnet 5.'));
  fireEvent.click(button('Start reading'));
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('keeps the model available when choosing a reading and separates its controls from the completed analysis', () => {
  const ui = setup();
  const picker = () => button(/Browse cadence model \(rhythm reading\) options/);
  expect(screen.queryByRole('button', { name: /Browse cadence model \(rhythm reading\) options/ })).toBeNull();
  openEstimate();
  expect(picker()).toBeTruthy();
  ui.start();
  expect(picker().hasAttribute('disabled')).toBe(true);
  ui.done({ status: 'read', reading: reading() });
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('region', { name: 'Rhythm reading' })).toBeNull();
  openEstimate();
  expect(button(/Browse cadence model \(rhythm reading\) options/).hasAttribute('disabled')).toBe(false);
  ui.price(0.02);
  expect(button('Start reading. About 2 cents, one call to Claude Sonnet 5.')).toBeTruthy();
  ui.measure(drawing('new', 'new passage'));
  openEstimate();
  expect(picker()).toBeTruthy();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it.each(['confirmation', 'stop', 'sentence', 'source'] as const)('preserves or restores keyboard focus on completion from %s', origin => {
  const ui = setup();
  ui.start();
  const focused = origin === 'confirmation' ? button('Start reading') : origin === 'stop' ? button('Stop')
    : origin === 'sentence' ? button('S1') : screen.getByRole('tab', { name: 'Read the selection' });
  act(() => focused.focus());
  expect(document.activeElement).toBe(focused);
  ui.done({ status: 'read', reading: reading() });
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(origin === 'source' ? focused : tab('Analysis'));
});

it('keeps Stop reachable when a writer leaves Cadence and returns during the same paid request', () => {
  const ui = setup();
  ui.start();
  ui.showPanel(false);
  ui.showPanel(true);
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(button('Stop'));
  expect(ui.sent(MessageType.CADENCE_LISTEN_STOP)).toHaveLength(1);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('opens Analysis when returning to a reading completed offscreen, and Measured after a later measurement', () => {
  const ui = setup();
  ui.start();
  ui.showPanel(false);
  ui.done({ status: 'read', reading: reading() });
  ui.showPanel(true);
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(button('Serves the moment, claim 1')).toBeTruthy();
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('false');
  ui.measure(drawing('new-passage', 'edited'));
  ui.showPanel(false);
  ui.showPanel(true);
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  selectTab('Analysis');
  expect(button('Serves the moment, claim 1').getAttribute('aria-disabled')).toBe('true');
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it.each([
  [{ status: 'failed', reason: 'provider' }, /provider returned an error/],
  [{ status: 'stopped' }, /Stopped\. Nothing was read/],
  [{ status: 'priceChanged' }, /The price changed/]
] as const)('keeps the recovery notice available when returning after %j', (outcome, words) => {
  const ui = setup();
  ui.start();
  ui.showPanel(false);
  ui.done(outcome);
  ui.showPanel(true);
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('true');
  expect(within(screen.getByRole('region', { name: 'Rhythm reading' })).getByText(words)).toBeTruthy();
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it.each([
  [0.02, '≈ $0.02 · 1 call', 'About 2 cents'],
  [0.001, '< $0.01 · 1 call', 'Less than one cent'],
  [undefined, 'No price is listed for this model.', 'No listed price']
] as const)('presents the host estimate %s and gates the priced run on a writer press', (usd, shown, spoken) => {
  const ui = setup();
  openEstimate();
  expect(screen.getByText('Pricing…')).toBeTruthy();
  const start = button('Start reading');
  expect(start.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(start);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  ui.price(usd);
  expect(screen.getByText(shown)).toBeTruthy();
  expect(screen.getByText('Sends the passage and its measures: 2 sentences, 2 words.')).toBeTruthy();
  fireEvent.click(button(`Start reading. ${spoken}, one call to Claude Sonnet 5.`));
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
  expect(button('Measure again').getAttribute('aria-disabled')).toBe('true');
  expect(screen.getByRole('status').textContent).toBe('Reading the rhythm.');
  selectTab('Analysis');
  expect(button('Stop')).toBeTruthy();
  selectTab('Measured');
  fireEvent.click(button('S1'));
  expect(button('Show in editor')).toBeTruthy();
  fireEvent.click(button('Stop'));
  expect(screen.getByText('Stopping…')).toBeTruthy();
  ui.done({ status: 'stopped' });
  expect(screen.getByRole('status').textContent).toBe('Stopped. Nothing was read. The call may still be charged.');
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('true');
  expect(button(/Browse cadence model \(rhythm reading\) options/).hasAttribute('disabled')).toBe(false);
  ui.price(0.02);
  expect(button(/^Start reading\./)).toBeTruthy();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it.each([['noKey', 'Add an OpenRouter key in Settings to use Rhythm reading.'], ['tooLong', 'This one is about 4,300.']] as const)('leaves the measures usable on %s', (reason, copy) => {
  const ui = setup(4300);
  openEstimate();
  ui.refuse(reason);
  const listen = button('Start reading');
  listen.focus();
  expect(document.activeElement).toBe(listen);
  const refusal = screen.getByRole('alert');
  expect(document.getElementById(listen.getAttribute('aria-describedby')!)).toBe(refusal);
  expect(refusal.textContent).toContain(copy);
  expect(button(/Browse cadence model \(rhythm reading\) options/).hasAttribute('disabled')).toBe(false);
  expect(screen.getByRole('status').textContent).toBe('');
  fireEvent.click(listen);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  expect(button('Copy the measures as text')).toBeTruthy();
});

it.each([['provider', 'provider returned an error'], ['tierFallback', 'Rhythm reading stopped before sending a second request at the Standard rate. The first request may still be charged.'], ['unreadable', 'a form Cadence couldn’t read'], ['allInvalid', 'couldn’t verify any report sections or findings'],
  ['keyChanged', 'The API key changed'], ['cutoffEmpty', 'before a complete section or finding was returned'], ['reasoningCutoff', 'reached its output limit while reasoning']] as const)('announces a %s error once and prices the retry', (reason, text) => {
  const ui = setup(); ui.start(); ui.done({ status: 'failed', reason });
  expect(screen.getByRole('alert').textContent).toContain(text);
  if (['unreadable', 'allInvalid', 'cutoffEmpty', 'reasoningCutoff'].includes(reason)) {
    expect(screen.getByRole('alert').textContent).toContain('The provider may charge for this call.');
  }
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('true');
  expect(button(/Browse cadence model \(rhythm reading\) options/).hasAttribute('disabled')).toBe(false);
  expect(screen.getByRole('status').textContent).toBe('');
  ui.price(0.02);
  expect(button('Start reading. About 2 cents, one call to Claude Sonnet 5.').classList.contains('btn-primary')).toBe(true);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('reports a changed price and asks for a fresh press', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'priceChanged' });
  expect(screen.getByRole('status').textContent).toBe('The price changed. Check it, then start the reading.');
  ui.price(0.04);
  expect(button('Start reading. About 4 cents, one call to Claude Sonnet 5.')).toBeTruthy();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('shows a normal empty reading and the model, without a charge amount', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'read', reading: reading({ claims: [], completeClaims: 0 }) });
  const analysis = screen.getByRole('tabpanel', { name: 'Analysis' });
  const result = within(analysis).getByRole('region', { name: 'Cadence reading' });
  expect(within(result).getByRole('heading', { name: 'No claims' })).toBeTruthy();
  expect(within(analysis).queryByRole('button', { name: /Browse cadence model \(rhythm reading\) options/ })).toBeNull();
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
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('status').textContent).toBe('Claim 2. Showing sentence S2.');
  fireEvent.click(within(head.closest('li')!).getByRole('button', { name: 'S2' }));
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement?.getAttribute('data-cadence-sentence-id')).toBe('F1:S2');
  expect(document.activeElement?.closest('li')?.classList.contains('is-lit')).toBe(true);
  fireEvent.click(button('serves · claim 1'));
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(button('Serves the moment, claim 1'));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.querySelector('.pm-cad-s.is-lit')).toBeNull();
  ui.measure(drawing('same', 'text'));
  selectTab('Analysis');
  expect(button('Serves the moment, claim 1').getAttribute('aria-disabled')).toBe('false');
  ui.measure(drawing('changed', 'different text'));
  selectTab('Analysis');
  expect(within(screen.getByRole('region', { name: 'Cadence reading' })).getByText('Read from an earlier version of this text')).toBeTruthy();
  expect(button('Serves the moment, claim 1').getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(button('Serves the moment, claim 1'));
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  selectTab('Measured');
  expect(screen.queryByRole('button', { name: 'serves · claim 1' })).toBeNull();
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
  selectTab('Analysis');
  const label = 'Read from an earlier measurement of this text';
  expect(screen.getByRole('status').textContent).toBe(label);
  expect(document.getElementById(chip().getAttribute('aria-describedby')!)?.textContent).toBe(label);
  expect(claimButton().getAttribute('aria-disabled')).toBe('true');
  expect(chip().getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(chip());
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(claimButton().getAttribute('aria-pressed')).toBe('false');
  selectTab('Measured');
  expect(screen.queryByRole('button', { name: 'serves · claim 1' })).toBeNull();
  expect(document.querySelector('.pm-cad-s.is-lit')).toBeNull();

  ui.measure({ ...original, id: 'restored' });
  expect(button('serves · claim 1')).toBeTruthy();
  selectTab('Analysis');
  expect(chip().getAttribute('aria-disabled')).toBe('false');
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
  selectTab('Measured');
  expect(button('Save for this project')).toBe(save);
  expect(save.getAttribute('aria-disabled')).toBe('false');
  expect(remove.getAttribute('aria-disabled')).toBe('false');
  fireEvent.click(save);
  expect(ui.sent(MessageType.CADENCE_EDIT_PRONUNCIATION).map(m => m.payload.intent)).toEqual(['open', 'save']);
});

it('capitalizes the first letter of a claim label for display and preserves its remaining spelling', () => {
  const ui = setup();
  const namedClaims = ['the Rabbit and the Hatter', '“élise”', '𐐨li?', 'McKay!', '42'].map(who => Object.freeze({ ...claim, who }));
  ui.start();
  ui.done({ status: 'read', reading: reading({ claims: namedClaims, completeClaims: namedClaims.length }) });
  const labels = Array.from(screen.getByRole('list', { name: 'Reading claims' }).querySelectorAll('.pm-cad-moment b'));
  expect(labels.map(label => label.textContent)).toEqual(['The Rabbit and the Hatter.', '“Élise”.', '𐐀li?', 'McKay!', '42.']);
});

it.each([
  ['selection', 41, 41, 'line 41'],
  ['selection', 41, 42, 'lines 41–42'],
  ['activeFile', 1, 2, 'the whole file']
] as const)('identifies the frozen %s, %s–%s beside the priced confirmation when Analysis shows a different live source', (choice, startLine, endLine, scope) => {
  const ui = setup(2, [], false);
  const snapshot = drawing('frozen', 'Tea. Tea.');
  const sourceName = 'morning.md · ' + scope;
  const source = { ...snapshot.source, choice, fileName: 'morning.md', startLine, endLine,
    label: sourceName + (choice === 'selection' ? ' · 2 words selected' : '') };
  if (choice === 'activeFile') { fireEvent.click(screen.getByRole('tab', { name: 'Read the active file' })); }
  ui.measure({ ...snapshot, source });
  ui.price(0.02);
  selectTab('Analysis');
  if (choice === 'activeFile') { fireEvent.click(screen.getByRole('tab', { name: 'Read the selection' })); }
  const live = { ...source, choice: 'selection' as const, fileName: 'evening.md', startLine: 8, endLine: 9,
    label: 'evening.md · lines 8–9 · 2 words selected' };
  ui.previewSelection(live);
  expect(screen.getByText('evening.md').parentElement?.textContent).toBe(live.label);

  const quote = openEstimate();
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(quote.getByText(sourceName, { selector: 'strong' }).closest('[hidden]')).toBeNull();
  const confirm = quote.getByRole('button', { name: 'Start reading. About 2 cents, one call to Claude Sonnet 5.',
    description: 'Sends the passage and its measures: 2 sentences, 2 words. Measured source: ' + sourceName });
  act(() => confirm.focus());
  expect(document.activeElement).toBe(confirm);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
  fireEvent.click(confirm);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN).map(m => m.payload.snapshotId)).toEqual(['frozen']);
});

it('shows the checked report before six numbered findings and follows a multi-sentence citation across a stance filter', () => {
  const ui = setup();
  const report = reading({
    claims: [claim, second, claim, claim, second, { ...claim, sentences: ['F1:S1', 'F1:S2'] }],
    sections: [
      { kind: 'experiment', text: 'Read the final two lines together.', claims: [6] },
      { kind: 'voice', text: 'Alice holds back her reply.', claims: [1] },
      { kind: 'movement', text: 'The repeated lines slow her answer.', claims: [6] },
      { kind: 'verdict', text: 'The pause gives Alice time to decide.', claims: [2, 6] },
      { kind: 'weight', text: 'Both endings carry the weight.', claims: [2] }
    ]
  });
  ui.start(); ui.done({ status: 'read', reading: report });
  const analysis = screen.getByRole('tabpanel', { name: 'Analysis' });
  expect(within(analysis).getAllByRole('heading').map(node => node.textContent)).toEqual([
    'Does the rhythm work?', 'How the passage moves', 'Where the weight lands', 'Voice and counterpoint', 'Listen again', 'Detailed findings'
  ]);
  for (const section of report.sections!) { expect(within(analysis).getByText(section.text)).toBeTruthy(); }
  expect(within(analysis).getByRole('list', { name: 'Reading claims' }).children).toHaveLength(6);
  fireEvent.click(within(analysis).getByRole('tab', { name: 'Works against 2' }));
  const movement = within(analysis).getByRole('region', { name: 'How the passage moves' });
  const chips = within(movement).getAllByRole('button');
  expect(chips.map(chip => chip.textContent)).toEqual(['S1', 'S2']);
  const chip = within(movement).getByRole('button', { name: 'Show S2 for finding 6' });
  act(() => chip.focus());
  expect(document.activeElement).toBe(chip);
  fireEvent.click(chip);
  expect(tab('Measured').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement?.getAttribute('data-cadence-sentence-id')).toBe('F1:S2');
  expect(document.querySelectorAll('.pm-cad-s.is-lit')).toHaveLength(2);
  fireEvent.click(within(document.activeElement!.closest('li')!).getByRole('button', { name: 'serves · claim 6' }));
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(button('Serves the moment, claim 6'));
  expect(screen.getByRole('tab', { name: 'All 6' }).getAttribute('aria-selected')).toBe('true');
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('renders only the available report sections of a partial reading and disables their links on earlier evidence', () => {
  const ui = setup();
  ui.start(); ui.done({ status: 'read', reading: reading({ claims: [claim], completeClaims: 1, cutoff: true,
    sections: [{ kind: 'verdict', text: 'The ending carries the reply.', claims: [1] }] }) });
  expect(screen.getByText(/Showing the complete sections and findings received/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'How the passage moves' })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Listen again' })).toBeNull();
  ui.measure(drawing('rescanned', 'text', 2, 'different-scan'));
  selectTab('Analysis');
  expect(screen.getByText('The ending carries the reply.')).toBeTruthy();
  const chip = button('Show S1 for finding 1');
  expect(chip.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(chip.getAttribute('aria-describedby')!)?.textContent).toBe('Read from an earlier measurement of this text');
  fireEvent.click(chip);
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
});

it('keeps a legacy cutoff reading usable when the reply has no report sections', () => {
  const ui = setup();
  ui.start(); ui.done({ status: 'read', reading: reading({ claims: [claim], completeClaims: 1, cutoff: true }) });
  const analysis = screen.getByRole('tabpanel', { name: 'Analysis' });
  expect(within(analysis).getAllByRole('heading').map(node => node.textContent)).toEqual(['1 claim']);
  expect(within(analysis).getByText(/1 claim was read whole/)).toBeTruthy();
  fireEvent.click(within(analysis).getByRole('button', { name: 'S1' }));
  expect(document.activeElement?.getAttribute('data-cadence-sentence-id')).toBe('F1:S1');
});

it('shows the actual host-quoted reply length when provided, including for an unlisted model price', () => {
  const ui = setup();
  ui.price(undefined, 7400);
  const quote = openEstimate();
  expect(quote.getByText('Estimated output: about 7,400 tokens, including typical thinking. Thinking can cost more than shown.')).toBeTruthy();
  expect(quote.getByText('No price is listed for this model.')).toBeTruthy();
  expect(quote.getByRole('button', { name: 'Start reading. No listed price, one call to Claude Sonnet 5.' })).toBeTruthy();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
});

it.each(['success', 'failure', 'stopped', 'priceChanged'] as const)('changes the model after a %s using the picker and requires the new confirmed quote before a rerun', outcome => {
  const ui = setup();
  ui.start();
  selectTab('Analysis');
  if (outcome === 'success') { ui.done({ status: 'read', reading: reading() }); }
  else if (outcome === 'failure') { ui.done({ status: 'failed', reason: 'cutoffEmpty' }); }
  else { ui.done({ status: outcome }); }
  ui.price(0.02);
  const quote = openEstimate();
  if (outcome === 'failure') {
    expect(screen.getByText('The last request returned no reading.')).toBeTruthy();
    expect(screen.queryByText('Open Rhythm reading to price and start a reading.')).toBeNull();
  }
  if (outcome === 'priceChanged') {
    expect(quote.getByText('The price changed. Check it, then start the reading.')).toBeTruthy();
  }
  const picker = quote.getByRole('button', { name: 'Browse cadence model (rhythm reading) options. Current model: Claude Sonnet 5' });
  fireEvent.click(picker);
  const dialog = within(screen.getByRole('dialog', { name: 'Cadence model (Rhythm reading) browser' }));
  const plansBefore = ui.sent(MessageType.CADENCE_LISTEN_PLAN).length;
  fireEvent.click(dialog.getByRole('button', { name: /^Reader B/ }));
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  expect(ui.sent(MessageType.SET_MODEL_SELECTION).at(-1)?.payload).toEqual({ scope: 'cadence', modelId: 'test/reader-b' });
  const pending = quote.getByRole('button', { name: 'Start reading' });
  expect(pending.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(pending);
  expect(ui.sent(MessageType.CADENCE_LISTEN_PLAN)).toHaveLength(plansBefore);
  ui.confirmModel('test/reader-b', false);
  expect(ui.sent(MessageType.CADENCE_LISTEN_PLAN)).toHaveLength(plansBefore + 1);
  if (outcome === 'success') { expect(screen.getByRole('region', { name: 'Cadence reading' })).toBeTruthy(); }
  else {
    expect(quote.queryByRole('alert')).toBeNull();
    expect(quote.queryByText(/Stopped\. Nothing was read/)).toBeNull();
    expect(screen.queryByText('The last request returned no reading.')).toBeNull();
  }
  ui.price(0.09, 5000, 'test/reader-b', 'new-model-plan');
  expect(quote.queryByText('The price changed. Check it, then start the reading.')).toBeNull();
  expect(screen.getByRole('status').textContent).not.toContain('The price changed');
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
  const start = quote.getByRole('button', { name: 'Start reading. About 9 cents, one call to Reader B.' });
  fireEvent.click(start);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN).map(m => m.payload.planKey)).toEqual(['plan', 'new-model-plan']);
});

it('shows the price without telling the writer to open an already expanded quote, and offers another model for a limited model', () => {
  const ui = setup();
  selectTab('Analysis');
  ui.price(0.03);
  const quote = openEstimate();
  expect(screen.queryByText('Open Rhythm reading to price and start a reading.')).toBeNull();
  expect(screen.getByText('The analysis will appear here after a reading.')).toBeTruthy();
  ui.measure(drawing('shorter'));
  ui.refuse('modelLimit');
  expect(quote.getByRole('alert').textContent).toContain('Choose another model or measure a shorter passage.');
  expect(quote.getByRole('button', { name: /Browse cadence model/ }).hasAttribute('disabled')).toBe(false);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(0);
});

it('keeps a checked report without local findings, follows direct sentence evidence in both directions, and disables it for earlier measures', () => {
  const ui = setup(); ui.start();
  ui.done({ status: 'read', reading: reading({ claims: [], completeClaims: 0, cutoff: true, droppedSections: 1,
    sections: [{ kind: 'movement', text: 'The reply pauses before the final line.', claims: [], sentences: ['F1:S1', 'F1:S2'] }] }) });
  const analysis = screen.getByRole('tabpanel', { name: 'Analysis' });
  const movement = within(analysis).getByRole('region', { name: 'How the passage moves' });
  expect(within(analysis).queryByText(/No claims|common answer|Detailed findings/)).toBeNull();
  expect(within(analysis).getByText('No verified overall rhythm assessment was available.')).toBeTruthy();
  expect(within(analysis).getByText(/Showing the complete sections and findings received/)).toBeTruthy();
  expect(within(analysis).getByText('1 report section was left out.')).toBeTruthy();
  expect(screen.getByRole('status').textContent).toBe('Partial reading available.');
  const chip = within(movement).getByRole('button', { name: 'Show sentence S2' });
  act(() => chip.focus());
  fireEvent.click(chip);
  expect(document.activeElement?.getAttribute('data-cadence-sentence-id')).toBe('F1:S2');
  const back = button('Back to How the passage moves');
  fireEvent.click(back);
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(document.activeElement).toBe(chip);
  ui.measure(drawing('corrected', 'text', 2, 'new-figures'));
  selectTab('Analysis');
  expect(chip.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(chip);
  expect(tab('Analysis').getAttribute('aria-selected')).toBe('true');
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('explains the three omitted sections in host order without changing findings, filters or call count', () => {
  const ui = setup();
  ui.start(); ui.done({ status: 'read', reading: reading({ droppedSections: 3, sectionOmissions: [
    { kind: 'movement', reason: 'unmatchedQuote' },
    { kind: 'weight', reason: 'malformed' },
    { kind: 'voice', reason: 'duplicateKind' }
  ] }) });
  const analysis = within(screen.getByRole('tabpanel', { name: 'Analysis' }));
  expect(analysis.getByText('3 report sections were left out.')).toBeTruthy();
  const summary = analysis.getByText('Why sections were left out', { selector: 'summary' });
  const details = summary.closest('details')!;
  expect(details.open).toBe(false);
  act(() => summary.focus());
  expect(document.activeElement).toBe(summary);
  fireEvent.click(summary);
  expect(details.open).toBe(true);
  const explanations = within(details).getAllByRole('listitem');
  expect(explanations.map(item => item.querySelector('strong')?.textContent)).toEqual([
    'How the passage moves', 'Where the weight lands', 'Voice and counterpoint'
  ]);
  expect(explanations[0].textContent).toContain('A quotation did not match the text of the cited sentences.');
  expect(explanations[1].textContent).toContain('The section was incomplete or had an invalid format.');
  expect(explanations[2].textContent).toContain('The reply already contained a verified section of this type.');
  fireEvent.click(analysis.getByRole('tab', { name: 'Works against 2' }));
  expect(details.open).toBe(true);
  expect(within(details).getAllByRole('listitem')).toHaveLength(3);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('shows bounded reasons beside an all-invalid refusal and uses a neutral title for an unidentified section', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'failed', reason: 'allInvalid', droppedSections: 15,
    sectionOmissions: Array.from({ length: 12 }, () => ({ kind: null, reason: 'unknownKind' })) });
  const quote = openEstimate();
  expect(quote.getByRole('alert').textContent).toContain('couldn’t verify any report sections or findings');
  expect(quote.getByText('15 report sections were left out.')).toBeTruthy();
  const summary = quote.getByText('Why sections were left out', { selector: 'summary' });
  fireEvent.click(summary);
  const details = within(summary.closest('details')!);
  expect(details.getByText('Showing reasons for 12 of 15 sections.')).toBeTruthy();
  expect(details.getAllByText('Unidentified section')).toHaveLength(12);
  expect(details.getAllByText('The reply used an unrecognized section type.')).toHaveLength(12);
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('drops a failed reading’s alert and omission reasons once another passage is measured', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'failed', reason: 'allInvalid', droppedSections: 1,
    sectionOmissions: [{ kind: 'verdict', reason: 'unmatchedQuote' }] });
  expect(openEstimate().getByText('Why sections were left out', { selector: 'summary' })).toBeTruthy();
  ui.measure(drawing('another-file', 'other text'));
  const quote = within(screen.getByRole('region', { name: 'Rhythm reading' }));
  expect(quote.queryByText(/couldn’t verify any report sections/)).toBeNull();
  expect(quote.queryByText('1 report section was left out.')).toBeNull();
  expect(quote.queryByText('Why sections were left out')).toBeNull();
  expect(ui.sent(MessageType.CADENCE_LISTEN_RUN)).toHaveLength(1);
});

it('keeps a legacy omission count without showing or guessing reasons', () => {
  const ui = setup(); ui.start(); ui.done({ status: 'read', reading: reading({ droppedSections: 3 }) });
  expect(screen.getByText('3 report sections were left out.')).toBeTruthy();
  expect(screen.queryByText('Why sections were left out')).toBeNull();
});
