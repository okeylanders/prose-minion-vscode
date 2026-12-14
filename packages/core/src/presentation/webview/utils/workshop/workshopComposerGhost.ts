/**
 * The composer's ghost: a persona's suggested next message, shown as the
 * empty composer's placeholder (ADR 2026-12-04, addendum 2026-12-09, N7,
 * N8). Pure, and derived, never an event:
 *
 * 1. the room's latest turn (dividers and session lines aside) is a host or
 *    guest reply holding `nextPrompt`;
 * 2. the message would go to that participant: the chat target is the
 *    suggester (the host, or that guest);
 * 3. the composer's text is empty (staged attachments do not count);
 * 4. the writer has not dismissed that reply's suggestion.
 *
 * So it survives a reload, follows Rewind, comes back when the draft is
 * emptied again, and goes once the writer sends anything. The placeholder
 * and hint are worked out here too, so something drawn above the composer
 * (a pill, an image) changes nothing in them.
 *
 * The host sends the text neutralized and only while suggestions are on
 * (N6); this reads it as display text and never sends it.
 */

import type { WorkshopChatTarget, WorkshopSessionScope, WorkshopTurn } from '@messages';

/** A reply's suggestion, as the composer may show it. */
export interface WorkshopComposerGhostSource {
  readonly turnId: string;
  readonly text: string;
  /** The suggester's display name, for the hint. */
  readonly personaLabel: string;
}

/** Conditions 1 and 2: the latest reply's suggestion, when the chat target is its author. */
export function workshopComposerGhostSource(
  turns: readonly WorkshopTurn[],
  chatTarget: WorkshopChatTarget
): WorkshopComposerGhostSource | undefined {
  const latest = [...turns].reverse().find((turn) => turn.kind !== 'divider' && turn.participant !== 'session');
  if (!latest?.nextPrompt || latest.role !== 'assistant') {
    return undefined;
  }
  const suggester = latest.participant === 'host'
    ? chatTarget.kind === 'host'
    : latest.participant === 'guest' && chatTarget.kind === 'personaGuest' && latest.personaId === chatTarget.personaId;
  return suggester && latest.nextPrompt.text
    ? { turnId: latest.id, text: latest.nextPrompt.text, personaLabel: latest.personaLabel ?? 'the persona' }
    : undefined;
}

/** Conditions 3 and 4: the ghost the composer shows now, or none. */
export function workshopComposerGhost(
  source: WorkshopComposerGhostSource | undefined,
  draft: string,
  dismissedTurnId: string | undefined
): WorkshopComposerGhostSource | undefined {
  return source && draft.length === 0 && source.turnId !== dismissedTurnId ? source : undefined;
}

export interface WorkshopComposerPlaceholderInput {
  readonly scope: WorkshopSessionScope;
  readonly hasExcerpt: boolean;
  readonly hasConversation: boolean;
  readonly recipientLabel: string;
}

/** The textarea's placeholder: the ghost's text while one shows, else the scope's usual line (N8). */
export function workshopComposerPlaceholder(input: WorkshopComposerPlaceholderInput, ghost?: WorkshopComposerGhostSource): string {
  if (ghost) {
    return ghost.text;
  }
  if (input.scope === null) {
    return 'Pick a starting path above to begin…';
  }
  if (input.scope === 'open' && !input.hasExcerpt) {
    return `What would you like to brainstorm with ${input.recipientLabel}?`;
  }
  return input.hasConversation
    ? `Continue with ${input.recipientLabel}…`
    : `Message ${input.recipientLabel} about this excerpt…`;
}

/** The slim hint under the composer while a ghost shows (N8). Never the suggestion's text. */
export function workshopComposerGhostHint(ghost: WorkshopComposerGhostSource): string {
  return `Tab to use ${ghost.personaLabel}'s suggestion · Esc to dismiss`;
}

/**
 * What a key does to a showing ghost (N9), after the `@` list has had its
 * turn: plain Tab accepts it, Escape dismisses it, and anything else, or no
 * ghost, does nothing here. The caller has already let an IME composition be.
 */
export function workshopComposerGhostKey(
  event: { readonly key: string; readonly shiftKey: boolean; readonly altKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean },
  ghost: WorkshopComposerGhostSource | undefined
): 'accept' | 'dismiss' | undefined {
  if (!ghost || event.altKey || event.ctrlKey || event.metaKey) {
    return undefined;
  }
  if (event.key === 'Tab' && !event.shiftKey) {
    return 'accept';
  }
  return event.key === 'Escape' ? 'dismiss' : undefined;
}
