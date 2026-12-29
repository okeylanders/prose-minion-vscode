import { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import { createFakeGlobalState, createFakeSettings } from '../../../mocks/platform';

const held = (model?: unknown, state: Record<string, unknown> = {}) =>
  new ReadAloudChoices(createFakeSettings({ 'proseMinion.readAloud.model': model }), createFakeGlobalState(state));

it('starts on one model and voice, and reads an empty or damaged setting as that', () => {
  for (const model of [undefined, '', '  ', 7]) { expect(held(model).model()).toBe('elevenlabs/eleven-v4-turbo'); }
  expect(held(' x/voice ').model()).toBe('x/voice');
  expect(held().voice('elevenlabs/eleven-v4-turbo')).toBe('george');
  expect(held().voice('x/voice')).toBeUndefined();
});

it('starts with thoughts on and the rhythm off, and reads an odd rhythm as off', () => {
  const of = (values: Record<string, unknown>) => new ReadAloudChoices(createFakeSettings(values), createFakeGlobalState());
  expect([of({}).thoughts(), of({}).rhythm()]).toEqual([true, 'off']);
  expect(of({ 'proseMinion.readAloud.thoughts': false }).thoughts()).toBe(false);
  for (const value of ['loud', true, 1]) { expect(of({ 'proseMinion.readAloud.rhythm': value }).rhythm()).toBe('off'); }
  for (const value of ['measured', 'measured-and-report']) { expect(of({ 'proseMinion.readAloud.rhythm': value }).rhythm()).toBe(value); }
});

it('remembers each model’s last voice, its favourites and its last five', async () => {
  const choices = held();
  for (const voice of ['ada', 'ben', 'cal', 'dot', 'eve', 'fay', 'ben']) { await choices.chooseVoice('x/voice', voice); }
  await choices.favourite('x/voice', 'cal', true);
  await choices.favourite('x/voice', 'cal', true);
  expect(choices.voices('x/voice')).toEqual({ last: 'ben', favourites: ['cal'], recent: ['ben', 'fay', 'eve', 'dot', 'cal'] });
  await choices.favourite('x/voice', 'cal', false);
  expect(choices.voices('x/voice').favourites).toEqual([]);
  expect(choices.voices('y/voice')).toEqual({ favourites: [], recent: [] });
});

it.each([['text'], [[]], [{ 'x/voice': 'odd' }], [{ 'x/voice': { last: 4, favourites: 'a', recent: [1, 'ben'] } }]])('reads past damaged state %#', state => {
  const { last, favourites } = held(undefined, { 'proseMinion.readAloud.voices': state }).voices('x/voice');
  expect({ last, favourites }).toEqual({ last: undefined, favourites: [] });
});
