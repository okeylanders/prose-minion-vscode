/** @jest-environment jsdom */
import * as React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { MessageType, type WorkshopReadAloudCard as Card, type WorkshopReadAloudEstimate, type WorkshopTurn } from '@messages';
import { useWorkshopReadAloud } from '@hooks/domain/workshop/useWorkshopReadAloud';
import { WorkshopReadAloudCard } from '@components/workshop/readAloud/WorkshopReadAloudCard';
import { createMockVSCode } from '@/__tests__/mocks/vscode';
import { useVSCodeApi } from '@hooks/useVSCodeApi';

jest.mock('@hooks/useVSCodeApi');
const api = createMockVSCode();
const card: Card = { place: { kind: 'file', group: 'chapters', path: 'alice/03.md', startLine: 12, endLine: 18 }, words: 58, sentences: 7 };
const audio: NonNullable<Card['audio']> = { audioId: 'one', url: 'webview://one.mp3', seconds: 18, modelName: 'Eleven v4 Turbo', voice: 'george', cost: { status: 'known', text: 'cost $0.0129' } };
const priced: WorkshopReadAloudEstimate = { status: 'ready', where: 'alice/03.md, lines 12–18', opening: 'Down, down, down.', closing: 'It ended.', planKey: 'k1', modelName: 'Eleven v4 Turbo',
  voice: 'george', seconds: 18, characters: 312, calls: 1, usd: 0.012, byLength: false, remote: false,
  choice: { modelId: 'm', modelName: 'Eleven v4 Turbo', voices: 21, voice: 'george', direction: { thoughts: true, rhythm: 'off', report: false } } };
const turn: WorkshopTurn = { id: 'reply', personaLabel: 'Jill', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', content: 'Listen.', timestamp: 1, excerptVersion: 1 };

const posted = (type: MessageType) => api.postMessage.mock.calls.map(([sent]) => sent).filter(sent => sent.type === type);
const last = (type: MessageType) => posted(type).at(-1)!;
const say = (type: MessageType, payload: object) => act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type, source: 'extension.workshop', timestamp: 1, payload } })); });
const answer = (request: { payload: object }, fields: object) => say(MessageType.WORKSHOP_READ_ALOUD_RESULT, { ...request.payload, ...fields });
const price = (estimate: WorkshopReadAloudEstimate = priced) => answer(last(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE), { action: 'estimate', outcome: 'priced', estimate });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const text = () => screen.getByRole('region', { name: 'Read aloud Jill asked for' }).textContent!;

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
function Room({ value = card, room = 'tea', locked = false }: { value?: Card; room?: string; locked?: boolean }) {
  const controls = useWorkshopReadAloud({ roomKey: room, roomRevision: 1, locked });
  return <><WorkshopReadAloudCard turn={{ ...turn, readAloudCard: value }} controls={controls} /><i data-testid="list">{controls.choosingFor ?? ''}</i></>;
}

beforeEach(() => { api.postMessage.mockClear(); (useVSCodeApi as jest.Mock).mockReturnValue(api); });
afterEach(cleanup);

it('shows the passage, where it is and the price, and sends only the price it showed', () => {
  render(<React.StrictMode><Room /></React.StrictMode>);
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE)).toHaveLength(1);
  expect(text()).toContain('Working out the price…');
  expect(button('Generate').getAttribute('aria-disabled')).toBe('true');
  price();
  for (const words of ['Read aloud: 03.md, 7 sentences', 'Down, down, down. … It ended.', 'Where: alice/03.md, lines 12–18 · 58 words', '1 call · ≈ $0.01 on Eleven v4 Turbo · about 18 seconds of audio',
    'Jill doesn’t hear it, and nothing is sent until you press Generate.', 'kept on this computer, outside your project and this session’s file']) { expect(text()).toContain(words); }
  fireEvent.click(button(/^Generate\. /));
  expect(last(MessageType.WORKSHOP_READ_ALOUD_RUN).payload).toEqual({ turnId: 'reply', roomRevision: 1, requestId: expect.any(String), planKey: 'k1' });
  expect(screen.queryByRole('button', { name: /Generate/ })).toBeNull();
  expect(screen.getByRole('status').textContent).toBe('Generating audio…');
});

it('names both calls when a model first picks the words, and who may keep the text', () => {
  render(<Room />);
  price({ ...priced, calls: 2, keeps: 'may', leftOut: 8 });
  expect(text()).toContain('8 words of it won’t be read: front matter');
  expect(text()).toContain('2 calls · ');
  expect(text()).toContain('The price covers both calls');
  expect(text()).toContain('The provider may keep the text it is sent.');
  fireEvent.click(button(/^Generate\. .*two calls, the last to Eleven v4 Turbo\.$/));
  const run = last(MessageType.WORKSHOP_READ_ALOUD_RUN);
  answer(run, { action: 'run', outcome: 'running', phase: 'stresses' });
  expect(screen.getByRole('status').textContent).toBe('Finding the stresses…');
});

it('takes the price away the moment a choice is made, keeps the passage in view, and asks again once it is saved', () => {
  render(<Room />);
  price();
  fireEvent.click(screen.getByRole('checkbox', { name: /^Read italics as thoughts/ }));
  expect(text()).not.toContain('≈ $0.01');
  expect(text()).toContain('Down, down, down.');
  fireEvent.click(button('Generate'));
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_RUN)).toHaveLength(0);
  const asked = posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE).length;
  say(MessageType.READ_ALOUD_CHOSEN, { requestId: last(MessageType.READ_ALOUD_CHOOSE).payload.requestId, kind: 'thoughts', saved: true });
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE)).toHaveLength(asked + 1);
});

it('opens the voice list for its own passage', () => {
  render(<Room />);
  price();
  fireEvent.click(button('Voice. George. 21 voices'));
  expect(last(MessageType.READ_ALOUD_VOICES_REQUEST).payload).toEqual({ requestId: expect.any(String), snapshotId: 'reply' });
  expect(screen.getByTestId('list').textContent).toBe('reply');
});

it('plays what arrives, with focus on Play, and offers it again or deletes it', () => {
  const view = render(<Room />);
  price();
  button(/^Generate\. /).focus();
  fireEvent.click(button(/^Generate\. /));
  const run = last(MessageType.WORKSHOP_READ_ALOUD_RUN);
  view.rerender(<Room value={{ ...card, audio }} />);
  answer(run, { action: 'run', outcome: 'ready' });
  expect(document.activeElement).toBe(button('Play'));
  expect(text()).toContain('George · Eleven v4 Turbo · cost $0.0129');
  expect(text()).toContain('Audio ready. 18 seconds.');
  expect(text()).not.toContain('Where:');
  fireEvent.click(button('Generate again…'));
  expect(last(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE)).toBeDefined();
  expect(button('Play')).toBeTruthy();
  price();
  fireEvent.click(button('Delete audio'));
  const remove = last(MessageType.WORKSHOP_READ_ALOUD_DELETE);
  expect(remove.payload).toMatchObject({ audioId: 'one' });
  view.rerender(<Room />);
  answer(remove, { action: 'delete', outcome: 'deleted' });
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  expect(text()).toContain('Working out the price…');
});

it('says why a delete was refused beside the player, and prices again when asked', () => {
  render(<Room value={{ ...card, audio }} />);
  fireEvent.click(button('Delete audio'));
  answer(last(MessageType.WORKSHOP_READ_ALOUD_DELETE), { action: 'delete', outcome: 'refused', message: 'Wait for the current operation to finish.' });
  expect(screen.getByRole('alert').textContent).toBe('Wait for the current operation to finish.');
  fireEvent.click(button('Generate again…'));
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE)).toHaveLength(1);
  expect(text()).not.toContain('Wait for the current operation');
});

it('says when the audio is gone, and prices another', () => {
  render(<Room value={{ ...card, audio }} />);
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE)).toHaveLength(0);
  answer(last(MessageType.WORKSHOP_READ_ALOUD_CHECK), { action: 'check', outcome: 'missing' });
  expect(text()).toContain('This audio is no longer available.');
  // Asked once. An answer that asked again would never stop.
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_CHECK)).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
  price();
  fireEvent.click(button(/^Generate again\. /));
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_RUN)).toHaveLength(1);
});

it.each([['first', true], ['last', false]])('never hides new audio for the old one’s missing file, told %s', (_when, oldFirst) => {
  const view = render(<Room value={{ ...card, audio }} />);
  const old = last(MessageType.WORKSHOP_READ_ALOUD_CHECK);
  view.rerender(<Room value={{ ...card, audio: { ...audio, audioId: 'two', url: 'webview://two.mp3' } }} />);
  const fresh = last(MessageType.WORKSHOP_READ_ALOUD_CHECK);
  expect(fresh.payload.audioId).toBe('two');
  const told = [() => answer(old, { action: 'check', outcome: 'missing' }), () => answer(fresh, { action: 'check', outcome: 'present' })];
  for (const tell of oldFirst ? told : told.reverse()) { tell(); }
  expect(button('Play')).toBeTruthy();
  expect(text()).not.toContain('no longer available');
});

it('says which machine keeps the audio, whether or not a price was ever shown', () => {
  const view = render(<Room value={{ ...card, audio }} />);
  expect(text()).toContain('kept on this computer');
  view.rerender(<Room value={{ ...card, audio, remote: true }} />);
  expect(text()).toContain('kept on the remote machine');
  answer(last(MessageType.WORKSHOP_READ_ALOUD_CHECK), { action: 'check', outcome: 'missing' });
  expect(text()).toContain('Its file was removed, or it was made on another computer.');
  expect(text()).not.toContain('remote machine');
});

it('says what a press did under the buttons, and brings it into view', () => {
  const seen: string[] = [];
  Element.prototype.scrollIntoView = function (this: Element) { seen.push(this.className); };
  try {
    render(<Room />);
    price();
    expect(seen).toEqual([]);
    const under = (words: RegExp, control: HTMLElement) => !!(control.compareDocumentPosition(screen.getByText(words)) & Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(button(/^Generate\. /));
    expect(under(/^Generating audio…/, button('Stop'))).toBe(true);
    expect(seen).toEqual(['pm-ra-outcome']);
    answer(last(MessageType.WORKSHOP_READ_ALOUD_RUN), { action: 'run', outcome: 'failed', reason: 'provider' });
    price();
    expect(under(/^The audio didn’t come back/, button(/^Generate\. /))).toBe(true);
    expect(seen.length).toBeGreaterThan(1);
  } finally {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  }
});

it('says what a pick cost when the passage changed before it was read', () => {
  render(<Room />);
  price({ ...priced, calls: 2 });
  fireEvent.click(button(/^Generate\. /));
  const run = last(MessageType.WORKSHOP_READ_ALOUD_RUN);
  answer(run, { action: 'run', outcome: 'changed' });
  answer(run, { action: 'run', outcome: 'cost', cost: { status: 'known', text: 'cost $0.0002' } });
  expect(text()).toContain('has changed since Jill asked');
  expect(text()).toContain('It cost $0.0002.');
});

it('says when no route reads with the chosen model, and checks again', () => {
  render(<Room />);
  price({ status: 'refused', reason: 'noRoute', modelName: 'Eleven v4 Turbo', where: 'alice/03.md', opening: 'Down.', remote: false, choice: priced.choice } as WorkshopReadAloudEstimate);
  expect(text()).toContain('No working route to Eleven v4 Turbo could be found');
  const asked = posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE).length;
  fireEvent.click(button('Check again'));
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE)).toHaveLength(asked + 1);
});

it('stops the run it shows, then says what it may have cost and what it did', () => {
  render(<Room />);
  price();
  fireEvent.click(button(/^Generate\. /));
  const run = last(MessageType.WORKSHOP_READ_ALOUD_RUN);
  fireEvent.click(button('Stop'));
  fireEvent.click(button('Stop'));
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_STOP)).toHaveLength(1);
  expect(last(MessageType.WORKSHOP_READ_ALOUD_STOP).payload).toMatchObject({ runRequestId: run.payload.requestId });
  answer(run, { action: 'run', outcome: 'stopped' });
  expect(text()).toContain('Stopped. No audio was kept. The call may still be charged in full.');
  price();
  answer(run, { action: 'run', outcome: 'cost', cost: { status: 'known', text: 'cost $0.0980' } });
  expect(text()).toContain('It cost $0.0980.');
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_RUN)).toHaveLength(1);
});

it('shows a changed price and waits for another press', () => {
  render(<Room />);
  price();
  fireEvent.click(button(/^Generate\. /));
  answer(last(MessageType.WORKSHOP_READ_ALOUD_RUN), { action: 'run', outcome: 'price-changed', estimate: { ...priced, planKey: 'k2', usd: 0.05 } });
  expect(text()).toContain('Check the price, then press Generate.');
  expect(text()).toContain('≈ $0.05');
  fireEvent.click(button(/^Generate\. /));
  expect(last(MessageType.WORKSHOP_READ_ALOUD_RUN).payload.planKey).toBe('k2');
});

it.each([
  ['The passage this would read has changed since Jill asked.', { action: 'estimate', outcome: 'changed' }, false],
  ['couldn’t be loaded from OpenRouter, so this can’t be read aloud yet.', { action: 'estimate', outcome: 'priced', estimate: { ...priced, status: 'refused', reason: 'noList' } }, true],
  ['Add an OpenRouter key in Settings', { action: 'estimate', outcome: 'priced', estimate: { ...priced, status: 'refused', reason: 'noKey' } }, true],
  ['Your API key just changed', { action: 'estimate', outcome: 'priced', estimate: { ...priced, status: 'refused', reason: 'keyChanging' } }, true],
  ['This passage is about 4,812 words. Read aloud reads up to about 1,500.', { action: 'estimate', outcome: 'priced', estimate: { ...priced, status: 'refused', reason: 'tooLong', words: 4812 } }, false],
  ['couldn’t be measured', { action: 'estimate', outcome: 'refused', message: 'This passage couldn’t be measured.' }, true]
])('says %s', (words, fields, again) => {
  render(<Room />);
  answer(last(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE), fields);
  expect(screen.getByRole('alert').textContent).toContain(words);
  expect(screen.queryByRole('button', { name: /^Generate/ })).toBeNull();
  expect(!!screen.queryByRole('button', { name: 'Check again' })).toBe(again);
  expect(button('Cancel')).toBeTruthy();
});

it('cancels while the price is still out, and stays cancelled', () => {
  const view = render(<Room />);
  fireEvent.click(button('Cancel'));
  expect(posted(MessageType.WORKSHOP_READ_ALOUD_CANCEL)).toHaveLength(1);
  view.rerender(<Room value={{ ...card, cancelled: true }} />);
  expect(text()).toContain('Cancelled.');
  expect(screen.queryAllByRole('button')).toHaveLength(0);
});

it('ignores answers for another room', () => {
  const view = render(<Room />);
  const old = last(MessageType.WORKSHOP_READ_ALOUD_ESTIMATE);
  view.rerender(<Room room="garden" />);
  answer(old, { action: 'estimate', outcome: 'priced', estimate: { ...priced, usd: 9 } });
  expect(text()).not.toContain('$9');
});

it('is the same object until something in it changes, so a streamed reply redraws no finished bubble', () => {
  const { result, rerender } = renderHook(() => useWorkshopReadAloud({ roomKey: 'tea', roomRevision: 1, locked: false }));
  const before = result.current;
  rerender();
  expect(result.current).toBe(before);
});
