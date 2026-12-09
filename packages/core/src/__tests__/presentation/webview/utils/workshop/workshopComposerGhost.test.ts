/**
 * The ghost's derivation (ADR 2026-12-04, addendum 2026-12-09, N7): the
 * latest reply's suggestion while its author is the chat target, through a
 * reload and a Rewind (both are the turns as they now stand), and gone once
 * the writer sends anything.
 */
import type { WorkshopTurn } from '@messages';
import {
  workshopComposerGhost,
  workshopComposerGhostHint,
  workshopComposerGhostKey,
  workshopComposerGhostSource,
  workshopComposerPlaceholder
} from '@utils/workshop/workshopComposerGhost';

const SUGGESTION = 'Can you read the tea party next?';
const writer = (id: string): WorkshopTurn => ({ id, role: 'user', participant: 'writer', kind: 'message', content: 'Alice asks.', timestamp: 1 } as WorkshopTurn);
const host = (id: string, nextPrompt?: string): WorkshopTurn => ({
  id, role: 'assistant', participant: 'host', kind: 'message', content: 'Jill answers.', timestamp: 2, personaId: 'jill', personaLabel: 'Jill',
  ...(nextPrompt ? { nextPrompt: { text: nextPrompt } } : {})
} as WorkshopTurn);
const guest = (id: string, nextPrompt: string): WorkshopTurn => ({
  ...host(id, nextPrompt), participant: 'guest', personaId: 'cliff', personaLabel: 'Cliff'
} as WorkshopTurn);
const HOST = { kind: 'host' } as const;

describe('workshopComposerGhostSource', () => {
  it('reads the latest reply\'s suggestion when its author is the chat target', () => {
    expect(workshopComposerGhostSource([writer('t1'), host('t2', SUGGESTION)], HOST)).toEqual({ turnId: 't2', text: SUGGESTION, personaLabel: 'Jill' });
    expect(workshopComposerGhostSource([writer('t1'), guest('t2', SUGGESTION)], { kind: 'personaGuest', personaId: 'cliff' })?.personaLabel).toBe('Cliff');
  });

  it('none while another participant is the chat target', () => {
    expect(workshopComposerGhostSource([host('t2', SUGGESTION)], { kind: 'personaGuest', personaId: 'cliff' })).toBeUndefined();
    expect(workshopComposerGhostSource([guest('t2', SUGGESTION)], HOST)).toBeUndefined();
    expect(workshopComposerGhostSource([guest('t2', SUGGESTION)], { kind: 'personaGuest', personaId: 'wren' })).toBeUndefined();
    expect(workshopComposerGhostSource([host('t2', SUGGESTION)], { kind: 'tool', toolId: 'prose' })).toBeUndefined();
  });

  it('none once the writer sends anything, or when the latest reply holds none', () => {
    expect(workshopComposerGhostSource([host('t2', SUGGESTION), writer('t3')], HOST)).toBeUndefined();
    expect(workshopComposerGhostSource([host('t2', SUGGESTION), writer('t3'), host('t4')], HOST)).toBeUndefined();
  });

  it('a Rewind back to the reply brings it back; dividers and session lines do not hide it', () => {
    const turns = [writer('t1'), host('t2', SUGGESTION), writer('t3'), host('t4')];
    expect(workshopComposerGhostSource(turns.slice(0, 2), HOST)?.turnId).toBe('t2');
    const divider = { id: 'd1', role: 'system', participant: 'session', kind: 'divider', content: '', timestamp: 3 } as WorkshopTurn;
    const session = { id: 's1', role: 'system', participant: 'session', kind: 'message', content: 'Session resumed.', timestamp: 4 } as WorkshopTurn;
    expect(workshopComposerGhostSource([...turns.slice(0, 2), divider, session], HOST)?.turnId).toBe('t2');
  });
});

describe('workshopComposerGhost, the placeholder, the hint and the keys', () => {
  const source = { turnId: 't2', text: SUGGESTION, personaLabel: 'Jill' };
  it('shows only with an empty draft and not after a dismissal of that reply', () => {
    expect(workshopComposerGhost(source, '', undefined)).toBe(source);
    expect(workshopComposerGhost(source, ' ', undefined)).toBeUndefined();
    expect(workshopComposerGhost(source, '', 't2')).toBeUndefined();
    expect(workshopComposerGhost(source, '', 't1')).toBe(source);
  });

  it('the placeholder is the ghost\'s text, else the scope\'s usual line', () => {
    const input = { scope: 'excerpt' as const, hasExcerpt: true, hasConversation: true, recipientLabel: 'Jill' };
    expect(workshopComposerPlaceholder(input, source)).toBe(SUGGESTION);
    expect(workshopComposerPlaceholder(input)).toBe('Continue with Jill…');
    expect(workshopComposerPlaceholder({ ...input, hasConversation: false })).toBe('Message Jill about this excerpt…');
    expect(workshopComposerPlaceholder({ ...input, scope: 'open', hasExcerpt: false })).toBe('What would you like to brainstorm with Jill?');
    expect(workshopComposerPlaceholder({ ...input, scope: null })).toBe('Pick a starting path above to begin…');
  });

  it('the hint names the suggester, never the text', () => {
    expect(workshopComposerGhostHint(source)).toBe("Tab to use Jill's suggestion · Esc to dismiss");
  });

  it('plain Tab accepts and Escape dismisses; modifiers and no ghost do nothing', () => {
    const key = (k: string, mods: Partial<Record<'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey', boolean>> = {}) =>
      ({ key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });
    expect(workshopComposerGhostKey(key('Tab'), source)).toBe('accept');
    expect(workshopComposerGhostKey(key('Escape'), source)).toBe('dismiss');
    expect(workshopComposerGhostKey(key('Tab', { shiftKey: true }), source)).toBeUndefined();
    expect(workshopComposerGhostKey(key('Tab', { ctrlKey: true }), source)).toBeUndefined();
    expect(workshopComposerGhostKey(key('Enter'), source)).toBeUndefined();
    expect(workshopComposerGhostKey(key('Tab'), undefined)).toBeUndefined();
  });
});
