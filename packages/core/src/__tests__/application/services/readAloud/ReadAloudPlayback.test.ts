import { ReadAloudPlayback } from '@/application/services/readAloud/ReadAloudPlayback';

it('pauses every other view, and only while they are here', () => {
  const window = new ReadAloudPlayback();
  const paused = { sidebar: jest.fn(), jill: jest.fn(), margot: jest.fn() };
  const sidebar = window.join(paused.sidebar);
  const jill = window.join(paused.jill);
  const margot = window.join(paused.margot);
  sidebar.playing();
  expect([paused.sidebar, paused.jill, paused.margot].map(({ mock }) => mock.calls.length)).toEqual([0, 1, 1]);
  margot.dispose();
  margot.playing();
  jill.playing();
  expect([paused.sidebar, paused.jill, paused.margot].map(({ mock }) => mock.calls.length)).toEqual([1, 1, 1]);
});
