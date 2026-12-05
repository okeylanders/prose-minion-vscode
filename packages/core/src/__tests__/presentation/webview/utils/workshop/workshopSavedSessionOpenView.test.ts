/**
 * A persona's saved-session link as the chip draws it (ADR 2026-12-04 D13;
 * #70's design): its state for each press outcome, its words and
 * accessible name, the line under the row, and the fallback when the saved
 * list does not hold the session. *Alice*.
 */

import type { WorkshopSavedSessionOpenOutcome } from '@messages';
import { workshopSavedSessionChipView } from '@utils/workshop/workshopSavedSessionOpenView';

const TITLE = 'The Rabbit’s watch runs backward';
const view = (change: Partial<Parameters<typeof workshopSavedSessionChipView>[0]> = {}) =>
  workshopSavedSessionChipView({ title: TITLE, personaLabel: 'Jill', atMessage: true, opening: false, ...change });
const after = (outcome: WorkshopSavedSessionOpenOutcome, change: Partial<Parameters<typeof workshopSavedSessionChipView>[0]> = {}) =>
  view({ result: { outcome }, ...change });

const LINES: Readonly<Record<WorkshopSavedSessionOpenOutcome, { text: string; warn: boolean }>> = {
  /* eslint-disable @typescript-eslint/naming-convention -- the outcomes' kebab-case words. */
  opened: { text: 'Opened in a new tab, at the message.', warn: false },
  revealed: { text: `“${TITLE}” was already open in another tab. That tab is showing the message.`, warn: false },
  'turn-gone': { text: `The message is no longer in “${TITLE}”, so the session opened at its end.`, warn: true },
  'this-room': { text: 'This is the session you’re in. The message is shown above.', warn: false },
  'session-gone': { text: 'This saved session no longer exists.', warn: true },
  'session-busy': { text: `“${TITLE}” is being saved in another window. Try again in a moment.`, warn: true },
  'recovery-required': { text: `“${TITLE}” was left mid-save and needs recovery before it can open. Recover it from Browse all sessions.`, warn: true },
  'ambiguous-session': {
    text: 'Another saved session file uses this session’s id, so it can’t be opened from here. Keep one of the files in prose-minion/sessions.',
    warn: true
  },
  refused: { text: 'That link couldn’t be opened from this reply.', warn: true },
  failed: { text: `“${TITLE}” couldn’t be opened. Try again.`, warn: true }
  /* eslint-enable @typescript-eslint/naming-convention */
};

describe('workshopSavedSessionChipView', () => {
  it('is ready before any press, with no line', () => {
    const ready = view();
    expect(ready.state).toBe('ready');
    expect(ready.title).toBe(TITLE);
    expect(ready.atMessage).toBe(true);
    expect(ready.note).toBeUndefined();
  });

  it('names the whole title and where focus goes, with the message only when one is named', () => {
    expect(view().label).toBe(`Open the saved session “${TITLE}” in a new Workshop tab, at the message Jill pointed to`);
    const alone = view({ atMessage: false });
    expect(alone.label).toBe(`Open the saved session “${TITLE}” in a new Workshop tab`);
    expect(alone.atMessage).toBe(false);
  });

  it('reads "Opening" while the press waits, whatever came before', () => {
    const opening = view({ opening: true, result: { outcome: 'session-busy' } });
    expect(opening.state).toBe('opening');
    expect(opening.label).toBe(`Opening the saved session “${TITLE}”`);
  });

  it('says what each press came to, in the design\'s words', () => {
    for (const [outcome, line] of Object.entries(LINES) as [WorkshopSavedSessionOpenOutcome, { text: string; warn: boolean }][]) {
      expect(after(outcome).note).toEqual(line);
    }
    expect(view({ result: { outcome: 'refused', reason: 'room-changed' } }).note)
      .toEqual({ text: 'That reply belongs to a conversation that is no longer open.', warn: true });
  });

  it('words a session alone without the message', () => {
    expect(after('opened', { atMessage: false }).note?.text).toBe('Opened in a new tab.');
    expect(after('revealed', { atMessage: false }).note?.text).toBe(`“${TITLE}” was already open in another tab. That tab is showing it.`);
    expect(after('this-room', { atMessage: false }).note?.text).toBe('This is the session you’re in.');
  });

  it('is opened (a check) for every outcome that showed the session, gone for one that cannot open, ready otherwise', () => {
    for (const outcome of ['opened', 'revealed', 'turn-gone', 'this-room'] as const) {
      expect(after(outcome).state).toBe('opened');
    }
    for (const outcome of ['session-gone', 'ambiguous-session'] as const) {
      expect(after(outcome).state).toBe('gone');
    }
    for (const outcome of ['session-busy', 'recovery-required', 'refused', 'failed'] as const) {
      expect(after(outcome).state).toBe('ready');
    }
  });

  it('reads "a saved session" when the saved list does not hold the session, and words its lines without a title', () => {
    const untitled = view({ title: undefined });
    expect(untitled.title).toBe('a saved session');
    expect(untitled.titled).toBe(false);
    expect(untitled.label).toBe('Open a saved session in a new Workshop tab, at the message Jill pointed to');
    expect(view({ title: '   ' }).title).toBe('a saved session');
    expect(after('revealed', { title: undefined }).note?.text).toBe('The saved session was already open in another tab. That tab is showing the message.');
    expect(after('turn-gone', { title: undefined }).note?.text).toBe('The message is no longer in the saved session, so the session opened at its end.');
    expect(after('session-busy', { title: undefined }).note?.text).toBe('The saved session is being saved in another window. Try again in a moment.');
    expect(after('failed', { title: undefined }).note?.text).toBe('The saved session couldn’t be opened. Try again.');
  });

  it('names no one by pronoun, in any line or name', () => {
    const pronoun = /\b(he|she|his|her|him|hers|they|their|them)\b/i;
    for (const atMessage of [true, false]) {
      for (const title of [TITLE, undefined]) {
        for (const outcome of Object.keys(LINES) as WorkshopSavedSessionOpenOutcome[]) {
          const shown = after(outcome, { atMessage, title });
          expect(shown.note?.text ?? '').not.toMatch(pronoun);
          expect(shown.label).not.toMatch(pronoun);
        }
      }
    }
  });
});
