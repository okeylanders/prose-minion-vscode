/** @jest-environment jsdom */

/**
 * The warning under a reply whose trailers were dropped (ADR 2026-12-04 D1,
 * D2; #71's design): the host's words, a status announced once, Dismiss,
 * the Dismiss-only second lines, and focus handed back to the reply as it
 * leaves. *Alice*.
 */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { WorkshopTrailerWarningView, WorkshopTurn } from '@messages';
import { WorkshopTrailerWarning, type WorkshopTrailerWarningControls } from '@components/workshop/trailerWarning/WorkshopTrailerWarning';

const TURN = { id: 'turn-4', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message', personaLabel: 'Jill',
  excerptVersion: 1, content: 'Replied without a message.', timestamp: 4 } as WorkshopTurn;
const VIEW: WorkshopTrailerWarningView = { rows: [{ kind: 'passage-search', kept: 0, reasons: [{ reason: 'unknown-group', count: 1 }] }], retry: 'offered' };
const controls = (over: Partial<WorkshopTrailerWarningControls> = {}): WorkshopTrailerWarningControls =>
  ({ dismiss: jest.fn(), dismissing: new Set(), retry: jest.fn(), retrying: new Set(), feedback: new Map(), ...over });

describe('WorkshopTrailerWarning', () => {
  it('says what didn\'t work in the host\'s words, as a status in a named group', () => {
    render(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={controls()} />);
    expect(screen.getByRole('group', { name: "A request in Jill's reply didn't go through" })).toBeTruthy();
    expect(screen.getByRole('status').textContent)
      .toBe("Jill's passage search couldn't run: it named a group that isn't one of your context groups.");
  });

  it('Dismiss asks once, and waits while the host answers', () => {
    const own = controls();
    const { rerender } = render(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={own} />);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(own.dismiss).toHaveBeenCalledWith('turn-4');
    const waiting = controls({ dismissing: new Set(['turn-4']) });
    rerender(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={waiting} />);
    const button = screen.getByRole('button', { name: 'Dismiss' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(waiting.dismiss).not.toHaveBeenCalled();
  });

  it('draws the Dismiss-only second line, and a refusal\'s words in its place', () => {
    const { rerender } = render(<WorkshopTrailerWarning turn={TURN} view={{ ...VIEW, retry: 'not-latest' }} controls={controls()} />);
    expect(screen.getByText('Jill was told with your next message.')).toBeTruthy();
    rerender(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={controls({ feedback: new Map([['turn-4', 'That warning was already dismissed.']]) })} />);
    expect(screen.getByText('That warning was already dismissed.')).toBeTruthy();
  });

  it('lists a line a kind when several kinds dropped', () => {
    render(<WorkshopTrailerWarning turn={TURN} view={{ retry: 'offered', rows: [
      ...VIEW.rows, { kind: 'go-to', kept: 0, reasons: [{ reason: 'turn-not-found', count: 1 }] }
    ] }} controls={controls()} />);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      "Passage search couldn't run: it named a group that isn't one of your context groups.",
      "Link to a message couldn't be shown: the message is no longer here."
    ]);
  });

  it('Try again asks once, by the warned reply, and names the persona in its accessible name', () => {
    const own = controls();
    render(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={own} />);
    const button = screen.getByRole('button', { name: 'Try again: ask Jill to send it again' });
    expect(button.textContent).toBe('Try again');
    fireEvent.click(button);
    expect(own.retry).toHaveBeenCalledWith('turn-4');
  });

  it('keeps its place and focus while Jill is asked, and Dismiss waits beside it (the design\'s frame 3)', () => {
    const { rerender } = render(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={controls()} />);
    const button = screen.getByRole('button', { name: 'Try again: ask Jill to send it again' });
    button.focus();
    const asking = controls({ retrying: new Set(['turn-4']) });
    rerender(<WorkshopTrailerWarning turn={TURN} view={VIEW} controls={asking} />);
    const pending = screen.getByRole('button', { name: 'Asking Jill again…' });
    expect(pending).toBe(button);
    expect(document.activeElement).toBe(pending);
    expect(pending.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(pending);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(asking.retry).not.toHaveBeenCalled();
    expect(asking.dismiss).not.toHaveBeenCalled();
  });

  it('offers no Try again where the view does not', () => {
    render(<WorkshopTrailerWarning turn={TURN} view={{ ...VIEW, retry: 'author-left' }} controls={controls()} />);
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });

  it('acts for the reply it warns about when drawn under another\'s bubble (a merged retry)', () => {
    const own = controls();
    render(<WorkshopTrailerWarning turn={TURN} view={{ ...VIEW, again: true }} controls={own} warnedTurnId="turn-9" />);
    expect(screen.getByRole('status').textContent).toContain('Jill tried again, and the passage search still couldn\'t run');
    fireEvent.click(screen.getByRole('button', { name: 'Try again: ask Jill to send it again' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(own.retry).toHaveBeenCalledWith('turn-9');
    expect(own.dismiss).toHaveBeenCalledWith('turn-9');
  });

  it('hands focus to its reply when it leaves while holding it (the design\'s frame 8)', () => {
    const Thread: React.FC<{ warned: boolean }> = ({ warned }) => (
      <>
        <div data-turn-id="turn-4" tabIndex={-1}>Replied without a message.</div>
        {warned && <WorkshopTrailerWarning turn={TURN} view={VIEW} controls={controls()} />}
      </>
    );
    const { rerender } = render(<Thread warned />);
    screen.getByRole('button', { name: 'Dismiss' }).focus();
    rerender(<Thread warned={false} />);
    expect(document.activeElement?.getAttribute('data-turn-id')).toBe('turn-4');
  });
});
