/**
 * @jest-environment jsdom
 */

import * as React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WorkshopComposer } from '@components/workshop/WorkshopComposer';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  WorkshopMessageAttachmentSnapshot
} from '@messages';

describe('WorkshopComposer', () => {
  const renderComposer = (
    overrides: Partial<React.ComponentProps<typeof WorkshopComposer>> = {}
  ) => {
    const props = {
      canMessage: true,
      scope: 'excerpt' as const,
      hasExcerpt: true,
      roomHasMemory: false,
      onAddExcerpt: jest.fn(),
      hasConversation: true,
      windowStats: { usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 }, openrouter: null },
      recipientLabel: 'Choreography',
      isRunning: false,
      sessionReady: true,
      conversationBehavior: { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR },
      writerProfileShared: false,
      messageAttachments: [] as WorkshopMessageAttachmentSnapshot[],
      onSend: jest.fn(),
      onCancel: jest.fn(),
      onOpenContext: jest.fn(),
      onAttachToMessage: jest.fn(),
      onRemoveMessageAttachment: jest.fn(),
      onOpenTools: jest.fn(),
      onOpenWidgets: jest.fn(),
      onOpenConversationSettings: jest.fn(),
      ...overrides
    };
    render(<WorkshopComposer {...props} />);
    return props;
  };

  it('acknowledges a Branch after insertion and preserves newer typing through repeated grants', () => {
    const props = renderComposer();
    cleanup();
    const { rerender } = render(<WorkshopComposer {...props} />);
    const input = screen.getByRole('textbox') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Newer typing' } });
    const applied = jest.fn(() => input.value);
    const branch = { editId: 'same-edit', text: 'Original message', applied };
    rerender(<WorkshopComposer {...props} branch={branch} />);
    expect(applied).toHaveReturnedWith('Original message\n\nNewer typing');
    fireEvent.change(input, { target: { value: 'My replacement' } });
    rerender(<WorkshopComposer {...props} />);
    rerender(<WorkshopComposer {...props} branch={{ ...branch }} />);
    expect(input.value).toBe('My replacement');
    expect(applied).toHaveBeenLastCalledWith('same-edit');
  });

  it.each([{}, { ctrlKey: true }, { metaKey: true }])('sends a multiline draft on Enter with %j and clears it', (modifiers) => {
    const { onSend } = renderComposer();
    const composer = screen.getByRole('textbox', { name: 'Message Choreography' });
    fireEvent.change(composer, { target: { value: 'First point\nSecond point' } });
    fireEvent.keyDown(composer, { key: 'Enter', ...modifiers });

    expect(onSend).toHaveBeenCalledWith('First point\nSecond point');
    expect((composer as HTMLTextAreaElement).value).toBe('');
  });

  it('puts the clock, token count and balance after Send, in that order', () => {
    renderComposer({ cacheEstimate: { estimatedCacheExpiresAt: Date.now() + 60_000, cacheRequestModelId: 'openai/gpt-5.6' } });
    const buttons = screen.getAllByRole('button');
    const send = screen.getByRole('button', { name: /Send message to/ });
    expect(buttons.slice(buttons.indexOf(send) + 1)).toEqual([
      screen.getByRole('button', { name: /Est. Cache Time Remaining:/ }),
      screen.getByRole('button', { name: 'Tokens Processed: 5' }),
      screen.getByRole('button', { name: 'OpenRouter balance: unavailable' })
    ]);
  });

  it('reveals the status explanation on focus or hover, pins it on press and dismisses it', () => {
    renderComposer();
    const button = screen.getByRole('button', { name: 'Tokens Processed: 5' });
    const wrapper = button.parentElement!;
    const tip = document.getElementById(button.getAttribute('aria-describedby')!)!;
    expect(tip.hidden).toBe(true);
    fireEvent.mouseEnter(wrapper);
    expect(screen.getByRole('tooltip')).toBe(tip);
    expect(tip.textContent).toContain('across all turns, tabs and tools');
    fireEvent.mouseLeave(wrapper, { relatedTarget: tip });
    expect(tip.hidden).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(tip.hidden).toBe(true);
    fireEvent.focus(button);
    expect(tip.hidden).toBe(false);
    fireEvent.click(button);
    fireEvent.mouseLeave(wrapper);
    expect(tip.hidden).toBe(false);
    fireEvent.click(button);
    expect(tip.hidden).toBe(true);
    fireEvent.click(button);
    fireEvent.blur(button);
    expect(tip.hidden).toBe(true);
  });

  it('describes a cold send with the passive estimate and still sends on Enter', () => {
    const { onSend } = renderComposer({ cacheEstimate: {
      estimatedCacheExpiresAt: Date.now() - 1000, cacheRequestModelId: 'google/gemini-4-neon',
      coldRead: { usd: 0.45, contextTokens: 150000, modelLabel: 'Gemini 4 Neon', serviceTier: 'standard' }
    } });
    const input = screen.getByRole('textbox');
    const descriptions = input.getAttribute('aria-describedby')!.split(' ')
      .map(id => document.getElementById(id)?.textContent);
    expect(descriptions).toEqual([
      'Enter to send · Shift+Enter or Alt+Enter for a new line',
      'The cache has likely expired; this turn reads the room at full price, ≈ $0.45.'
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(input, { target: { value: 'Continue.' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('Continue.');
  });

  it('displays the Meta note with the current request model cache estimate', () => {
    renderComposer({ cacheEstimate: { estimatedCacheExpiresAt: Date.now() + 300_000, cacheRequestModelId: 'meta/muse-wonder' } });
    expect(screen.getByText('Meta does not guarantee the cache window.')).toBeTruthy();
  });

  it('keeps Shift+Enter available for a newline instead of sending', () => {
    const { onSend } = renderComposer();
    const composer = screen.getByRole('textbox', { name: 'Message Choreography' });
    fireEvent.change(composer, { target: { value: 'First point\n' } });
    fireEvent.keyDown(composer, { key: 'Enter', shiftKey: true });

    expect(onSend).not.toHaveBeenCalled();
    expect((composer as HTMLTextAreaElement).value).toBe('First point\n');
  });

  it.each([['MacIntel', '⌥+Enter'], ['Linux x86_64', 'Alt+Enter'], ['Win32', 'Alt+Enter']])(
    'describes the textarea with the %s newline keys above the controls', (platform, alternate) => {
      const platformGetter = jest.spyOn(window.navigator, 'platform', 'get').mockReturnValue(platform);
      try {
        renderComposer();
        const input = screen.getByRole('textbox');
        const hintId = input.getAttribute('aria-describedby')!.split(' ')[0];
        const hint = document.getElementById(hintId)!;
        expect(hint.textContent).toBe(`Enter to send · Shift+Enter or ${alternate} for a new line`);
        expect(Array.from(hint.querySelectorAll('.pm-ws-hint-key'), key => key.textContent))
          .toEqual(['Shift+Enter', alternate]);
        expect(input.nextElementSibling).toBe(hint);
        expect(hint.nextElementSibling?.contains(screen.getByRole('button', { name: /Send message to/ }))).toBe(true);
      } finally {
        platformGetter.mockRestore();
      }
    }
  );

  it('shows the committed room behavior beside Tools and opens its modal', () => {
    const { onOpenConversationSettings } = renderComposer({
      conversationBehavior: {
        interactionMode: 'conversational',
        expressionLevel: 'subtle',
        relationalDepth: 'attuned',
        carryCuesThroughSession: false,
        proactiveAssistance: true
      }
    });

    const behavior = screen.getByRole('button', {
      name: 'Conversation settings: Converse, subtle, Attuned, proactive assistance on, profile not shared'
    });
    expect(behavior.textContent).toContain('Converse');
    expect(behavior.textContent).toContain('SUBTLE');
    expect(behavior.getAttribute('title')).toContain('Attuned');
    fireEvent.click(behavior);
    expect(onOpenConversationSettings).toHaveBeenCalledTimes(1);
  });

  it('announces and marks an active shared profile without exposing its content', () => {
    renderComposer({ writerProfileShared: true });

    const settings = screen.getByRole('button', { name: /profile shared$/ });
    expect(settings.querySelector('.pm-ws-mode-chip-profile-dot')).not.toBeNull();
    expect(settings.textContent).not.toContain('Okey');
  });

  it('offers standing context and message attachment as two explicit menu choices (Phase 6B)', () => {
    const { onOpenContext, onAttachToMessage, onOpenTools } = renderComposer({
      recipientLabel: 'Jill'
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add context' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Add to standing context/ }));
    expect(onOpenContext).toHaveBeenCalledTimes(1);
    expect(onAttachToMessage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Add context' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Attach to this message/ }));
    expect(onAttachToMessage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(onOpenTools).toHaveBeenCalledTimes(1);
  });

  it('renders staged message attachments as removable pills with one-shot copy (Phase 6B)', () => {
    const { onRemoveMessageAttachment } = renderComposer({
      messageAttachments: [
        {
          id: 'ta-1',
          label: 'ch-04.md',
          words: 2140,
          relativePath: 'chapters/ch-04.md',
          configuredResource: { group: 'chapters', path: 'chapters/ch-04.md' }
        },
        {
          id: 'ta-2',
          label: 'notes.md',
          words: 10000,
          truncation: { keptWords: 10000, totalWords: 18240 }
        }
      ]
    });

    const pills = document.querySelectorAll('.pm-ws-comp-attachment');
    expect(pills).toHaveLength(2);
    expect(pills[0].textContent).toContain('ch-04.md');
    expect(pills[0].textContent).toContain('2,140 words');
    expect(pills[1].textContent).toContain('head slice');
    // One-shot: said in each pill's tooltip and its control's description, not as a loose line.
    expect(document.querySelector('.pm-ws-comp-attachment-hint')).toBeNull();
    expect(pills[0].getAttribute('title')).toBe('chapters/ch-04.md\nRides the next message only.');
    const removeFirst = screen.getByRole('button', { name: 'Remove ch-04.md from this message' });
    expect(document.getElementById(removeFirst.getAttribute('aria-describedby')!)?.textContent).toBe('Rides the next message only.');

    fireEvent.click(screen.getByRole('button', { name: 'Remove ch-04.md from this message' }));
    expect(onRemoveMessageAttachment).toHaveBeenCalledWith('ta-1');
  });
  /**
   * Sprint 13A §9/§10 — the composer is scope-aware. Gating must be VISIBLE and
   * announced: an affordance that silently does nothing teaches the writer that
   * the product is broken rather than that an excerpt is missing.
   */
  describe('session scope (Sprint 13A)', () => {
    it('asks what the writer wants to brainstorm in an excerpt-free room', () => {
      renderComposer({ scope: 'open', hasExcerpt: false, hasConversation: false });
      expect(screen.getByPlaceholderText('What would you like to brainstorm with Choreography?'))
        .toBeTruthy();
    });

    it('tells the writer to pick a path before a scope exists', () => {
      renderComposer({ scope: null, hasExcerpt: false, canMessage: false });
      expect(screen.getByPlaceholderText('Pick a starting path above to begin…')).toBeTruthy();
    });

    /**
     * ADR 2026-07-25 retired the open-with-excerpt hybrid: pinning a passage
     * makes the room a passage session, so there is no "open conversation that
     * now has an excerpt" state left to caption.
     */
    it('closes the passage door once the open conversation has started', () => {
      renderComposer({ scope: 'open', hasExcerpt: false, roomHasMemory: true });
      expect(screen.queryByRole('button', { name: /add excerpt/i })).toBeNull();
    });

    it('offers Add excerpt only while the open room has none', () => {
      const { onAddExcerpt } = renderComposer({ scope: 'open', hasExcerpt: false });
      fireEvent.click(screen.getByRole('button', { name: /add excerpt/i }));
      expect(onAddExcerpt).toHaveBeenCalled();

      cleanup();
      renderComposer({ scope: 'open', hasExcerpt: true });
      expect(screen.queryByRole('button', { name: /add excerpt/i })).toBeNull();
    });

    it('opens the persona-ask tool door in an excerpt-free room', () => {
      const { onOpenTools } = renderComposer({ scope: 'open', hasExcerpt: false });
      const tools = screen.getByRole('button', { name: /tools/i });

      expect(tools.getAttribute('aria-disabled')).toBeNull();
      expect((tools as HTMLButtonElement).disabled).toBe(false);
      expect(tools.getAttribute('title')).toBe('Ask your host to run a tool');

      fireEvent.click(tools);
      expect(onOpenTools).toHaveBeenCalled();
    });

    it('opens Tools normally once a passage is pinned', () => {
      const { onOpenTools } = renderComposer({ scope: 'excerpt', hasExcerpt: true });
      fireEvent.click(screen.getByRole('button', { name: /tools/i }));
      expect(onOpenTools).toHaveBeenCalled();
    });

    it('seeds the draft from a starter without sending it', () => {
      const { onSend } = renderComposer({
        scope: 'open',
        hasExcerpt: false,
        draftSeed: { text: 'Help me plan the next scene', token: 1 }
      });

      expect((screen.getByRole('textbox', { name: 'Message Choreography' }) as HTMLTextAreaElement).value)
        .toBe('Help me plan the next scene');
      expect(onSend).not.toHaveBeenCalled();
    });
  });
});
