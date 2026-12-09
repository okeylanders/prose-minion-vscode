/** @jest-environment jsdom */

/**
 * A browser row's summary (ADR 2026-12-04 D5; design "The session browser"):
 * the topics, changes and provenance in place of the preview, a row from an
 * older index keeping its preview, the match tag and its marked words, and
 * the row's editor, which never saves on blur and never opens the row.
 */

import * as React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { WorkshopSessionBrowserModal } from '@components/workshop/WorkshopSessionBrowserModal';
import type { WorkshopSessionSummary } from '@messages';

const changes = {
  fileEdits: { count: 2, files: ['chapters/alice-ch3.md'], moreFiles: 0 },
  todos: { added: 2, completed: 1, dismissed: 0 },
  memory: { saved: 1, updated: 1 },
  searches: { passage: 1, category: 0 }
};
const topics = 'Whether the White Rabbit’s watch should run backward from the start of the chapter or only after the fall.';

const row = (overrides: Partial<WorkshopSessionSummary> = {}): WorkshopSessionSummary => ({
  sessionId: 'alice-watch', title: 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026',
  fileName: '20261104-235000-alice.json', kind: 'named', startedAt: 1, updatedAt: Date.now(), savedAt: Date.now(),
  timezone: 'America/Los_Angeles', hostPersonaId: 'jill', participantPersonaIds: ['jill'], turnCount: 23,
  excerptWordCount: 1284, excerptLabel: 'alice-ch3.md', preview: 'Does the fall need the marmalade jar?',
  description: { topics: { text: topics, by: 'helper', turnCount: 23, writtenAt: '2026-11-05T08:00:00.000Z' } },
  changes,
  ...overrides
});

function renderBrowser(sessions: WorkshopSessionSummary[], extra: Partial<React.ComponentProps<typeof WorkshopSessionBrowserModal>> = {}) {
  const props: React.ComponentProps<typeof WorkshopSessionBrowserModal> = {
    open: true, available: true, sessions, truncated: false, searchTruncated: false, pending: false, query: '',
    mutationsDisabled: false, onClose: jest.fn(), onQueryChange: jest.fn(), onRefresh: jest.fn(), onNewSession: jest.fn(),
    onOpen: jest.fn(), onRename: jest.fn(), onDescribe: jest.fn(), onDuplicate: jest.fn(), onReveal: jest.fn(), onDelete: jest.fn(),
    ...extra
  };
  const view = render(<WorkshopSessionBrowserModal {...props} />);
  return { props, view, rerender: (next: Partial<typeof props>) => view.rerender(<WorkshopSessionBrowserModal {...props} {...next} />) };
}

const rowOf = (title: string) => screen.getByText(title).closest('article') as HTMLElement;

describe('a browser row’s summary', () => {
  it('shows topics, counted changes and who wrote them in place of the preview', () => {
    renderBrowser([row()]);
    const article = rowOf(row().title);
    expect(within(article).queryByText('Does the fall need the marmalade jar?')).toBeNull();
    expect(article.querySelector('.pm-topics')?.textContent).toBe(`Topics${topics}`);
    expect(article.querySelector('.pm-changes')?.textContent).toBe('Changes2 file edits applied · 2 to-dos added, 1 completed · 1 note saved, 1 updated · 1 passage search');
    expect(within(article).getByText('Topics drafted by the helper at 23 turns')).not.toBeNull();
  });

  it('says "No topics yet" beside changes, and a row from an older index keeps its preview', () => {
    renderBrowser([
      row({ sessionId: 'croquet', title: 'Croquet - Oct 21, 2026', description: undefined, changes: { ...changes, fileEdits: { count: 0, files: [], moreFiles: 0 }, todos: { added: 0, completed: 0, dismissed: 0 }, memory: { saved: 0, updated: 0 }, searches: { passage: 0, category: 0 } } }),
      row({ sessionId: 'old', title: 'alice-ch1.md — Jill — Sep 30', description: undefined, changes: undefined })
    ]);
    expect(within(rowOf('Croquet - Oct 21, 2026')).getByText('No topics yet')).not.toBeNull();
    expect(rowOf('Croquet - Oct 21, 2026').querySelector('.pm-changes')?.textContent).toBe('ChangesNo changes');
    expect(within(rowOf('alice-ch1.md — Jill — Sep 30')).getByText('Does the fall need the marmalade jar?')).not.toBeNull();
  });

  it('tags a row found by its topics, shows them whole, and marks the matched words', () => {
    renderBrowser([row({ matchedIn: 'summary' })], { query: 'after the fall' });
    const article = rowOf(row().title);
    expect(within(article).getByText('Matched in summary')).not.toBeNull();
    expect(article.querySelector('.pm-topics')?.classList.contains('pm-open')).toBe(true);
    expect([...article.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['after the fall']);
  });

  it('a row found by its title carries no tag and no marks', () => {
    renderBrowser([row()], { query: 'watch' });
    expect(screen.queryByText('Matched in summary')).toBeNull();
    expect(document.querySelectorAll('mark')).toHaveLength(0);
  });
});

describe('editing a summary from its row', () => {
  const open = () => fireEvent.click(screen.getByRole('button', { name: `Edit the summary of ${row().title}` }));

  it('opens the editor with the topics, their provenance and the changes with file names', () => {
    renderBrowser([row()]);
    open();
    const box = screen.getByRole('textbox', { name: 'Topics discussed' }) as HTMLTextAreaElement;
    expect(box.value).toBe(topics);
    expect(screen.getByText('Drafted by the helper.')).not.toBeNull();
    expect(screen.getByText(`${topics.length} / 600`)).not.toBeNull();
    expect(screen.getByText('chapters/alice-ch3.md').tagName).toBe('CODE');
    expect(screen.getByText('To-dos: 2 added, 1 completed')).not.toBeNull();
  });

  it('Save summary sends the text alone; editing makes it the writer’s', () => {
    const { props } = renderBrowser([row()]);
    open();
    const box = screen.getByRole('textbox', { name: 'Topics discussed' });
    fireEvent.change(box, { target: { value: 'Decided: the watch turns at the fall.' } });
    expect(screen.getByText('Written by you.')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save summary' }));
    expect(props.onDescribe).toHaveBeenCalledWith('alice-watch', 'Decided: the watch turns at the fall.');
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it('never saves on blur, and a press inside the editor never opens the row', () => {
    const { props } = renderBrowser([row()]);
    open();
    const box = screen.getByRole('textbox', { name: 'Topics discussed' });
    fireEvent.change(box, { target: { value: 'Something else.' } });
    fireEvent.blur(box);
    fireEvent.click(box);
    expect(props.onDescribe).not.toHaveBeenCalled();
    expect(props.onOpen).not.toHaveBeenCalled();
  });

  it('Escape cancels without closing the browser, and focus returns to the row’s button', () => {
    jest.useFakeTimers();
    const { props } = renderBrowser([row()]);
    open();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Topics discussed' }), { key: 'Escape' });
    act(() => { jest.runAllTimers(); });
    expect(screen.queryByRole('textbox', { name: 'Topics discussed' })).toBeNull();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: `Edit the summary of ${row().title}` }));
    jest.useRealTimers();
  });

  it('over 600 characters: the box is invalid, the error says how far, and Save summary is aria-disabled', () => {
    const { props } = renderBrowser([row()]);
    open();
    fireEvent.change(screen.getByRole('textbox', { name: 'Topics discussed' }), { target: { value: 'a'.repeat(662) } });
    expect(screen.getByRole('alert').textContent).toBe('Topics discussed holds at most 600 characters. This is 62 over.');
    expect(screen.getByRole('textbox', { name: 'Topics discussed' }).getAttribute('aria-invalid')).toBe('true');
    const save = screen.getByRole('button', { name: 'Save summary' });
    expect(save.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(save);
    expect(props.onDescribe).not.toHaveBeenCalled();
  });

  it('closes once its own save lands, and stays open when the save is refused', () => {
    const { rerender } = renderBrowser([row()]);
    open();
    fireEvent.change(screen.getByRole('textbox', { name: 'Topics discussed' }), { target: { value: 'The tea party.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save summary' }));
    rerender({ actionPending: 'describe' });
    rerender({ actionPending: undefined });
    expect(screen.queryByRole('textbox', { name: 'Topics discussed' })).not.toBeNull();
    jest.useFakeTimers();
    rerender({ actionPending: undefined, sessions: [row({ description: { topics: { text: 'The tea party.', by: 'writer', turnCount: 23, writtenAt: '2026-11-06T08:00:00.000Z' } } })] });
    expect(screen.queryByRole('textbox', { name: 'Topics discussed' })).toBeNull();
    // Focus returns to the row's summary button, never to the page (release review P3-9).
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
    expect((document.activeElement as HTMLElement | null)?.getAttribute('aria-label') ?? document.activeElement?.textContent)
      .toMatch(/^Edit the summary of /);
  });
});
