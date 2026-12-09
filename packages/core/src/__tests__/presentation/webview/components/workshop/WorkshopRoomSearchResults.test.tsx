/** @jest-environment jsdom */

import * as React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { WorkshopTurn } from '@messages';
import { WorkshopThread } from '@components/workshop/WorkshopThread';

const prefix = '## Open room\n\n';
const rawHits = 'first live evidence row\nsecond live evidence row';
const suffix = '\n\n## Saved sessions\n\nThe saved result and its continuation.';
const rows = [
  { ref: 'current@room-a/turn-1', turnId: 'turn-1', speaker: 'Writer', timestamp: 1000, snippet: 'A breath at the door.' },
  { ref: 'current@room-a/turn-2', turnId: 'turn-2', speaker: 'Jill', timestamp: 2000, snippet: 'One breath before the reply.' }
];
const metadata = {
  scope: 'all', liveSearchHits: rows, liveSearchRowsStart: prefix.length, liveSearchRowsEnd: prefix.length + rawHits.length
};
const base: WorkshopTurn = {
  id: 'reply', role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  content: 'This is the passage.', personaId: 'jill', personaLabel: 'Jill', timestamp: 5000, excerptVersion: 1
};
const resultCard = (meta?: Record<string, unknown>): WorkshopTurn => ({
  ...base, id: 'capability', artifact: 'transcript_search', content: prefix + rawHits + suffix,
  capability: { operation: 'transcript.search', status: 'success', requestSummary: 'breath',
    requestedByPersonaId: 'jill', invokedBy: { kind: 'host' }, metadata: meta }
});
const sheet = (turns: WorkshopTurn[], canJump: boolean, jump: (ref: string) => void) =>
  <WorkshopThread {...{ turns, toolSidecars: [], currentExcerptVersion: 1, onQuickAction: jest.fn(),
    onTalkDirectly: jest.fn(), onCopy: jest.fn(), onSave: jest.fn() }}
    roomSearchNavigation={{ canJump: () => canJump, jump }} />;

describe('open-room search navigation', () => {
  it('renders each live hit once as a named, dated action, leaving saved matches and their continuation visible', () => {
    const jump = jest.fn();
    const turns = [resultCard(metadata), { ...base, goToTurn: { ref: rows[1].ref } }];
    const view = render(sheet(turns, true, jump));
    const card = view.container.querySelector('details.pm-ws-capability-artifact')!;
    fireEvent.click(card.querySelector('summary')!);
    const list = screen.getByRole('list', { name: 'Open room search results' });
    const buttons = within(list).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].textContent).toContain(rows[0].speaker);
    expect(buttons[0].querySelector('time')?.dateTime).toBe(new Date(rows[0].timestamp).toISOString());
    expect(buttons[1].textContent).toContain(rows[1].snippet);
    expect(card.textContent).not.toContain('first live evidence row');
    expect(card.textContent).not.toContain('second live evidence row');
    expect(screen.getByRole('heading', { name: 'Open room' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Saved sessions' })).toBeTruthy();
    expect(screen.getByText('The saved result and its continuation.')).toBeTruthy();
    for (const button of buttons) { fireEvent.click(button); }
    fireEvent.click(screen.getByRole('button', { name: 'Go to message' }));
    expect(jump.mock.calls).toEqual([[rows[0].ref], [rows[1].ref], [rows[1].ref]]);

    view.rerender(sheet(turns, false, jump));
    const staleChip = screen.getByRole('button', { name: 'Go to message' }) as HTMLButtonElement;
    expect(staleChip.disabled).toBe(true);
    expect(staleChip.title).toBe('This message belongs to another room.');
    for (const button of [...buttons, staleChip]) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(button);
    }
    expect(jump).toHaveBeenCalledTimes(3);
  });

  it('shows current-only snippets as plain text inside their buttons', () => {
    const snippet = '<a href="https://example.org">quoted markup</a>';
    const card = {
      ...resultCard({ ...metadata, scope: 'current', liveSearchHits: [{ ...rows[0], snippet }] }),
      content: prefix + rawHits
    };
    const view = render(sheet([card], true, jest.fn()));
    fireEvent.click(view.container.querySelector('details summary')!);
    const list = screen.getByRole('list', { name: 'Open room search results' });
    expect(within(list).getAllByRole('button')).toHaveLength(1);
    expect(within(list).getByText(snippet)).toBeTruthy();
    expect(within(list).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Saved sessions' })).toBeNull();
  });

  it.each([
    undefined,
    { ...metadata, scope: 'saved' },
    { ...metadata, liveSearchRowsEnd: 99999 },
    { ...metadata, liveSearchHits: [{ ...rows[0], ref: 'current@room-a/other-turn' }] }
  ])('preserves the original text for a saved-only or unrecognized result', meta => {
    const view = render(sheet([resultCard(meta)], true, jest.fn()));
    fireEvent.click(view.container.querySelector('details summary')!);
    expect(screen.queryByRole('list', { name: 'Open room search results' })).toBeNull();
    expect(view.container.textContent).toContain('first live evidence row');
    expect(view.container.textContent).toContain('second live evidence row');
    expect(screen.getByText('The saved result and its continuation.')).toBeTruthy();
  });
});
