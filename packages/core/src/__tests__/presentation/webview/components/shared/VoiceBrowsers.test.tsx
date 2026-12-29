/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MessageType, type ReadAloudModelView, type ReadAloudSampleResultPayload, type ReadAloudVoicesPayload } from '@messages';
import { useReadAloudVoices, type UseReadAloudVoicesReturn } from '@hooks/domain/useReadAloudVoices';
import { VoiceModelPicker } from '@components/shared/voices/VoiceModelBrowser';
import { VoicePickerModal } from '@components/shared/voices/VoicePickerModal';

const host = { source: 'extension.metrics' as const, timestamp: 1 };
const model = (over: Partial<ReadAloudModelView>): ReadAloudModelView => ({ id: 'a/one', name: 'A: One', voices: 21, retention: 'none', rate: '$40 per million characters.', fits: true, usd: 0.012, ...over });
const MODELS = [model({ id: 'b/short', name: 'B: Short', voices: 1, maxCharacters: 200, fits: false, retention: 'may', usd: undefined }),
  model({}), model({ id: 'c/flag', name: 'C: Flag', retention: 'flagged', maxCharacters: 100_000 })];
const button = (name: string | RegExp) => screen.getByRole('button', { name });
let play: jest.SpyInstance;
beforeEach(() => {
  play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { fireEvent.pause(this); });
});
afterEach(() => { jest.restoreAllMocks(); });

function setup(view: 'models' | 'voices', measured = true) {
  const snapshotId = measured ? 'snap' : undefined;
  const post = jest.fn();
  const onChosen = jest.fn();
  const onChoosing = jest.fn();
  let voices!: UseReadAloudVoicesReturn;
  let next = 0;
  const nextId = () => `id-${++next}`;
  const canStart = () => true;
  const Harness = () => {
    voices = useReadAloudVoices({ post, nextId, snapshotId, canStart, onChosen, onChoosing });
    const [open, setOpen] = React.useState(view === 'voices');
    return view === 'models' ? <VoiceModelPicker voices={voices} name={voices.modelName} open={open} onOpen={setOpen} />
      : open ? <VoicePickerModal voices={voices} onClose={() => setOpen(false)} /> : null;
  };
  render(<Harness />);
  const last = (type: MessageType) => post.mock.calls.filter(([t]) => t === type).at(-1)?.[1];
  const models = (passage = snapshotId ? { words: 58, characters: 300 } : undefined, requestId = last(MessageType.READ_ALOUD_MODELS_REQUEST).requestId) =>
    act(() => voices.handleModels({ ...host, type: MessageType.READ_ALOUD_MODELS, payload: { requestId, status: 'ready', thoughts: true, rhythm: 'off', selected: 'a/one', selectedName: 'One', models: MODELS, ...(passage && { passage }) } }));
  const list = (over: Partial<Extract<ReadAloudVoicesPayload, { status: 'ready' }>> = {}) => {
    act(() => voices.loadVoices());
    act(() => voices.handleVoices({ ...host, type: MessageType.READ_ALOUD_VOICES, payload: { ...last(MessageType.READ_ALOUD_VOICES_REQUEST), status: 'ready', offerId: 'offer-1', modelId: 'a/one', modelName: 'One',
      voices: ['adam', 'bella', 'george'], selected: 'george', favourites: [], recent: [], sampleUsd: 0.0016, samples: [], ...over } }));
  };
  const answer = (outcome: object) => act(() => voices.handleSample({ ...host, type: MessageType.READ_ALOUD_SAMPLE_RESULT,
    payload: { ...last(MessageType.READ_ALOUD_SAMPLE), ...outcome } as ReadAloudSampleResultPayload }));
  return { post, onChosen, onChoosing, last, models, list, answer, voices: () => voices };
}
const names = () => [...document.querySelectorAll('.pm-voice-name')].map(node => node.firstChild?.textContent);

describe('the voice model browser', () => {
  it('opens on the models that read this passage, each with its price', () => {
    const kit = setup('models');
    fireEvent.click(button(/^Voice model/));
    kit.models();
    expect(button('Reads this passage 2').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('B: Short')).toBeNull();
    expect(within(button(/A: One/)).getByText('≈ $0.01')).toBeTruthy();
    fireEvent.click(button('All 3'));
    const short = button(/B: Short/);
    expect(short.textContent).toContain('No price');
    expect(short.textContent).toContain('1 voice');
    expect(short.textContent).toContain('may keep the text');
    fireEvent.click(button('Zero retention 2'));
    expect(screen.queryByText('B: Short')).toBeNull();
    expect(screen.getByText(/may keep text its safety checks flag/)).toBeTruthy();
  });

  it('shows only rates before a measure', () => {
    const kit = setup('models', false);
    fireEvent.click(button(/^Voice model/));
    expect(kit.last(MessageType.READ_ALOUD_MODELS_REQUEST)).toEqual({ requestId: 'id-1' });
    kit.models(undefined);
    expect(screen.queryByText('this passage')).toBeNull();
    expect(screen.getAllByText('$40 per million characters.')).toHaveLength(3);
  });

  it('chooses, closes and asks for a new price', () => {
    const kit = setup('models');
    fireEvent.click(button(/^Voice model/));
    kit.models(undefined, 'an older request');
    expect(screen.queryByText('A: One')).toBeNull();
    kit.models();
    fireEvent.click(button(/C: Flag/));
    expect(kit.last(MessageType.READ_ALOUD_CHOOSE)).toMatchObject({ kind: 'model', modelId: 'c/flag' });
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => kit.voices().handleChosen({ ...host, type: MessageType.READ_ALOUD_CHOSEN, payload: { requestId: null, kind: 'model', saved: true } }));
    expect(kit.onChosen).toHaveBeenCalledTimes(1);
  });
});

describe('the voice picker', () => {
  it('draws 500 voices fifty at a time and searches all of them', () => {
    const kit = setup('voices');
    const ids = Array.from({ length: 502 }, (_, i) => `en-${i % 3 ? 'US' : 'GB'}-Voice${String.fromCharCode(97 + i % 26)}${String.fromCharCode(97 + Math.floor(i / 26))}`);
    kit.list({ voices: ids, selected: ids[501] });
    expect(names()).toHaveLength(50);
    expect(names()[0]).toBe('Voiceht');
    fireEvent.click(button('Show 50 more'));
    expect(names()).toHaveLength(100);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search 502 voices' }), { target: { value: 'voicegt' } });
    expect(names()).toEqual(['Voicegt']);
  });

  it('filters by language only when the ids hold more than one', () => {
    const kit = setup('voices');
    kit.list();
    expect([...document.querySelectorAll('.mb-chip')].map(chip => chip.textContent)).toEqual(['All 3', 'Favourites 0', 'Recent 0']);
    kit.list({ voices: ['flux-aisha-en', 'flux-ben-en', 'flux-luz-es', 'flux-hugo-de', 'flux-aiko-ja'], selected: 'flux-ben-en' });
    fireEvent.click(button('English 2'));
    expect(names()).toEqual(['Ben', 'Aisha']);
    fireEvent.click(button('2 more languages 2'));
    expect(names()).toHaveLength(2);
  });

  it('keeps a favourite by its star and lists it alone', () => {
    const kit = setup('voices');
    kit.list();
    fireEvent.click(button('Favourite Bella'));
    expect(kit.last(MessageType.READ_ALOUD_CHOOSE)).toMatchObject({ kind: 'favourite', voice: 'bella', on: true });
    expect(button('Favourite Bella').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Favourites 1'));
    expect(names()).toEqual(['Bella']);
  });

  it('chooses a voice and closes', () => {
    const kit = setup('voices');
    kit.list();
    fireEvent.click(button('Adam'));
    expect(kit.last(MessageType.READ_ALOUD_CHOOSE)).toMatchObject({ kind: 'voice', modelId: 'a/one', voice: 'adam' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('makes one sample from one press, keeps the focus, then plays it for nothing', () => {
    const kit = setup('voices');
    kit.list();
    const hear = button('Hear Adam. Less than one cent.');
    hear.focus();
    fireEvent.click(hear);
    fireEvent.click(button('Hear Bella. Less than one cent.'));
    expect(kit.post.mock.calls.filter(([type]) => type === MessageType.READ_ALOUD_SAMPLE)).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('Making a sample of Adam…');
    kit.answer({ status: 'ready', sample: { voice: 'adam', url: 'webview://a.mp3', seconds: 3 } });
    expect(document.activeElement).toBe(button('Play the sample of Adam'));
    expect(play).not.toHaveBeenCalled();
    fireEvent.click(button('Play the sample of Adam'));
    expect(play).toHaveBeenCalledTimes(1);
    const heard = jest.fn();
    window.addEventListener('pm-audio-playing', heard);
    fireEvent.play(document.querySelector('audio')!);
    window.removeEventListener('pm-audio-playing', heard);
    expect(heard).toHaveBeenCalledTimes(1);
    fireEvent.click(button('Stop the sample of Adam'));
    expect(button('Play the sample of Adam')).toBeTruthy();
    expect(kit.post.mock.calls.filter(([type]) => type === MessageType.READ_ALOUD_SAMPLE)).toHaveLength(1);
  });

  it('says why a sample didn’t come, and asks again only by a press', () => {
    const kit = setup('voices');
    kit.list();
    fireEvent.click(button(/^Hear Adam/));
    expect(kit.last(MessageType.READ_ALOUD_SAMPLE)).toMatchObject({ offerId: 'offer-1' });
    kit.answer({ status: 'priceChanged', newOfferId: 'offer-2', sampleUsd: 0.02 });
    expect(screen.getByRole('status').textContent).toBe('Adam: The price or your API key changed. Check the price, then press again.');
    fireEvent.click(button('Hear Adam. About 2 cents.'));
    expect(kit.last(MessageType.READ_ALOUD_SAMPLE)).toMatchObject({ offerId: 'offer-2' });
    expect(kit.post.mock.calls.filter(([type]) => type === MessageType.READ_ALOUD_SAMPLE)).toHaveLength(2);
  });

  it('asks for the new model’s voices when Settings changes the model under an open list', () => {
    const kit = setup('voices');
    kit.list();
    const before = kit.last(MessageType.READ_ALOUD_VOICES_REQUEST).requestId;
    act(() => kit.voices().handleChosen({ ...host, type: MessageType.READ_ALOUD_CHOSEN, payload: { requestId: null, kind: 'model', saved: true } }));
    expect(kit.last(MessageType.READ_ALOUD_VOICES_REQUEST).requestId).not.toBe(before);
    expect(screen.getByText('Loading the voices…')).toBeTruthy();
  });

  it('offers a sample again when the kept one couldn’t be played', () => {
    const kit = setup('voices');
    kit.list({ samples: [{ voice: 'adam', url: 'webview://gone.mp3', seconds: 3 }] });
    fireEvent.click(button('Play the sample of Adam'));
    fireEvent.error(document.querySelector('audio')!);
    expect(screen.getByRole('status').textContent).toBe('Adam: That sample couldn’t be played. If it’s still kept, the button plays it for free. If not, it’s a new call at the price shown.');
    expect(button('Hear Adam. Less than one cent.')).toBeTruthy();
    expect(kit.post.mock.calls.filter(([type]) => type === MessageType.READ_ALOUD_SAMPLE)).toEqual([]);
  });
});
