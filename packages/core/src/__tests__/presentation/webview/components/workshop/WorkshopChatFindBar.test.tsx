/** @jest-environment jsdom */

import * as React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { WorkshopTurn } from '@messages';
import { WorkshopChatFindBar } from '@components/workshop/WorkshopChatFindBar';
import { WorkshopThread } from '@components/workshop/WorkshopThread';

describe('Find in chat', () => {
  it('names its controls, announces the result count, navigates by keyboard and keeps the field focused', () => {
    const inputRef = React.createRef<HTMLInputElement>();
    const onQueryChange = jest.fn();
    const onNext = jest.fn();
    const onPrevious = jest.fn();
    const onClose = jest.fn();
    render(<WorkshopChatFindBar {...{ inputRef, onQueryChange, onNext, onPrevious, onClose }}
      query="tea" countLabel="2 of 4 results" canNavigate />);
    const field = screen.getByRole('textbox', { name: 'Find in chat' });
    expect(screen.getByRole('status').textContent).toBe('2 of 4 results');
    fireEvent.change(field, { target: { value: 'clock' } });
    expect(onQueryChange).toHaveBeenCalledWith('clock');
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(onNext).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Previous result' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next result' }));
    expect(onNext).toHaveBeenCalledTimes(2);
    expect(onPrevious).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Close find' }), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('paints the selected occurrence across Markdown elements in a split reply, retaining links and actions', () => {
    const first = 'The **Café** [clock](https://example.org/cafe-clock) chimed.';
    const next = 'Another **cafe clock** chimed.';
    const turn = (id: string, role: 'user' | 'assistant', content: string): WorkshopTurn => ({
      id, role, kind: 'message', artifact: 'persona_message', content, timestamp: 1, excerptVersion: 1,
      ...(role === 'assistant' ? { participant: 'guest', personaId: 'jill', personaLabel: 'Jill' } : { participant: 'writer' })
    });
    const reply = { ...turn('a', 'assistant', first + '\n\n' + next), replyPartStarts: [first.length + 2] };
    const turns = [turn('w', 'user', 'Cafe clock, then cafe clock.'), reply];
    const hits = new Map([['w', 2], ['a', 2]]);
    const onCopy = jest.fn();
    const findRootRef = React.createRef<HTMLDivElement>();

    // jsdom supplies real text nodes and Ranges but no browser highlight registry.
    const registry = new Map<string, Set<Range>>();
    const originalCss = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
    const originalHighlight = Object.getOwnPropertyDescriptor(globalThis, 'Highlight');
    class TestHighlight extends Set<Range> {
      constructor(...ranges: Range[]) { super(ranges); }
    }
    Object.defineProperty(globalThis, 'CSS', { value: { highlights: registry }, configurable: true });
    Object.defineProperty(globalThis, 'Highlight', { value: TestHighlight, configurable: true });
    const sheet = (occurrence?: number) => <div ref={findRootRef}>
      <WorkshopThread turns={turns} currentExcerptVersion={1} toolSidecars={[]} onCopy={onCopy}
        onSave={jest.fn()} onQuickAction={jest.fn()} onTalkDirectly={jest.fn()} findRootRef={findRootRef}
        findMatches={occurrence === undefined ? undefined : {
          query: '  CAFE   clock  ', hits, current: { turnId: 'a', occurrence }
        }} />
    </div>;
    try {
      const view = render(sheet(0));
      const ranges = (name: string) => Array.from(registry.get(name) ?? []);
      expect(ranges('workshop-find-match').map(range => range.toString()))
        .toEqual(['Cafe clock', 'cafe clock', 'Café clock', 'cafe clock']);
      const current = ranges('workshop-find-current')[0];
      expect(current.startContainer.parentElement?.tagName).toBe('STRONG');
      expect(current.endContainer.parentElement).toBe(screen.getByRole('link', { name: 'clock' }));
      expect(screen.getByRole('link', { name: 'clock' }).getAttribute('href')).toBe('https://example.org/cafe-clock');
      view.rerender(sheet(1));
      expect(ranges('workshop-find-current')[0].toString()).toBe('cafe clock');
      fireEvent.click(screen.getByRole('button', { name: 'Copy whole reply' }));
      expect(onCopy).toHaveBeenCalledWith(reply.content, reply);
      view.rerender(sheet());
      expect(registry.size).toBe(0);
      view.rerender(sheet(0));
      view.unmount();
      expect(registry.size).toBe(0);
    } finally {
      if (originalCss) { Object.defineProperty(globalThis, 'CSS', originalCss); }
      else { Reflect.deleteProperty(globalThis, 'CSS'); }
      if (originalHighlight) { Object.defineProperty(globalThis, 'Highlight', originalHighlight); }
      else { Reflect.deleteProperty(globalThis, 'Highlight'); }
    }
  });
});
