/** @jest-environment jsdom */
import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { CadencePronunciationSheetView } from '@messages';
import { CadencePronunciationSheet } from '@components/metrics/cadence/CadencePronunciationSheet';

const sheet: CadencePronunciationSheetView = { editId: 'one', target: { kind: 'word', sentenceId: 'F1:S1', wordOrdinal: 1 },
  word: 'Quillaby', spelling: 'Quillaby’s', stress: '???', available: true, canRemove: false };
const button = (name: string) => screen.getByRole('button', { name });
function display(overrides: Partial<CadencePronunciationSheetView> = {}, storedCount = 0) {
  const onSave = jest.fn();
  const onCancel = jest.fn();
  render(<CadencePronunciationSheet sheet={{ ...sheet, ...overrides }} storedCount={storedCount} busy={false} onSave={onSave} onCancel={onCancel} />);
  return { onSave, onCancel };
}

it('describes each syllable, cycles its stress, adjusts the count and submits the edited pattern', () => {
  const { onSave } = display();
  expect(document.activeElement).toBe(button('Syllable 1 of 3: stressed. Press to change.'));
  expect(screen.getByText('Press a syllable to change its stress. This also covers Quillaby’s.')).toBeTruthy();
  fireEvent.click(button('Syllable 2 of 3: weak. Press to change.'));
  fireEvent.click(button('Syllable 2 of 3: stressed. Press to change.'));
  fireEvent.click(button('Syllable 2 of 3: lighter stress. Press to change.'));
  fireEvent.click(button('One syllable fewer'));
  fireEvent.click(button('One syllable more'));
  fireEvent.click(button('Syllable 3 of 3: weak. Press to change.'));
  fireEvent.click(button('Save for this project'));
  expect(onSave).toHaveBeenCalledWith('1 0 1');
});

it.each([
  { available: false, total: 0, reason: 'Open a folder to keep a pronunciation list.' },
  { available: true, total: 128, reason: "This project's list is full (128 words). Remove one to add another." }
])('keeps a blocked Save reachable and explains the refusal: $reason', ({ available, total, reason }) => {
  const { onSave, onCancel } = display({ available }, total);
  const save = button('Save for this project');
  expect(save.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(save.getAttribute('aria-describedby')!)?.textContent).toBe(reason);
  save.focus();
  expect(document.activeElement).toBe(save);
  fireEvent.click(save);
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(button('Cancel'));
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it('explains the loss of stored consonant evidence on Save only when the syllable count changes', () => {
  const { onSave } = display({ word: 'Bess', spelling: 'Bess’s', stress: '1', canRemove: true, hasPhonemes: true });
  const save = button('Save for this project');
  fireEvent.click(button('Syllable 1 of 1: stressed. Press to change.'));
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.click(button('One syllable more'));
  const warning = screen.getByRole('status');
  expect(warning.textContent).toContain('replaces the stored sounds with stress alone');
  expect(warning.textContent).toContain('skip consonant pileups');
  expect(save.getAttribute('aria-describedby')).toContain(warning.id);
  fireEvent.click(button('One syllable fewer'));
  expect(screen.queryByRole('status')).toBeNull();
  expect(save.getAttribute('aria-describedby')).toBeNull();
  fireEvent.click(save);
  expect(onSave).toHaveBeenCalledWith('2');
});

it('opens a listed word on its existing pattern and permits editing at capacity', () => {
  const { onSave } = display({ stress: '021', canRemove: true }, 128);
  expect(button('Syllable 1 of 3: weak. Press to change.')).toBeTruthy();
  expect(button('Syllable 2 of 3: lighter stress. Press to change.')).toBeTruthy();
  fireEvent.click(button('Save for this project'));
  expect(onSave).toHaveBeenCalledWith('0 2 1');
});
