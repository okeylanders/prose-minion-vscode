/**
 * @jest-environment jsdom
 */

/**
 * The composer's ghost (ADR 2026-12-04, addendum 2026-12-09, N7–N9), as the
 * writer meets it: the suggestion as the empty composer's placeholder, the
 * hint that describes the textarea, Tab and Escape, and the keys it must
 * leave as they were (the `@` list, Tab with a draft, IME, Enter).
 */

import * as React from 'react';
import { cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { WorkshopComposer } from '@components/workshop/WorkshopComposer';
import {
  ConfiguredResourceEntry,
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  WorkshopMessageAttachmentSnapshot
} from '@messages';

const file = (group: ConfiguredResourceEntry['group'], path: string, sizeBytes = 2048): ConfiguredResourceEntry => ({
  group,
  path,
  label: path.split('/').pop() as string,
  sizeBytes
});

const CATALOG = [
  file('characters', 'characters/alice.md'),
  file('characters', 'characters/notes.md', 512),
  file('locations', 'locations/notes.md'),
  file('chapters', 'drafts/alice-ch3.md')
];

const pill = (id: string, entry: ConfiguredResourceEntry): WorkshopMessageAttachmentSnapshot => ({
  id,
  label: entry.label,
  words: 100,
  relativePath: entry.path,
  configuredResource: { group: entry.group, path: entry.path }
});

type ComposerProps = React.ComponentProps<typeof WorkshopComposer>;

function renderComposer(overrides: Partial<ComposerProps> = {}) {
  const mentions = { catalog: CATALOG as ConfiguredResourceEntry[] | null, onRequestCatalog: jest.fn(), onAttach: jest.fn() };
  const props: ComposerProps = {
    canMessage: true,
    scope: 'excerpt',
    hasExcerpt: true,
    roomHasMemory: false,
    onAddExcerpt: jest.fn(),
    hasConversation: true,
    windowStats: { usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 }, openrouter: null },
    recipientLabel: 'Jill',
    isRunning: false,
    sessionReady: true,
    conversationBehavior: { ...DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR },
    writerProfileShared: false,
    messageAttachments: [],
    mentions,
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
  const view = render(<WorkshopComposer {...props} />);
  const input = screen.getByRole('textbox', { name: 'Message Jill' }) as HTMLTextAreaElement;
  const type = (value: string) => fireEvent.change(input, { target: { value } });
  const options = () => screen.queryAllByRole('option').map((option) => option.textContent);
  return { ...view, props, mentions, input, type, options };
}

afterEach(cleanup);

const SUGGESTION = "Can you show me where the Rabbit's hurry first slows down?";
const GHOST = { turnId: 'turn-4', text: SUGGESTION, personaLabel: 'Jill' };
const hint = () => screen.queryByText("Tab to use Jill's suggestion · Esc to dismiss");
const press = (input: HTMLElement, init: Record<string, unknown>) => {
  const event = createEvent.keyDown(input, init);
  fireEvent(input, event);
  return event;
};

describe('the ghost shows (N7, N8)', () => {
  it('as the placeholder, with a hint that describes the textarea', () => {
    const { input } = renderComposer({ ghostSource: GHOST });
    expect(input.placeholder).toBe(SUGGESTION);
    const described = (input.getAttribute('aria-describedby') ?? '').split(' ');
    expect(described).toContain(hint()!.id);
    expect(hint()!.textContent).not.toContain('Rabbit');
  });

  it('not while the draft holds text, and again once it is emptied', () => {
    const { input, type } = renderComposer({ ghostSource: GHOST });
    type('My own words');
    expect(input.placeholder).not.toBe(SUGGESTION);
    expect(hint()).toBeNull();
    type('');
    expect(input.placeholder).toBe(SUGGESTION);
  });

  it('not without a source (another chat target, or a send since), and not while the composer is locked', () => {
    expect(renderComposer().input.placeholder).toBe('Continue with Jill…');
    cleanup();
    expect(renderComposer({ ghostSource: GHOST, canMessage: false }).input.placeholder).not.toBe(SUGGESTION);
  });

  it('beside staged attachments', () => {
    const entry = CATALOG[0];
    const { input } = renderComposer({ ghostSource: GHOST, messageAttachments: [pill('a-1', entry)] });
    expect(input.placeholder).toBe(SUGGESTION);
  });
});

describe('the keys (N9)', () => {
  it('Tab in an empty composer makes the suggestion the draft, caret at its end', () => {
    const { input } = renderComposer({ ghostSource: GHOST });
    const tab = press(input, { key: 'Tab' });
    expect(tab.defaultPrevented).toBe(true);
    expect(input.value).toBe(SUGGESTION);
    expect(input.selectionStart).toBe(SUGGESTION.length);
    expect(hint()).toBeNull();
  });

  it('Tab with a draft, Shift+Tab, or no ghost moves focus as the browser does', () => {
    const { input, type } = renderComposer({ ghostSource: GHOST });
    expect(press(input, { key: 'Tab', shiftKey: true }).defaultPrevented).toBe(false);
    type('Mine');
    expect(press(input, { key: 'Tab' }).defaultPrevented).toBe(false);
    expect(input.value).toBe('Mine');
    cleanup();
    const plain = renderComposer();
    expect(press(plain.input, { key: 'Tab' }).defaultPrevented).toBe(false);
  });

  it('an active `@` option still takes Tab', () => {
    const { input, type, mentions } = renderComposer({ ghostSource: GHOST });
    type('@alice');
    const tab = press(input, { key: 'Tab' });
    expect(tab.defaultPrevented).toBe(true);
    expect(input.value).toBe('@alice.md ');
    expect(mentions.onAttach).toHaveBeenCalledWith([{ group: 'characters', path: 'characters/alice.md' }]);
  });

  it('Escape dismisses it for that reply, so the next Tab moves focus; a new reply\'s suggestion shows', () => {
    const { input, rerender, props } = renderComposer({ ghostSource: GHOST });
    expect(press(input, { key: 'Escape' }).defaultPrevented).toBe(true);
    expect(input.placeholder).toBe('Continue with Jill…');
    expect(hint()).toBeNull();
    expect(press(input, { key: 'Tab' }).defaultPrevented).toBe(false);
    expect(input.value).toBe('');
    rerender(<WorkshopComposer {...props} ghostSource={{ ...GHOST, turnId: 'turn-6', text: 'And the ending?' }} />);
    expect(input.placeholder).toBe('And the ending?');
  });

  it('nothing acts during IME composition, and Enter in an empty composer sends nothing', () => {
    const { input, props } = renderComposer({ ghostSource: GHOST });
    fireEvent.compositionStart(input);
    expect(press(input, { key: 'Tab', isComposing: true }).defaultPrevented).toBe(false);
    expect(press(input, { key: 'Escape', isComposing: true }).defaultPrevented).toBe(false);
    fireEvent.compositionEnd(input);
    expect(input.value).toBe('');
    expect(input.placeholder).toBe(SUGGESTION);
    press(input, { key: 'Enter' });
    expect(props.onSend).not.toHaveBeenCalled();
  });
});

describe('review fixes (PR #435)', () => {
  it('P2-1: no ghost between Send and the writer\'s turn arriving, so Tab cannot refill the draft', () => {
    const onSend = jest.fn(() => true);
    const { input, type, rerender, props } = renderComposer({ ghostSource: GHOST, onSend });
    type('My own question');
    press(input, { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('My own question');
    // The send is posted and unacknowledged: the latest turn is still the reply.
    rerender(<WorkshopComposer {...props} onSend={onSend} submissionPending />);
    expect(input.value).toBe('');
    expect(input.placeholder).not.toBe(SUGGESTION);
    expect(hint()).toBeNull();
    expect(press(input, { key: 'Tab' }).defaultPrevented).toBe(false);
    expect(input.value).toBe('');
  });

  it('P3-2: the ghost\'s Escape does not reach a document listener such as the find bar', () => {
    const seen = jest.fn();
    document.addEventListener('keydown', seen);
    try {
      const { input } = renderComposer({ ghostSource: GHOST });
      press(input, { key: 'Escape' });
      expect(seen).not.toHaveBeenCalled();
      // With no ghost showing, Escape travels on as before.
      press(input, { key: 'Escape' });
      expect(seen).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', seen);
    }
  });
});

