/** @jest-environment jsdom */

/**
 * WorkshopSearchedPanel (ADR 2026-11-03 D11): each search a persona ran, in
 * the host's order, one line each with its kind, counts, time and who. Every
 * row is a button that shows its card. Made-up text: Alice.
 */

import * as React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { WorkshopSearchedPanel } from '@components/workshop/WorkshopSearchedPanel';
import type { WorkshopSearchedRow } from '@messages';
import { formatReadInTime } from '@utils/workshop/contextSources';
import { workshopSearchedFoundLine, workshopSearchedOmittedLine } from '@utils/workshop/searchedWell';

const AT = Date.UTC(2026, 11, 4, 15, 14);
const rows: WorkshopSearchedRow[] = [
  { kind: 'passage-search', instances: 3, files: 1, turnId: 't1', ask: 'Where does Alice cry?', at: AT, personaId: 'jill', byLabel: 'Jill', inWindow: true },
  { kind: 'category-search', words: 5, occurrences: 12, files: 2, turnId: 't2', ask: 'words for falling', at: AT, personaId: 'margot', byLabel: 'Margot', inWindow: false },
  { kind: 'session-search', scope: 'current', hits: 0, sessions: 0, turnId: 't3', ask: '"the pool of tears" in this conversation', at: AT, personaId: 'jill', byLabel: 'Jill', inWindow: true }
];

const region = () => screen.getByRole('region', { name: 'Searched' });

describe('WorkshopSearchedPanel', () => {
  it('shows one muted line when nothing has been searched', () => {
    render(<WorkshopSearchedPanel rows={[]} omitted={0} onOpen={jest.fn()} />);
    expect(within(region()).getByText('When a persona runs a Passage Search, a Category Search or a session search, it shows here.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('draws each row in order, with its ask, kind, counts, time and who ran it', () => {
    render(<WorkshopSearchedPanel rows={rows} omitted={0} onOpen={jest.fn()} />);
    const buttons = within(region()).getAllByRole('button');
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Show the card for Passage Search: Where does Alice cry?',
      'Show the card for Category Search: words for falling',
      'Show the card for Session search: "the pool of tears" in this conversation'
    ]);
    const time = formatReadInTime(AT);
    const parts = (button: HTMLElement) => [...button.querySelectorAll('.pm-ws-searched-part')].map((part) => part.textContent?.replace(/\s+/g, ' ').trim());
    expect(parts(buttons[0])).toEqual(['Passage Search · 3 instances in 1 file', `${time} · by Jill`]);
    expect(parts(buttons[1])).toEqual(['Category Search · 5 words, 12 occurrences in 2 files', `${time} · by Margot`, 'earlier in thread']);
    expect(parts(buttons[2])[0]).toBe('Session search · nothing found');
    // The ask is one line; its full text is the card's, and the row's tooltip.
    expect(within(buttons[0]).getByText('Where does Alice cry?').getAttribute('title')).toBe('Where does Alice cry?');
  });

  it('opens the row pressed', () => {
    const onOpen = jest.fn();
    render(<WorkshopSearchedPanel rows={rows} omitted={0} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show the card for Category Search: words for falling' }));
    expect(onOpen).toHaveBeenCalledWith(rows[1]);
  });

  it('says how many earlier searches it leaves out', () => {
    render(<WorkshopSearchedPanel rows={rows} omitted={12} onOpen={jest.fn()} />);
    expect(within(region()).getByText("12 earlier searches aren't shown.")).toBeTruthy();
    expect(workshopSearchedOmittedLine(1)).toBe("1 earlier search isn't shown.");
  });
});

describe('WorkshopSearchedPanel while a row loads its earlier turns', () => {
  it('marks the row busy, ignores a second press, and stops the load on Escape', () => {
    const onOpen = jest.fn();
    const onCancelLoad = jest.fn();
    render(<WorkshopSearchedPanel rows={rows} omitted={0} onOpen={onOpen} loadingTurnId="t2" onCancelLoad={onCancelLoad} />);
    const row = screen.getByRole('button', { name: 'Show the card for Category Search: words for falling' });
    expect(row.getAttribute('aria-busy')).toBe('true');
    expect(row.textContent).toContain('loading earlier turns…');
    fireEvent.click(row);
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(onCancelLoad).toHaveBeenCalledTimes(1);
    // Another row is unaffected, and Escape on it does nothing.
    const other = screen.getByRole('button', { name: /Passage Search/ });
    expect(other.getAttribute('aria-busy')).toBeNull();
    fireEvent.keyDown(other, { key: 'Escape' });
    expect(onCancelLoad).toHaveBeenCalledTimes(1);
  });
});

describe('workshopSearchedFoundLine', () => {
  it('counts in the singular and plural', () => {
    expect(workshopSearchedFoundLine({ kind: 'passage-search', instances: 1, files: 2 })).toBe('1 instance in 2 files');
    expect(workshopSearchedFoundLine({ kind: 'session-search', scope: 'saved', hits: 1, sessions: 1 })).toBe('1 hit in 1 session');
    expect(workshopSearchedFoundLine({ kind: 'session-search', scope: 'current', hits: 4, sessions: 0 })).toBe('4 hits in this conversation');
    expect(workshopSearchedFoundLine({ kind: 'session-search', scope: 'all', hits: 6, sessions: 2 })).toBe('6 hits in this conversation and 2 saved sessions');
    expect(workshopSearchedFoundLine({ kind: 'category-search', words: 0, occurrences: 0, files: 0 })).toBe('nothing found');
  });
});
