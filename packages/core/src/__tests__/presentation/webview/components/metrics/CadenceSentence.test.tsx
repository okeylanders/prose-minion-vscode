/** @jest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { CadenceKey, CadenceSentences } from '@components/metrics/cadence/CadenceSentences';
import type { CadenceSentenceView } from '@messages/cadence';
import { scanCadenceSource } from '@/tools/measure/cadence/scanCadenceSource';
import { parseCadenceOverrides } from '@/tools/measure/cadence/cadencePronunciations';
import type { CadenceDictionary } from '@/tools/measure/cadence/CadenceDictionary';

const dictionary: CadenceDictionary = new Map([
  ['next', [{ stress: '1', initial: 1, final: 3 }]], ['stone', [{ stress: '1', initial: 2, final: 1 }]],
  ['coat', [{ stress: '1', initial: 1, final: 1 }]]
]);
const text = '“Next stone.” Next stone. 🫖  ‘𐐀li’  coat stone; <Quillaby>?!';
const projectName = '𐐀li';
const sentences: CadenceSentenceView[] = scanCadenceSource(text, 1, dictionary, parseCadenceOverrides({ [projectName]: '0 0 0 2' }))
  .map(s => ({ ...s, text: text.slice(s.start, s.end), words: s.words.map(w => ({ ...w, spelling: text.slice(w.start, w.end) })) }));
const reveal = jest.fn();
const edit = jest.fn();

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
function Harness() {
  const [overlays, toggle] = React.useState({ sags: true, twins: true, breaths: true, pileups: true });
  return <><CadenceKey overlays={overlays} onToggle={name => toggle(old => ({ ...old, [name]: !old[name] }))} />
    <CadenceSentences sentences={sentences} overlays={overlays} onReveal={reveal} onEditWord={edit} /></>;
}

const row = (n: number) => screen.getByRole('button', { name: 'S' + n }).closest('li')!;
const description = (el: HTMLElement) => document.getElementById(el.getAttribute('aria-describedby')!)!.textContent;
const visibleProse = (el: HTMLElement) => {
  const line = el.querySelector('.pm-cad-line')!.cloneNode(true) as HTMLElement;
  line.querySelectorAll('[aria-hidden]').forEach(decoration => decoration.remove());
  return line.textContent;
};

beforeEach(() => {
  edit.mockClear();
  reveal.mockClear();
  render(<Harness />);
});

it('renders the original UTF-16 prose and one hidden mark per measured beat, preserving punctuation and whitespace', () => {
  expect(sentences).toHaveLength(3);
  const lines = sentences.map((_, i) => row(i + 1));
  expect(lines.map(visibleProse).join('')).toBe(text);
  for (const [i, el] of lines.entries()) {
    expect(el.querySelectorAll('.pm-cad-line .pm-cad-b[aria-hidden="true"] u')).toHaveLength(sentences[i].syllables);
  }
  const last = row(3);
  expect(last.querySelector('.is-project .b2')).not.toBeNull();
  expect(last.querySelector('.is-unknown .bq')).not.toBeNull();
  expect(last.querySelector('quillaby')).toBeNull();
  expect(description(last)).toContain('𐐀li, weak, weak, weak, lighter stress, from your pronunciation list.');
  expect(description(last)).toMatch(/Quillaby, \d syllables, stress not known/);
});

it('ties both members of a twin, marks partial-word sags, counts all pileups and sizes the breaths proportionally', () => {
  expect(row(1).classList.contains('is-twin')).toBe(true);
  expect(row(2).classList.contains('is-twin')).toBe(true);
  expect(within(row(1)).getByText('= twin: S2')).toBeTruthy();
  expect(within(row(2)).getByText('= twin of S1')).toBeTruthy();
  expect(row(1).querySelector('.pm-cad-tie.heavy')?.getAttribute('title')).toBe('5 consonants meet');
  expect(row(3).querySelector('.pm-cad-tie:not(.heavy)')?.getAttribute('title')).toBe('3 consonants meet');
  const word = row(3).querySelector('.is-project')!;
  expect(word.querySelectorAll('u.in-sag')).toHaveLength(3);
  expect(word.querySelectorAll('u')).toHaveLength(4);
  const breaths = row(3).querySelectorAll<HTMLElement>('.pm-cad-breaths span');
  expect([...breaths].map(el => Number(el.style.flexGrow))).toEqual(sentences[2].breaths.map(b => b.syllables));
  expect(row(3).querySelectorAll('.breath-end')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'S3' }));
  expect(within(row(3)).getByText('Sag: 3 weak beats, over “𐐀li”.')).toBeTruthy();
  expect(within(row(3)).getByText('Pileup: coat + stone, 3 consonants.')).toBeTruthy();
  const accessible = description(row(3));
  for (const [name, selector] of [['Sags', '.in-sag'], ['Pileups', '.pm-cad-tie'], ['Breaths', '.pm-cad-breaths'], ['Twins', '.is-twin']]) {
    const list = screen.getByRole('list', { name: 'Measured sentences' });
    expect(list.querySelector(selector)).not.toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name }));
    expect(list.querySelector(selector)).toBeNull();
    expect(description(row(3))).toBe(accessible);
  }
});

it('roves between sentence IDs, exposes each word in details, and passes exact host identities to actions', () => {
  const ids = [1, 2, 3].map(n => screen.getByRole('button', { name: 'S' + n }));
  expect(ids.map(el => el.tabIndex)).toEqual([0, -1, -1]);
  act(() => ids[0].focus());
  for (const [key, index] of [['End', 2], ['ArrowUp', 1], ['Home', 0], ['ArrowDown', 1]] as const) {
    fireEvent.keyDown(document.activeElement!, { key });
    expect(document.activeElement).toBe(ids[index]);
    expect(ids[index].tabIndex).toBe(0);
  }
  fireEvent.click(ids[1]); // Native buttons dispatch click on Enter and Space.
  expect(ids[1].getAttribute('aria-expanded')).toBe('true');
  fireEvent.change(within(row(2)).getByRole('combobox', { name: 'Change how a word is stressed' }), { target: { value: '2' } });
  fireEvent.click(within(row(2)).getByRole('button', { name: 'Edit pronunciation' }));
  expect(edit).toHaveBeenCalledWith('F1:S2', 2);
  fireEvent.click(within(row(2)).getByRole('button', { name: 'Show in editor' }));
  expect(reveal).toHaveBeenCalledWith('F1:S2');
  const unknown = screen.getByRole('button', { name: 'Say how Quillaby is stressed' });
  fireEvent.click(unknown);
  expect(edit).toHaveBeenLastCalledWith('F1:S3', 4);
});

it('marks only the edited occurrence, including a dictionary word repeated in another sentence', () => {
  const props = { sentences, overlays: { twins: true, sags: true, pileups: true, breaths: true }, onEditWord: edit, onReveal: reveal };
  const ui = render(<CadenceSentences {...props} editingWord={{ kind: 'word', sentenceId: 'F1:S2', wordOrdinal: 2 }} />);
  const marked = () => Array.from(ui.container.querySelectorAll('[data-cadence-word][aria-current="true"]'));
  expect(marked().map(node => node.getAttribute('data-cadence-word'))).toEqual(['F1:S2/2']);
  expect(marked()[0].textContent).toBe('stone');
  expect(marked()[0].closest('.is-unknown, .is-project')).toBeNull();
  const repeated = ui.container.querySelector('[data-cadence-word="F1:S1/2"]');
  expect(repeated?.textContent).toBe('stone');
  expect(repeated?.hasAttribute('aria-current')).toBe(false);
  ui.rerender(<CadenceSentences {...props} />);
  expect(marked()).toHaveLength(0);
});
