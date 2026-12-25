/** @jest-environment jsdom */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  WorkshopSaveSessionManifest,
  WorkshopSaveSessionModal
} from '@components/workshop/WorkshopSaveSessionModal';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, type WorkshopSessionTopics } from '@messages';
import type { WorkshopSessionDraftAnswer } from '@hooks/domain/workshop/useWorkshopSessionDraft';

const activeNamedSession = {
  sessionId: 'saved-room',
  title: 'Pentecost — auditorium beat',
  fileName: '20260723-103000-pentecost-auditorium-beat.json',
  kind: 'named' as const,
  startedAt: 1,
  updatedAt: 2,
  savedAt: 2,
  timezone: 'America/Chicago',
  hostPersonaId: 'jill' as const,
  participantPersonaIds: ['jill' as const],
  turnCount: 4,
  excerptWordCount: 1751
};

const manifest: WorkshopSaveSessionManifest = {
  excerptVersion: 2,
  excerptWordCount: 1751,
  turnCount: 4,
  hostLabel: 'Jill',
  guestCount: 0,
  contextAttachmentCount: 2,
  todoCount: 3,
  behavior: DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
};

const renderModal = (
  overrides: Partial<React.ComponentProps<typeof WorkshopSaveSessionModal>> = {}
) => {
  const props: React.ComponentProps<typeof WorkshopSaveSessionModal> = {
    open: true,
    available: true,
    suggestedTitle: 'Untitled session — Jill — Jul 23',
    manifest,
    saving: false,
    roomTurns: 4,
    askDraftOnOpen: false,
    onAskDraft: jest.fn(() => 'draft-1'),
    onStopDraft: jest.fn(),
    onClose: jest.fn(),
    onSave: jest.fn(),
    ...overrides
  };
  return { props, view: render(<WorkshopSaveSessionModal {...props} />) };
};

describe('WorkshopSaveSessionModal', () => {
  it('shows the complete snapshot manifest and stable timestamped storage identity', () => {
    renderModal();

    expect(screen.getByText(/this tab’s checkpoint. Save to create a named session/)).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Save session' })).not.toBeNull();
    expect(screen.getByText('v2 · 1,751 words')).not.toBeNull();
    expect(screen.getByText('4 turns · complete')).not.toBeNull();
    expect(screen.getByText('Jill (host, solo)')).not.toBeNull();
    expect(screen.getByText('2 attachments')).not.toBeNull();
    expect(screen.getByText('3 items')).not.toBeNull();
    expect(screen.getByText(/YYYYMMDD-HHMMSS-untitled-session-jill-jul-23\.json/))
      .not.toBeNull();
  });

  it('submits the edited title from Enter or the primary action', () => {
    const { props } = renderModal();
    const input = screen.getByRole('textbox', { name: 'Session name' });
    fireEvent.change(input, { target: { value: '  Pentecost — auditorium beat  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(props.onSave).toHaveBeenCalledWith('Pentecost — auditorium beat', undefined, '');
  });

  it('updates the exact active named identity while still offering Save as new', () => {
    const { props } = renderModal({
      activeNamedSession,
      suggestedTitle: activeNamedSession.title
    });

    expect(screen.getByText(/already autosaves after each committed turn/)).not.toBeNull();
    expect(screen.getByText(/20260723-103000-pentecost-auditorium-beat\.json/))
      .not.toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Session name' }), {
      target: { value: 'Pentecost — final pass' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as new' }));

    expect(props.onSave).toHaveBeenNthCalledWith(
      1,
      'Pentecost — final pass',
      'saved-room',
      ''
    );
    expect(props.onSave).toHaveBeenNthCalledWith(2, 'Pentecost — final pass', undefined, '');
  });

  it('explains unavailable persistence and disables the name and save controls', () => {
    renderModal({ available: false, unavailableReason: 'multi-root' });

    expect(screen.getByRole('status').textContent).toContain('single-root workspace');
    expect((screen.getByRole('textbox', { name: 'Session name' }) as HTMLInputElement).disabled)
      .toBe(true);
    expect((screen.getByRole('button', { name: 'Save session' }) as HTMLButtonElement).disabled)
      .toBe(true);
  });

  it('does not close or resubmit while the checkpoint write is pending', () => {
    const { props } = renderModal({ saving: true });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Saving…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close Save session' }));

    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  describe('the helper\'s draft (ADR 2026-12-04 D7; design states 1–8)', () => {
    const DRAFT_NAME = 'alice-ch3.md - The Rabbit’s watch runs backward - Nov 4, 2026';
    const TOPICS: WorkshopSessionTopics = {
      text: 'Whether the White Rabbit’s watch runs backward from the start or only after the fall.',
      by: 'helper',
      turnCount: 4,
      writtenAt: '2026-11-05T08:00:00.000Z'
    };
    const NO_CHANGES = { fileEdits: { count: 0, files: [], moreFiles: 0 }, todos: { added: 0, completed: 0, dismissed: 0 }, memory: { saved: 0, updated: 0 }, searches: { passage: 0, category: 0 } };
    const nameLine = () => document.querySelector('.pm-ws-session-name-draft') as HTMLElement;
    const drafted = (requestId = 'draft-1', overrides: Partial<WorkshopSessionDraftAnswer> = {}): WorkshopSessionDraftAnswer => ({
      owner: 'save', requestId, trigger: 'open', outcome: 'drafted', name: DRAFT_NAME, topics: TOPICS, ...overrides
    });
    const opening = () => {
      const onAskDraft = jest.fn(() => 'draft-1');
      const rendered = renderModal({ suggestedTitle: 'alice-ch3.md - Jill - Nov 4, 2026', askDraftOnOpen: true, onAskDraft, description: { changes: NO_CHANGES } });
      return { ...rendered, onAskDraft };
    };
    const nameField = () => screen.getByRole('textbox', { name: 'Session name' }) as HTMLInputElement;
    const topicsBox = () => screen.getByRole('textbox', { name: 'Topics discussed' }) as HTMLTextAreaElement;

    it('asks once on opening, and says it is suggesting a name while the topics wait', () => {
      const { onAskDraft } = opening();
      expect(onAskDraft).toHaveBeenCalledTimes(1);
      expect(onAskDraft).toHaveBeenCalledWith('open');
      expect(nameLine().getAttribute('role')).toBe('status');
      expect(nameLine().textContent).toContain('Suggesting a name…');
      expect(topicsBox().placeholder).toBe('Drafting topics…');
      expect(screen.getByText('No changes yet. This session hasn’t applied an edit, changed a to-do, saved a note or run a search.')).not.toBeNull();
    });

    it('lands both in untouched fields, with Undo back to the default', () => {
      const { view, props } = opening();
      view.rerender(<WorkshopSaveSessionModal {...props} askDraftOnOpen draftAnswer={drafted()} />);
      expect(nameField().value).toBe(DRAFT_NAME);
      expect(topicsBox().value).toBe(TOPICS.text);
      expect(screen.getByText('Drafted by the helper.')).not.toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Undo the suggested name' }));
      expect(nameField().value).toBe('alice-ch3.md - Jill - Nov 4, 2026');
      fireEvent.click(screen.getByRole('button', { name: 'Use the suggested name' }));
      expect(nameField().value).toBe(DRAFT_NAME);
    });

    it('lands the topics and keeps the default name when the draft came without one', () => {
      const { view, props } = opening();
      view.rerender(<WorkshopSaveSessionModal {...props} askDraftOnOpen draftAnswer={drafted('draft-1', { name: undefined })} />);
      expect(topicsBox().value).toBe(TOPICS.text);
      expect(nameField().value).toBe('alice-ch3.md - Jill - Nov 4, 2026');
      expect(screen.queryByText('Suggesting a name…')).toBeNull();
      expect(screen.queryByText('Couldn’t draft the topics.')).toBeNull();
    });

    it('offers the name beside a field the writer touched, and lands the untouched topics', () => {
      const { view, props } = opening();
      fireEvent.change(nameField(), { target: { value: 'Rabbit watch' } });
      view.rerender(<WorkshopSaveSessionModal {...props} askDraftOnOpen draftAnswer={drafted()} />);
      expect(nameField().value).toBe('Rabbit watch');
      expect(nameLine().textContent).toContain(`Suggested: ${DRAFT_NAME}`);
      expect(topicsBox().value).toBe(TOPICS.text);
    });

    it('never writes over the writer\'s own topics: the draft is offered beside them', () => {
      const { view, props } = opening();
      fireEvent.change(topicsBox(), { target: { value: 'The watch, and the fall.' } });
      view.rerender(<WorkshopSaveSessionModal {...props} askDraftOnOpen draftAnswer={drafted()} />);
      expect(topicsBox().value).toBe('The watch, and the fall.');
      expect(screen.getByRole('group', { name: 'The helper’s draft of the topics' }).textContent).toContain(TOPICS.text);
      fireEvent.click(screen.getByRole('button', { name: 'Use this draft' }));
      expect(topicsBox().value).toBe(TOPICS.text);
    });

    it('takes only its own request\'s answer', () => {
      const { view, props } = opening();
      view.rerender(<WorkshopSaveSessionModal {...props} askDraftOnOpen draftAnswer={drafted('someone-else')} />);
      expect(nameField().value).toBe('alice-ch3.md - Jill - Nov 4, 2026');
      expect(topicsBox().value).toBe('');
    });

    it.each([
      ['private-only', /Only private messages with an instrument/],
      ['runs-only', /No public reply to your Tools run/],
      ['empty', /Send a message to a persona/]
    ] as const)('keeps Suggest after a %s refusal and accepts another press', (reason, words) => {
      const onAskDraft = jest.fn().mockReturnValueOnce('draft-1').mockReturnValueOnce('draft-2');
      const { props, view } = renderModal({ onAskDraft, description: { changes: NO_CHANGES, draftStatus: reason } });
      const suggest = () => screen.getByRole('button', { name: 'Suggest a draft' });
      expect(onAskDraft).not.toHaveBeenCalled();
      if (reason !== 'empty') {
        expect(screen.getByText(words)).not.toBeNull();
      }
      fireEvent.click(suggest());
      const refusal: WorkshopSessionDraftAnswer = {
        owner: 'save', requestId: 'draft-1', trigger: 'press', outcome: 'nothing-to-draft', reason
      };
      view.rerender(<WorkshopSaveSessionModal {...props} draftAnswer={refusal} />);
      expect(screen.getByText(words)).not.toBeNull();
      fireEvent.click(suggest());
      expect(onAskDraft.mock.calls).toEqual([['press'], ['press']]);
      view.rerender(<WorkshopSaveSessionModal {...props} draftAnswer={drafted('draft-2', { trigger: 'press' })} />);
      expect(topicsBox().value).toBe(TOPICS.text);
      expect(nameField().value).toBe(props.suggestedTitle);
    });

    it('fails quietly for the name, and offers Try again for the topics', () => {
      const { view, props, onAskDraft } = opening();
      view.rerender(<WorkshopSaveSessionModal {...props} askDraftOnOpen draftAnswer={drafted('draft-1', { outcome: 'failed', name: undefined, topics: undefined })} />);
      expect(nameLine().hidden).toBe(true);
      expect(screen.getByText('Couldn’t draft the topics.')).not.toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(onAskDraft).toHaveBeenLastCalledWith('press');
    });

    it('saves what is on screen and stops a draft still out (design Q4)', () => {
      const { props } = opening();
      fireEvent.change(topicsBox(), { target: { value: '  The watch.  ' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save session' }));
      expect(props.onStopDraft).toHaveBeenCalled();
      expect(props.onSave).toHaveBeenCalledWith('alice-ch3.md - Jill - Nov 4, 2026', undefined, 'The watch.');
    });

    it('holds Save while the topics are over their limit, focusable and saying why', () => {
      const { props } = renderModal();
      fireEvent.change(topicsBox(), { target: { value: 'x'.repeat(662) } });
      const save = screen.getByRole('button', { name: 'Save session' });
      expect(save.getAttribute('aria-disabled')).toBe('true');
      expect(screen.getByRole('alert').textContent).toBe('Topics discussed holds at most 600 characters. This is 62 over.');
      fireEvent.click(save);
      expect(props.onSave).not.toHaveBeenCalled();
      expect(screen.getByText('Topics discussed is 62 characters over its 600. Shorten it to save.')).not.toBeNull();
    });

    it('asks nothing on opening a named room, and shows the topics it holds with their age', () => {
      const onAskDraft = jest.fn(() => 'draft-1');
      renderModal({
        activeNamedSession,
        suggestedTitle: activeNamedSession.title,
        roomTurns: 13,
        description: { topics: TOPICS, changes: { fileEdits: { count: 2, files: ['alice-ch3.md'], moreFiles: 0 }, todos: { added: 0, completed: 0, dismissed: 0 }, memory: { saved: 0, updated: 0 }, searches: { passage: 0, category: 0 } } },
        onAskDraft
      });
      expect(onAskDraft).not.toHaveBeenCalled();
      expect(topicsBox().value).toBe(TOPICS.text);
      expect(screen.getByText('Drafted by the helper at 4 turns. 9 turns since.')).not.toBeNull();
      expect(screen.getByText('alice-ch3.md')).not.toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Draft again' }));
      expect(onAskDraft).toHaveBeenCalledWith('press');
      expect(topicsBox().placeholder).toBe('Drafting topics…');
    });
  });
});
