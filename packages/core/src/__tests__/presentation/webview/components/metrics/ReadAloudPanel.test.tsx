/** @jest-environment jsdom */
import * as React from 'react';
import { announcePlaying } from '@utils/audioPlayback';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import {
  MessageType, type CadenceDrawingView, type ReadAloudAudioView, type ReadAloudCost, type ReadAloudEstimatePayload, type ReadAloudFailure, type ReadAloudRefusal
} from '@messages';
import { useCadence, type UseCadenceReturn } from '@hooks/domain/useCadence';
import { useModelsSettings } from '@hooks/domain/useModelsSettings';
import { useVSCodeApi } from '@hooks/useVSCodeApi';
import { CadencePanel } from '@components/metrics/cadence/CadencePanel';
import { createMockVSCode } from '@/__tests__/mocks/vscode';

jest.mock('@hooks/useVSCodeApi');

const host = { source: 'extension.metrics' as const, timestamp: 1 };
const drawing = (id = 'first', textIdentity = 'text', words = 58): CadenceDrawingView => ({
  id, textIdentity, measurementIdentity: textIdentity,
  source: { choice: 'selection', fileName: 'alice-ch3.md', startLine: 12, endLine: 18, bytes: 300, words, label: `alice-ch3.md · lines 12–18 · ${words} words selected` },
  sentences: [{ id: 'F1:S1', text: 'Tea.', start: 0, end: 4, syllables: 1, stress: '1', twin: null, words: [], terminal: 'stressed', breaths: [], sags: [], pileups: [] }]
});
const kept: ReadAloudAudioView = {
  audioId: 'audio-1', url: 'webview://audio-1.mp3', seconds: 18, modelName: 'Eleven v4 Turbo', voice: 'george', textIdentity: 'text',
  sourceLabel: 'alice-ch3.md · lines 12–18 · 58 words selected', cost: { status: 'awaited' }
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const panel = () => within(screen.getByRole('region', { name: 'Read aloud' }));
const described = (control: HTMLElement) => control.getAttribute('aria-describedby')?.split(' ').map(id => document.getElementById(id)?.textContent).join(' ') ?? '';

beforeEach(() => {
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) { fireEvent.play(this); });
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { fireEvent.pause(this); });
});
afterEach(() => { jest.restoreAllMocks(); });

function setup() {
  const vscode = createMockVSCode();
  (useVSCodeApi as jest.Mock).mockReturnValue(vscode);
  let cadence!: UseCadenceReturn;
  const Harness = ({ visible = true }: { visible?: boolean }) => {
    const models = useModelsSettings();
    cadence = useCadence(vscode, 'test/reader', true, 'test/reader');
    return visible ? <CadencePanel cadence={cadence} modelsSettings={models} /> : null;
  };
  const view = render(<Harness />);
  const sent = (type: MessageType) => vscode.postMessage.mock.calls.map(([m]) => m).filter(m => m.type === type);
  const last = (type: MessageType) => sent(type).at(-1)?.payload;
  const measure = (snapshot = drawing()) => {
    fireEvent.click(button(/^Measure( again)?$/));
    act(() => cadence.handleMeasureResult({ ...host, type: MessageType.CADENCE_MEASURE_RESULT, payload: {
      requestId: last(MessageType.CADENCE_MEASURE).requestId, status: 'measured', snapshot, project: { available: true, entries: [], storedCount: 0 } } }));
  };
  const answer = (over: object = {}) => act(() => cadence.readAloud.handleEstimate({ ...host, type: MessageType.READ_ALOUD_ESTIMATE, payload: {
    ...last(MessageType.READ_ALOUD_PLAN), remote: false, status: 'ready', planKey: 'plan', modelName: 'Eleven v4 Turbo', voice: 'george',
    choice: { modelId: 'elevenlabs/eleven-v4-turbo', modelName: 'Eleven v4 Turbo', voices: 21, voice: 'george', direction: { thoughts: true, rhythm: 'off', report: false } }, calls: 1,
    seconds: 18.3, characters: 300, byLength: false, usd: 0.012, ...over } as ReadAloudEstimatePayload }));
  const refuse = (refusal: ReadAloudRefusal) => act(() => cadence.readAloud.handleEstimate({ ...host, type: MessageType.READ_ALOUD_ESTIMATE, payload: {
    ...last(MessageType.READ_ALOUD_PLAN), remote: false, status: 'refused', choice: { modelId: 'm', modelName: 'Eleven v4 Turbo' }, ...refusal } }));
  const done = (outcome: { status: 'ready'; audio: ReadAloudAudioView } | { status: 'failed'; reason: ReadAloudFailure } | { status: 'stopped' | 'priceChanged' }) =>
    act(() => cadence.readAloud.handleResult({ ...host, type: MessageType.READ_ALOUD_RESULT, payload: { ...last(MessageType.READ_ALOUD_RUN), ...outcome } }));
  const lateCost = (runId: string, value: ReadAloudCost) => cadence.readAloud.handleCost({ ...host, type: MessageType.READ_ALOUD_COST, payload: { runId, cost: value } });
  const cost = (value: ReadAloudCost) => act(() => lateCost(last(MessageType.READ_ALOUD_RUN).runId, value));
  const audioState = (state: 'present' | 'missing' | 'deleted' | 'notDeleted') => act(() => cadence.readAloud.handleAudioState({ ...host,
    type: MessageType.READ_ALOUD_AUDIO_STATE, payload: { ...last(MessageType.READ_ALOUD_AUDIO_REQUEST), state } }));
  const found = (audio = kept) => act(() => cadence.readAloud.handleFound({ ...host, type: MessageType.READ_ALOUD_FOUND,
    payload: { ...last(MessageType.READ_ALOUD_PLAN), audio } }));
  const chosen = (kind: 'model' | 'voice' | 'rhythm') => act(() => cadence.readAloud.voices.handleChosen({ ...host, type: MessageType.READ_ALOUD_CHOSEN, payload: { requestId: 'c', kind, saved: true } }));
  const progress = (phase: 'stresses' | 'audio') => act(() => cadence.readAloud.handleProgress({ ...host, type: MessageType.READ_ALOUD_PROGRESS, payload: { runId: last(MessageType.READ_ALOUD_RUN).runId, phase } }));
  const voices = () => act(() => cadence.readAloud.voices.handleVoices({ ...host, type: MessageType.READ_ALOUD_VOICES, payload: { ...last(MessageType.READ_ALOUD_VOICES_REQUEST), status: 'ready',
    modelId: 'elevenlabs/eleven-v4-turbo', modelName: 'Eleven v4 Turbo', voices: ['adam', 'george'], selected: 'george', favourites: [], recent: [], sampleUsd: 0.001, samples: [] } }));
  const open = () => fireEvent.click(button('Read aloud'));
  const press = () => { const generate = button(/^Generate audio/); generate.focus(); fireEvent.click(generate); };
  return { sent, last, measure, answer, refuse, done, cost, lateCost, audioState, found, chosen, progress, voices, open, press, show: (visible: boolean) => view.rerender(<Harness visible={visible} />), view };
}
function ready() { const kit = setup(); kit.measure(); kit.open(); kit.answer(); return kit; }
function listening() { const kit = ready(); kit.press(); kit.done({ status: 'ready', audio: kept }); return kit; }

it('asks for no price until the panel opens, and never before a measure', () => {
  const kit = setup();
  kit.open();
  expect(panel().getByText('Measure a passage first to see the price.')).toBeTruthy();
  expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toEqual([]);
  kit.open();
  kit.measure();
  expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toEqual([]);
  kit.open();
  expect(kit.last(MessageType.READ_ALOUD_PLAN)).toEqual({ requestId: expect.any(String), snapshotId: 'first' });
});

it('says beside the price when the provider may keep the text, and only then', () => {
  const kit = ready();
  expect(panel().queryByText('The provider may keep the text it is sent.')).toBeNull();
  kit.view.unmount();
  const other = setup();
  other.measure();
  other.open();
  other.answer({ keeps: 'may' });
  expect(described(button(/^Generate audio\./))).toContain('The provider may keep the text it is sent.');
});

it('says when the provider may keep what its safety checks flag', () => {
  const kit = setup();
  kit.measure(); kit.open(); kit.answer({ keeps: 'flagged' });
  expect(described(button(/^Generate audio\./))).toContain('The provider may keep text its safety checks flag.');
});

it('says when some of the measured words won’t be read', () => {
  const kit = setup();
  kit.measure(); kit.open(); kit.answer({ leftOut: 8 });
  expect(described(button(/^Generate audio\./))).toMatch(/Reads 50 of the 58 measured words, about 18 seconds of audio\. Front matter, code/);
  expect(described(button(/^Generate audio\./))).not.toContain('as measured');
});

it('shows the price, what is sent and where it is kept, and sends only a plan’s name', () => {
  const kit = ready();
  expect(panel().getByText('≈ $0.01 · 1 call')).toBeTruthy();
  expect(button('Voice model (Read aloud). Eleven v4 Turbo')).toBeTruthy();
  expect(button('Voice. George. 21 voices')).toBeTruthy();
  expect(panel().getByText(/The audio is kept on this computer, outside your project\./)).toBeTruthy();
  const generate = button('Generate audio. About 1 cent, one call to Eleven v4 Turbo.');
  expect(described(generate)).toContain('1 sentence, 58 words, about 18 seconds of audio.');
  expect(described(generate)).toContain('Measured source: alice-ch3.md · lines 12–18');
  kit.press();
  expect(kit.last(MessageType.READ_ALOUD_RUN)).toEqual({ requestId: expect.any(String), snapshotId: 'first', planKey: 'plan', runId: expect.any(String) });
  kit.press();
  expect(kit.sent(MessageType.READ_ALOUD_RUN)).toHaveLength(1);
});

it.each([
  [{ usd: 0 }, 'Free · 1 call', 'By the character: 300 characters on Eleven v4 Turbo.'],
  [{ usd: undefined }, 'No price is listed for this voice model · 1 call', 'By the character: 300 characters on Eleven v4 Turbo.'],
  [{ byLength: true, modelName: 'Gemini 3.8 Flash TTS' }, '≈ $0.01 · 1 call', 'By the length of the audio, on Gemini 3.8 Flash TTS. A slower reading costs more.']
])('says each kind of price: %p', (over, line, kind) => {
  const kit = setup();
  kit.measure(); kit.open(); kit.answer(over);
  expect(panel().getByText(line)).toBeTruthy();
  expect(panel().getByText(kind)).toBeTruthy();
});

it('says the audio is on the remote machine where it is', () => {
  const kit = setup();
  kit.measure(); kit.open(); kit.answer({ remote: true });
  expect(panel().getByText(/kept on the remote machine, outside your project/)).toBeTruthy();
});

it('keeps one priced panel open at a time', () => {
  ready();
  fireEvent.click(button('Rhythm reading'));
  expect(button('Read aloud').getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(button('Read aloud'));
  expect(button('Rhythm reading').getAttribute('aria-expanded')).toBe('false');
});

it('holds the measures while audio is made, says why, and stops once', () => {
  const kit = ready();
  kit.press();
  for (const name of ['Measure again', 'Rhythm reading', 'Read aloud']) {
    expect(button(name).getAttribute('aria-disabled')).toBe('true');
    expect(described(button(name))).toBe('Wait for the audio, or Stop.');
    fireEvent.click(button(name));
  }
  expect(kit.sent(MessageType.CADENCE_MEASURE)).toHaveLength(1);
  expect(described(button('Generate audio'))).toBe('Generating audio…');
  expect(screen.getAllByRole('status').at(-1)?.textContent).toBe('Generating audio.');
  fireEvent.click(button('Stop'));
  fireEvent.click(button('Stop'));
  expect(kit.sent(MessageType.READ_ALOUD_STOP)).toHaveLength(1);
  kit.done({ status: 'stopped' });
  expect(panel().getByText('Stopped. No audio was kept. The call may still be charged in full.')).toBeTruthy();
  expect(document.activeElement).toBe(button('Generate audio'));
  // A new price is asked for; nothing is sent until another press.
  expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toHaveLength(2);
  expect(kit.sent(MessageType.READ_ALOUD_RUN)).toHaveLength(1);
});

it('swaps the form for the player and moves to Play without starting', () => {
  const kit = listening();
  expect(document.activeElement).toBe(button('Play'));
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(panel().getByRole('group', { name: 'Read-aloud audio' }).textContent).toContain('alice-ch3.md · lines 12–18George · Eleven v4 Turbo');
  expect(screen.queryByRole('button', { name: /^Generate audio/ })).toBeNull();
  expect(screen.getAllByRole('status').at(-1)?.textContent).toBe('Audio ready. 18 seconds.');
  kit.answer();
  fireEvent.click(button('Generate again…'));
  expect(button(/^Generate audio\. About/)).toBeTruthy();
  expect(button('Play')).toBeTruthy();
});

it('adds what it cost when OpenRouter says, or that it didn’t', () => {
  const kit = listening();
  const facts = () => panel().getByRole('group', { name: 'Read-aloud audio' }).querySelector('.pm-audio-facts')?.textContent;
  expect(facts()).toMatch(/George · Eleven v4 Turbo$/);
  kit.cost({ status: 'known', text: 'cost $0.0129' });
  expect(facts()).toMatch(/George · Eleven v4 Turbo · cost \$0\.0129$/);
  kit.cost({ status: 'unreported' });
  expect(facts()).toMatch(/ · cost not reported$/);
});

it('says what a stopped or failed call cost in the end', () => {
  const kit = ready();
  kit.press(); kit.done({ status: 'stopped' }); kit.answer();
  kit.cost({ status: 'known', text: 'cost $0.0980' });
  expect(panel().getByText('Stopped. No audio was kept. It cost $0.0980.')).toBeTruthy();
  kit.press(); kit.done({ status: 'failed', reason: 'notAudio' }); kit.answer();
  expect(panel().queryByText('It cost $0.0980.')).toBeNull();
  kit.cost({ status: 'known', text: 'cost unavailable, billed to your ElevenLabs key' });
  expect(panel().getByText('Cost unavailable, billed to your ElevenLabs key.')).toBeTruthy();
});

it('keeps each late charge with its own call', () => {
  const kit = ready();
  const charge = (runId: string, text: string) => act(() => kit.lateCost(runId, { status: 'known', text }));
  kit.press(); kit.done({ status: 'stopped' }); kit.answer();
  const stopped = kit.last(MessageType.READ_ALOUD_RUN).runId;
  kit.press(); kit.done({ status: 'ready', audio: kept });
  charge(stopped, 'cost $0.0980');
  expect(panel().queryByText(/0\.0980/)).toBeNull();
  const heard = kit.last(MessageType.READ_ALOUD_RUN).runId;
  charge(heard, 'cost $0.0129');
  expect(panel().getByRole('group', { name: 'Read-aloud audio' }).textContent).toContain('cost $0.0129');
});

it('gives the audio still shown its charge after a newer call has failed', () => {
  const kit = listening();
  const heard = kit.last(MessageType.READ_ALOUD_RUN).runId;
  fireEvent.click(button('Generate again…')); kit.answer();
  kit.press(); kit.done({ status: 'failed', reason: 'provider' }); kit.answer();
  expect(kit.last(MessageType.READ_ALOUD_RUN).runId).not.toBe(heard);
  act(() => kit.lateCost(heard, { status: 'known', text: 'cost $0.0129' }));
  expect(panel().getByRole('group', { name: 'Read-aloud audio' }).textContent).toContain('cost $0.0129');
  expect(panel().queryByText(/It cost/)).toBeNull();
});

it('never shows the first stopped call’s charge under the second', () => {
  const kit = ready();
  kit.press(); kit.done({ status: 'stopped' }); kit.answer();
  const first = kit.last(MessageType.READ_ALOUD_RUN).runId;
  kit.press(); kit.done({ status: 'stopped' }); kit.answer();
  act(() => kit.lateCost(first, { status: 'known', text: 'cost $0.0980' }));
  expect(panel().queryByText(/0\.0980/)).toBeNull();
  kit.cost({ status: 'known', text: 'cost $0.0110' });
  expect(panel().getByText('Stopped. No audio was kept. It cost $0.0110.')).toBeTruthy();
});

it('says when the audio may have stopped early', () => {
  const kit = ready();
  kit.press();
  kit.done({ status: 'ready', audio: { ...kept, seconds: 252, expectedSeconds: 480 } });
  expect(panel().getByText(/The passage should take about 8 minutes, and this audio is about 4 minutes\./)).toBeTruthy();
});

it('brings back a kept reading of the same passage, and marks one of an earlier text', () => {
  const kit = setup();
  kit.measure(); kit.open(); kit.found(); kit.answer();
  expect(button('Play')).toBeTruthy();
  kit.measure(drawing('second', 'changed'));
  kit.answer();
  expect(panel().getByText('Read from an earlier version of this text')).toBeTruthy();
});

it('deletes at once, and says so when it can’t', () => {
  const kit = listening();
  kit.answer();
  fireEvent.click(button('Delete audio'));
  expect(kit.last(MessageType.READ_ALOUD_AUDIO_REQUEST)).toMatchObject({ audioId: 'audio-1', action: 'delete' });
  kit.audioState('notDeleted');
  expect(panel().getByRole('alert').textContent).toBe('The audio couldn’t be deleted. Try again.');
  fireEvent.click(button('Delete audio'));
  kit.audioState('deleted');
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  expect(button(/^Generate audio\. About/)).toBeTruthy();
});

it('finds a removed file on opening, and offers to make it again', () => {
  const kit = listening();
  kit.answer();
  expect(kit.last(MessageType.READ_ALOUD_AUDIO_REQUEST)).toMatchObject({ action: 'check' });
  kit.audioState('missing');
  expect(panel().getByText('This audio is no longer available.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  expect(button(/^Generate audio\. About/)).toBeTruthy();
});

it('tells a file that won’t play from one that’s gone', () => {
  const kit = listening();
  fireEvent.error(kit.view.container.querySelector('audio')!);
  kit.audioState('present');
  expect(panel().getByRole('alert').textContent).toBe('This audio couldn’t be played here.');
});

it('pauses when the tool is left and picks up the place on return', () => {
  const kit = listening();
  const audio = kit.view.container.querySelector('audio')!;
  audio.currentTime = 7;
  fireEvent.timeUpdate(audio);
  kit.show(false);
  expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  kit.show(true);
  expect(screen.getByText('0:07 / 0:18')).toBeTruthy();
});

it.each([
  [{ reason: 'noKey' }, 'Add an OpenRouter key in Settings to use Read aloud.'],
  [{ reason: 'tooLong', words: 4812 }, 'up to about 1,500 words. This one is about 4,812.'],
  [{ reason: 'modelLimit', limit: 2000, characters: 8204 }, 'reads up to 2,000 characters at a time. This passage is 8,204.'],
  [{ reason: 'modelGone' }, 'isn’t in OpenRouter’s list now'],
  [{ reason: 'voiceGone', modelName: 'Aura-2' }, 'Aura-2 doesn’t list the chosen voice now'],
  [{ reason: 'nothingToRead' }, 'no words to read aloud'],
  [{ reason: 'expired' }, 'Measure again']
] as [ReadAloudRefusal, string][])('explains %p and stays focusable', (refusal, words) => {
  const kit = setup();
  kit.measure(); kit.open(); kit.refuse(refusal);
  expect(panel().getByRole('alert').textContent).toContain(words);
  const generate = button('Generate audio');
  expect(generate.getAttribute('aria-disabled')).toBe('true');
  expect(generate.hasAttribute('disabled')).toBe(false);
  expect(described(generate)).toContain(words);
  fireEvent.click(generate);
  expect(kit.sent(MessageType.READ_ALOUD_RUN)).toEqual([]);
});

it.each(['noList', 'keyChanging'] as const)('asks again on Check again after %s', reason => {
  const kit = setup();
  kit.measure(); kit.open(); kit.refuse({ reason });
  fireEvent.click(button('Check again'));
  expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toHaveLength(2);
});

it.each([
  ['provider', 'may still be charged'], ['notAudio', 'no audio that could be played'], ['credit', 'out of credit'], ['budget', 'spending limit'],
  ['rateLimited', 'Try again in a moment'], ['keyChanged', 'API key changed'], ['notSaved', 'couldn’t be saved'], ['noKey', 'didn’t accept the API key']
] as [ReadAloudFailure, string][])('says what %s came to, and waits for another press', (reason, words) => {
  const kit = ready();
  kit.press();
  kit.done({ status: 'failed', reason });
  expect(panel().getByRole('alert').textContent).toContain(words);
  kit.answer();
  expect(kit.sent(MessageType.READ_ALOUD_RUN)).toHaveLength(1);
  expect(button(/^Generate audio\. About/)).toBeTruthy();
});

it('offers another model when this one can’t read the passage, and prices the new choice', () => {
  const kit = setup();
  kit.measure();
  kit.open();
  kit.refuse({ reason: 'modelLimit', characters: 1200, limit: 200 });
  expect(panel().getByText(/Choose another voice model, or select a shorter passage\./)).toBeTruthy();
  fireEvent.click(button('Choose another model'));
  expect(screen.getByRole('dialog', { name: 'Voice model (Read aloud) browser' })).toBeTruthy();
  const asked = kit.sent(MessageType.READ_ALOUD_PLAN).length;
  kit.chosen('model');
  expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toHaveLength(asked + 1);
});

it('locks the model and the voice while a call is out', () => {
  const kit = ready();
  kit.press();
  for (const name of [/^Voice model/, /^Voice\. George/]) { expect((button(name) as HTMLButtonElement).disabled).toBe(true); }
});

it('counts a sample being made as a paid call', () => {
  const kit = ready();
  fireEvent.click(button(/^Voice\. George/));
  kit.voices();
  fireEvent.click(button(/^Hear Adam/));
  fireEvent.click(button('Close'));
  kit.press();
  expect(kit.sent(MessageType.READ_ALOUD_RUN)).toEqual([]);
  expect(described(button(/^Generate audio/))).toContain('Wait for the voice sample.');
  const measures = kit.sent(MessageType.CADENCE_MEASURE).length;
  fireEvent.click(button('Measure again'));
  expect(kit.sent(MessageType.CADENCE_MEASURE)).toHaveLength(measures);
  expect(described(button('Measure again'))).toContain('Wait for the voice sample.');
});

it('says when no route reads with the chosen model, and offers another model or another try', () => {
  const kit = setup();
  kit.measure(); kit.open();
  kit.refuse({ reason: 'noRoute', modelName: 'Eleven v4 Turbo' });
  expect(described(button(/^Generate audio/))).toContain('No working route to Eleven v4 Turbo could be found');
  expect(button('Choose another model')).toBeTruthy();
  const plans = kit.sent(MessageType.READ_ALOUD_PLAN).length;
  fireEvent.click(button('Check again'));
  expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toHaveLength(plans + 1);
});

it('shows one voice as text, with nothing to choose', () => {
  const kit = setup();
  kit.measure();
  kit.open();
  kit.answer({ choice: { modelId: 'm', modelName: 'Chatterbox Turbo', voices: 1, voice: 'default' } });
  expect(panel().getByText('Default')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Voice\. / })).toBeNull();
});

describe('how it is to be read', () => {
  const radio = (name: RegExp) => screen.getByRole('radio', { name }) as HTMLInputElement;
  const thoughts = () => screen.getByRole('checkbox', { name: /^Read italics as thoughts/ }) as HTMLInputElement;
  const of = (direction?: object) => ({ modelId: 'elevenlabs/eleven-v4-turbo', modelName: 'Eleven v4 Turbo', voices: 21, voice: 'george', ...(direction && { direction }) });
  const opened = (over: object) => { const kit = setup(); kit.measure(); kit.open(); kit.answer(over); return kit; };

  it('starts with thoughts on and the rhythm off, and each choice is a setting that prices again', () => {
    const kit = ready();
    expect([thoughts().checked, radio(/^Off/).checked]).toEqual([true, true]);
    fireEvent.click(radio(/^Measured rhythm Pauses|^Measured rhythmPauses/));
    expect(kit.last(MessageType.READ_ALOUD_CHOOSE)).toEqual({ requestId: expect.any(String), kind: 'rhythm', rhythm: 'measured' });
    const asked = kit.sent(MessageType.READ_ALOUD_PLAN).length;
    kit.chosen('rhythm');
    expect(kit.sent(MessageType.READ_ALOUD_PLAN)).toHaveLength(asked + 1);
    kit.answer({ choice: of({ thoughts: true, rhythm: 'measured', report: false }), calls: 2 });
    expect(panel().getByText('≈ $0.01 · 2 calls')).toBeTruthy();
    expect(button('Generate audio. About 1 cent, two calls, the last to Eleven v4 Turbo.')).toBeTruthy();
    fireEvent.click(thoughts());
    expect(thoughts().checked).toBe(false);
    expect(kit.last(MessageType.READ_ALOUD_CHOOSE)).toEqual({ requestId: expect.any(String), kind: 'thoughts', on: false });
  });

  it('can’t buy the old price between a choice and the new one', () => {
    const kit = opened({ choice: of({ thoughts: true, rhythm: 'measured', report: false }), calls: 2 });
    fireEvent.click(radio(/^Off/));
    fireEvent.click(button(/^Generate audio/));
    expect(kit.sent(MessageType.READ_ALOUD_RUN)).toEqual([]);
    expect(described(button(/^Generate audio/))).toBe('Pricing…');
    kit.chosen('rhythm');
    kit.answer();
    kit.press();
    expect(kit.sent(MessageType.READ_ALOUD_RUN)).toHaveLength(1);
  });

  it.each([['helper', 'No price is listed for the helper model · 2 calls'], ['voice', 'No price is listed for this voice model · 2 calls']])('says both calls when the %s has no price', (unpriced, words) => {
    opened({ calls: 2, usd: undefined, unpriced });
    expect(panel().getByText(words)).toBeTruthy();
  });

  it('offers the report only when this passage has one', () => {
    const kit = ready();
    expect(described(radio(/and Scansion Report/))).toBe('There’s no Scansion Report for this passage yet.');
    fireEvent.click(radio(/and Scansion Report/));
    expect(kit.sent(MessageType.READ_ALOUD_CHOOSE)).toEqual([]);
    kit.chosen('rhythm');
    kit.answer({ choice: of({ thoughts: true, rhythm: 'off', report: true }) });
    fireEvent.click(radio(/and Scansion Report/));
    expect(kit.last(MessageType.READ_ALOUD_CHOOSE)).toMatchObject({ rhythm: 'measured-and-report' });
  });

  it('says which call is out, locks the choices, and says what the voice followed', () => {
    const kit = opened({ choice: of({ thoughts: true, rhythm: 'measured', report: false }), calls: 2 });
    kit.press();
    kit.progress('stresses');
    expect(panel().getByText('Finding the stresses…')).toBeTruthy();
    fireEvent.click(radio(/^Off/));
    fireEvent.click(thoughts());
    expect(kit.sent(MessageType.READ_ALOUD_CHOOSE)).toEqual([]);
    kit.progress('audio');
    expect(panel().getByText('Generating audio…')).toBeTruthy();
    kit.done({ status: 'ready', audio: { ...kept, rhythm: 'report' } });
    expect(panel().getByText(/George · Eleven v4 Turbo · rhythm and report/)).toBeTruthy();
  });

  it('says one thing where a model can’t be directed', () => {
    const kit = opened({ choice: of() });
    const box = screen.getByRole('checkbox', { name: /^Thoughts and rhythm/ }) as HTMLInputElement;
    expect(described(box)).toBe('Not available: this voice model can’t be directed. It reads your words as they are. Eleven v4 Turbo and Gemini can.');
    fireEvent.click(box);
    expect(box.checked).toBe(false);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(kit.sent(MessageType.READ_ALOUD_CHOOSE)).toEqual([]);
  });
});

it('says what became of a press after the button that was pressed, not above the choices', () => {
  const kit = ready();
  const follows = (words: string | RegExp) => !!(button(/^Generate audio/).compareDocumentPosition(panel().getByText(words)) & Node.DOCUMENT_POSITION_FOLLOWING);
  kit.press();
  expect(follows('Generating audio…')).toBe(true);
  kit.done({ status: 'failed', reason: 'provider' }); kit.answer();
  expect(follows(/^The audio didn’t come back/)).toBe(true);
  kit.press(); kit.done({ status: 'stopped' }); kit.answer();
  expect(follows(/^Stopped\./)).toBe(true);
  kit.press(); kit.done({ status: 'priceChanged' }); kit.answer();
  expect(follows(/^The price or your API key changed\./)).toBe(true);
});

it('comes into view when it is pressed open, and again once the price fills it, but never by itself', () => {
  const seen: (string | null)[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.getAttribute('aria-label')); };
  try {
    const kit = setup();
    kit.measure();
    expect(seen).toEqual([]);
    kit.open();
    expect(seen).toEqual(['Read aloud']);
    kit.answer();
    expect(seen).toEqual(['Read aloud', 'Read aloud']);
    kit.chosen('voice');
    kit.answer();
    kit.show(false);
    kit.show(true);
    kit.open();
    expect(seen).toHaveLength(2);
  } finally {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  }
});

it('pauses for another player in the window, and only for another', () => {
  listening();
  fireEvent.click(button('Play'));
  expect(button('Pause')).toBeTruthy();
  const sample = document.createElement('audio');
  act(() => announcePlaying(sample));
  expect(button('Play')).toBeTruthy();
});
