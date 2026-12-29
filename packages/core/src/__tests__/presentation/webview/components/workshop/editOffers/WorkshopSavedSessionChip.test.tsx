/**
 * @jest-environment jsdom
 */

/**
 * A persona's saved-session link in the reply's footer (ADR 2026-12-04
 * D13; #70's design): one chip where Go to message sits, its words and
 * whole accessible name, "· at this message" only with a turn; opening
 * keeps it in place and inert; opened is a check; a gone session stays
 * focusable, described by its line. No chip without the controls or the
 * field. *Alice*.
 */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { WorkshopOpenSavedSessionResultPayload, WorkshopTurn } from '@messages';
import { WorkshopTurnFoot } from '@components/workshop/editOffers/WorkshopTurnFoot';
import type { WorkshopSavedSessionOpenControls } from '@components/workshop/editOffers/WorkshopSavedSessionChip';

const SESSION = '6b0f3c9e-5d2a-4c71-9f3e-2a8d1b7c4e10';
const TITLE = 'The Rabbit’s watch runs backward';

const reply = (change: Partial<WorkshopTurn> = {}): WorkshopTurn => ({
  id: 'turn-2',
  role: 'assistant',
  kind: 'message',
  participant: 'host',
  artifact: 'persona_message',
  personaId: 'jill',
  personaLabel: 'Jill',
  content: 'Wren’s reply on the watch is the one to reread.',
  timestamp: 2,
  excerptVersion: 0,
  goToSavedSession: { sessionId: SESSION, turnId: 'turn-7' },
  ...change
});

const result = (outcome: WorkshopOpenSavedSessionResultPayload['outcome']): WorkshopOpenSavedSessionResultPayload =>
  ({ requestId: 'r-1', roomRevision: 3, turnId: 'turn-2', outcome });

const controls = (change: Partial<WorkshopSavedSessionOpenControls> = {}): WorkshopSavedSessionOpenControls => ({
  titleOf: (sessionId) => (sessionId === SESSION ? TITLE : undefined),
  opening: new Set(),
  results: new Map(),
  open: jest.fn(),
  ...change
});

const chip = () => document.querySelector<HTMLButtonElement>('.pm-ws-open-session');
const note = () => document.querySelector<HTMLElement>('.pm-ws-open-session-note');

describe('the saved-session chip (D13)', () => {
  it('draws one chip in the footer row, with the whole title in its name, and presses by the reply\'s id', () => {
    const open = jest.fn();
    render(<WorkshopTurnFoot turn={reply()} savedSessionOpen={controls({ open })} />);
    const button = screen.getByRole('button', {
      name: `Open the saved session “${TITLE}” in a new Workshop tab, at the message Jill pointed to`
    });
    expect(button).toBe(chip());
    expect(button.closest('.pm-ws-turn-offers')).not.toBeNull();
    expect(button.className).toBe('pm-ws-offer pm-ws-open-session');
    expect(button.textContent).toBe(`Open“${TITLE}”in a new tab· at this message`);
    expect(button.querySelector('.pm-ws-open-session-title')?.textContent).toBe(`“${TITLE}”`);
    expect(button.getAttribute('aria-disabled')).toBeNull();
    expect(note()).toBeNull();
    expect(document.querySelector('.pm-ws-go-to-message')).toBeNull();
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith('turn-2');
  });

  it('says "at this message" only when the link names a message', () => {
    render(<WorkshopTurnFoot turn={reply({ goToSavedSession: { sessionId: SESSION } })} savedSessionOpen={controls()} />);
    expect(chip()?.querySelector('.pm-ws-open-session-at')).toBeNull();
    expect(chip()?.getAttribute('aria-label')).toBe(`Open the saved session “${TITLE}” in a new Workshop tab`);
  });

  it('reads "a saved session" when the saved list does not hold it', () => {
    render(<WorkshopTurnFoot turn={reply()} savedSessionOpen={controls({ titleOf: () => undefined })} />);
    expect(chip()?.querySelector('.pm-ws-open-session-title')?.textContent).toBe('a saved session');
  });

  it('keeps its place while opening: dashed, "Opening", inert to a second press', () => {
    const open = jest.fn();
    render(<WorkshopTurnFoot turn={reply()} savedSessionOpen={controls({ opening: new Set(['turn-2']), open })} />);
    const button = chip()!;
    expect(button.className).toContain('pm-ws-offer-asked');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe(`Opening the saved session “${TITLE}”`);
    expect(button.textContent).toBe(`Opening“${TITLE}”…`);
    expect(button.querySelector('.pm-ws-offer-dot')).not.toBeNull();
    fireEvent.click(button);
    expect(open).not.toHaveBeenCalled();
  });

  it('is a check once opened, with the line under the row, and a press shows that tab again', () => {
    const open = jest.fn();
    render(<WorkshopTurnFoot turn={reply()} savedSessionOpen={controls({ results: new Map([['turn-2', result('opened')]]), open })} />);
    const button = chip()!;
    expect(button.className).toContain('pm-ws-open-session-opened');
    const line = note()!;
    expect(line.getAttribute('role')).toBe('status');
    expect(line.textContent).toBe('Opened in a new tab, at the message.');
    expect(line.className).toBe('pm-ws-open-session-note');
    // The line sits under the footer row, not inside it.
    expect(line.previousElementSibling?.className).toContain('pm-ws-turn-foot');
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith('turn-2');
  });

  it('stays focusable when the session is gone, described by its line, and does nothing', () => {
    const open = jest.fn();
    render(<WorkshopTurnFoot turn={reply()} savedSessionOpen={controls({ results: new Map([['turn-2', result('session-gone')]]), open })} />);
    const button = chip()!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.disabled).toBe(false);
    button.focus();
    expect(document.activeElement).toBe(button);
    const describedBy = button.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const line = document.getElementById(describedBy!)!;
    expect(line).toBe(note());
    expect(line.getAttribute('role')).toBe('status');
    expect(line.textContent).toBe('This saved session no longer exists.');
    expect(line.className).toContain('pm-ws-open-session-note-warn');
    fireEvent.click(button);
    expect(open).not.toHaveBeenCalled();
  });

  it('draws no chip without the controls, or without the link', () => {
    const { unmount } = render(<WorkshopTurnFoot turn={reply()} />);
    expect(chip()).toBeNull();
    unmount();
    render(<WorkshopTurnFoot turn={reply({ goToSavedSession: undefined })} savedSessionOpen={controls()} />);
    expect(chip()).toBeNull();
    expect(document.querySelector('.pm-ws-turn-foot')?.className).toContain('pm-ws-turn-foot-bare');
  });
});

describe('an unsaved open tab’s chip (ADR 2026-10-05, amendment 2026-12-29 T6)', () => {
  const toTab = (turnId?: string) => reply({ goToSavedSession: undefined, goToOpenTab: { sessionId: SESSION, ...(turnId ? { turnId } : {}) } });

  it('says it shows the other tab, by no name, and at the message when one is named', () => {
    const open = jest.fn();
    const { rerender } = render(<WorkshopTurnFoot turn={toTab('turn-7')} savedSessionOpen={controls({ open })} />);
    expect(chip()!.textContent).toBe('Showthe other tab· at this message');
    fireEvent.click(screen.getByRole('button', { name: 'Show the other tab, at the message Jill pointed to' }));
    expect(open).toHaveBeenCalledWith('turn-2');
    rerender(<WorkshopTurnFoot turn={toTab()} savedSessionOpen={controls()} />);
    expect(chip()!.textContent).toBe('Showthe other tab');
  });

  it.each([
    ['revealed', 'That tab is showing the message.', false],
    ['turn-gone', 'The message is no longer in that tab, so it’s shown at its end.', true],
    ['tab-closed', 'That tab couldn’t be found.', true],
    ['this-room', 'This is the tab you’re in.', false]
  ] as const)('after %s, says so and can be pressed again', (outcome, words, warn) => {
    render(<WorkshopTurnFoot turn={toTab('turn-7')} savedSessionOpen={controls({ results: new Map([['turn-2', result(outcome)]]) })} />);
    expect(note()!.textContent).toContain(words);
    expect(note()!.classList.contains('pm-ws-open-session-note-warn')).toBe(warn);
    expect(chip()!.getAttribute('aria-disabled')).toBeNull();
  });
});
