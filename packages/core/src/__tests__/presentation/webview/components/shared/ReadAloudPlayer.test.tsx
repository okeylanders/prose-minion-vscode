/** @jest-environment jsdom */
import * as React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReadAloudPlayer, audioClock } from '@components/shared/ReadAloudPlayer';

let play: jest.SpyInstance;
let pause: jest.SpyInstance;
beforeEach(() => {
  play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) { fireEvent.play(this); });
  pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { fireEvent.pause(this); });
});
afterEach(() => { cleanup(); jest.restoreAllMocks(); });

function show(props: Partial<React.ComponentProps<typeof ReadAloudPlayer>> = {}) {
  const view = render(<ReadAloudPlayer label="Read-aloud audio" src="webview://a.mp3" seconds={18} onUnplayable={jest.fn()} {...props}>facts</ReadAloudPlayer>);
  const audio = view.container.querySelector('audio')!;
  return { ...view, audio, slider: screen.getByRole<HTMLInputElement>('slider', { name: 'Position' }) };
}

it('waits for a press, then plays and pauses under one button', async () => {
  show();
  expect(play).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  expect(play).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
});

it('still says Play when VS Code refuses to start the sound', async () => {
  play.mockRejectedValue(new DOMException('no gesture', 'NotAllowedError'));
  show();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
});

it('moves five seconds a key, and to either end, saying where it is', () => {
  const { audio, slider } = show();
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(audio.currentTime).toBe(5);
  expect(slider.getAttribute('aria-valuetext')).toBe('5 seconds of 18');
  expect(screen.getByText('0:05 / 0:18')).toBeTruthy();
  fireEvent.keyDown(slider, { key: 'End' });
  expect(audio.currentTime).toBe(18);
  fireEvent.keyDown(slider, { key: 'ArrowLeft' });
  expect(audio.currentTime).toBe(13);
  fireEvent.keyDown(slider, { key: 'Home' });
  expect(audio.currentTime).toBe(0);
});

it('starts over from the end', async () => {
  const { audio } = show();
  audio.currentTime = 18;
  fireEvent.ended(audio);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  expect(audio.currentTime).toBe(0);
});

it('pauses on leaving, and comes back to where it was', () => {
  const onPosition = jest.fn();
  const first = show({ onPosition });
  first.audio.currentTime = 7;
  fireEvent.timeUpdate(first.audio);
  first.unmount();
  expect(pause).toHaveBeenCalled();
  expect(onPosition).toHaveBeenCalledWith(7);
  const { audio } = show({ position: 7 });
  fireEvent.loadedMetadata(audio);
  expect(audio.currentTime).toBe(7);
});

it('reports a file that would not load', () => {
  const onUnplayable = jest.fn();
  fireEvent.error(show({ onUnplayable }).audio);
  expect(onUnplayable).toHaveBeenCalledTimes(1);
});

it.each([[0, '0:00'], [65.9, '1:05'], [600, '10:00']])('writes %p seconds as %s', (seconds, clock) => { expect(audioClock(seconds)).toBe(clock); });
