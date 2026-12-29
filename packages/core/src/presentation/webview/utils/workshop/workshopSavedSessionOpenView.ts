/**
 * A persona's saved-session link as the reply's chip draws it (ADR
 * 2026-12-04 D13; #70's design). Pure: the chip's words, its accessible
 * name, its state, and the one line under the footer row after a press.
 *
 * - **The title is the saved list's,** as the webview already holds it; a
 *   session the list doesn't hold reads "a saved session". CSS cuts a long
 *   title with an ellipsis; the accessible name keeps it whole.
 * - **"· at this message"** names no message (the design's Q1).
 * - **Nothing is said beforehand about another tab** (Q2), and nothing here
 *   is kept across a reload (Q3).
 * - **No pronoun names anyone:** the persona is named by label.
 * - **The toast after an Open from this tab (#74) shares these words,**
 *   except a refusal's: that path has no reply, so its words name none
 *   (PR #420 P3-1).
 */

import { NEWER_VERSION_CAUSE } from '@shared/constants/newerVersionWords';
import type { WorkshopOpenSavedSessionResultPayload } from '@messages';

/** What the chip shows: ready, opening (dashed, a dot), opened (a check), or gone (focusable, does nothing). */
export type WorkshopSavedSessionChipState = 'ready' | 'opening' | 'opened' | 'gone';

export interface WorkshopSavedSessionChipView {
  readonly state: WorkshopSavedSessionChipState;
  /** The title as the chip writes it, between quotation marks; the fallback is written plain. */
  readonly title: string;
  /** Whether the saved list held a title, so the chip quotes it. */
  readonly titled: boolean;
  readonly atMessage: boolean;
  readonly label: string;
  /** The link shows an unsaved tab open in this window, rather than a saved session. */
  readonly tab: boolean;
  readonly note?: { readonly text: string; readonly warn: boolean };
}

const FALLBACK_TITLE = 'a saved session';

/** The destination tab's toast when the message it was sent to is gone (the design's frame 6). */
export const WORKSHOP_SAVED_SESSION_TURN_GONE_TOAST =
  'The message you were sent to is no longer in this session, so it opened at the end.';

export function workshopSavedSessionChipView(input: {
  readonly title: string | undefined;
  readonly personaLabel: string;
  readonly atMessage: boolean;
  readonly opening: boolean;
  /** The reply's link names an unsaved open tab (ADR 2026-10-05, amendment 2026-12-29 T6). */
  readonly tab?: boolean;
  readonly result?: Pick<WorkshopOpenSavedSessionResultPayload, 'outcome' | 'reason'>;
}): WorkshopSavedSessionChipView {
  if (input.tab) {
    return openTabChipView(input);
  }
  const known = input.title?.trim();
  const title = known || FALLBACK_TITLE;
  const named = known ? `the saved session “${known}”` : FALLBACK_TITLE;
  const note = input.result ? noteFor(input.result, input.title?.trim(), input.atMessage, 'link') : undefined;
  const state: WorkshopSavedSessionChipState = input.opening ? 'opening'
    : input.result?.outcome === 'session-gone' || input.result?.outcome === 'ambiguous-session' ? 'gone'
      : input.result && OPENED.has(input.result.outcome) ? 'opened' : 'ready';
  const label = state === 'opening'
    ? `Opening ${named}`
    : `Open ${named} in a new Workshop tab${input.atMessage ? `, at the message ${input.personaLabel || 'the persona'} pointed to` : ''}`;
  return { state, title, titled: !!known, atMessage: input.atMessage, tab: false, label, ...(note ? { note } : {}) };
}

/**
 * An open tab's chip. It names no title: the tab's name is never saved with
 * the reply, and it can change. A closed tab's chip can be pressed again,
 * since a restored tab loads when the writer clicks it.
 */
function openTabChipView(input: Parameters<typeof workshopSavedSessionChipView>[0]): WorkshopSavedSessionChipView {
  const state: WorkshopSavedSessionChipState = input.opening ? 'opening'
    : input.result && OPENED.has(input.result.outcome) ? 'opened' : 'ready';
  const label = state === 'opening' ? `Showing ${OPEN_TAB_TITLE}`
    : `Show ${OPEN_TAB_TITLE}${input.atMessage ? `, at the message ${input.personaLabel || 'the persona'} pointed to` : ''}`;
  const note = input.result && openTabNote(input.result, input.atMessage);
  return { state, title: OPEN_TAB_TITLE, titled: false, atMessage: input.atMessage, tab: true, label, ...(note ? { note } : {}) };
}

const OPEN_TAB_TITLE = 'the other tab';

function openTabNote(
  result: Pick<WorkshopOpenSavedSessionResultPayload, 'outcome' | 'reason'>, atMessage: boolean
): { text: string; warn: boolean } {
  switch (result.outcome) {
    case 'revealed':
      return { text: atMessage ? 'That tab is showing the message.' : 'That tab is showing.', warn: false };
    case 'turn-gone':
      return { text: 'The message is no longer in that tab, so it’s shown at its end.', warn: true };
    case 'this-room':
      return { text: atMessage ? 'This is the tab you’re in. The message is shown above.' : 'This is the tab you’re in.', warn: false };
    case 'failed':
      return { text: 'That tab couldn’t be shown. Try again.', warn: true };
    default:
      return noteFor(result, undefined, atMessage, 'link');
  }
}

const OPENED: ReadonlySet<string> = new Set(['opened', 'revealed', 'turn-gone', 'this-room']);

/**
 * What an open came to, as the toast says it after a saved-item screen's
 * Open at message or an in-tab Open that used another tab (#74). Every
 * outcome reads as a persona link's line does, except a refusal: neither
 * path has a reply, so its words name none (PR #420 P3-1). `title` is the
 * saved list's.
 */
export function workshopSavedSessionOpenNote(
  result: Pick<WorkshopOpenSavedSessionResultPayload, 'outcome' | 'reason'>,
  title: string | undefined,
  atMessage: boolean
): { text: string; warn: boolean } {
  return noteFor(result, title?.trim() || undefined, atMessage, 'toast');
}

/** Where an open's words are shown: the line under a persona link's row, or the toast after an Open from this tab. */
type WorkshopSavedSessionNoteSurface = 'link' | 'toast';

/** A refusal's words on each surface; only a persona link's line has a reply to name. */
const REFUSAL_WORDS: Readonly<Record<WorkshopSavedSessionNoteSurface, { readonly roomChanged: string; readonly other: string }>> = {
  link: {
    roomChanged: 'That reply belongs to a conversation that is no longer open.',
    other: 'That link couldn’t be opened from this reply.'
  },
  toast: {
    roomChanged: 'This tab’s conversation changed before the session opened. Try again.',
    other: 'That session couldn’t be opened from here.'
  }
};

function noteFor(
  result: Pick<WorkshopOpenSavedSessionResultPayload, 'outcome' | 'reason'>,
  title: string | undefined,
  atMessage: boolean,
  surface: WorkshopSavedSessionNoteSurface
): { text: string; warn: boolean } {
  const named = title ? `“${title}”` : 'The saved session';
  const inNamed = title ? `“${title}”` : 'the saved session';
  switch (result.outcome) {
    case 'opened':
      return { text: atMessage ? 'Opened in a new tab, at the message.' : 'Opened in a new tab.', warn: false };
    case 'revealed':
      return {
        text: `${named} was already open in another tab. ${atMessage ? 'That tab is showing the message.' : 'That tab is showing it.'}`,
        warn: false
      };
    case 'turn-gone':
      return { text: `The message is no longer in ${inNamed}, so the session opened at its end.`, warn: true };
    case 'this-room':
      return { text: atMessage ? 'This is the session you’re in. The message is shown above.' : 'This is the session you’re in.', warn: false };
    case 'session-gone':
      return { text: 'This saved session no longer exists.', warn: true };
    case 'session-busy':
      return { text: `${named} is being saved in another window. Try again in a moment.`, warn: true };
    case 'recovery-required':
      return { text: `${named} was left mid-save and needs recovery before it can open. Recover it from Browse all sessions.`, warn: true };
    case 'newer-version':
      return { text: `${named} ${NEWER_VERSION_CAUSE}`, warn: true };
    case 'ambiguous-session':
      // The Bookmarks screen's own line for a shared session id.
      return {
        text: 'Another saved session file uses this session’s id, so it can’t be opened from here. Keep one of the files in prose-minion/sessions.',
        warn: true
      };
    case 'tab-closed':
      return {
        text: 'That tab isn’t open now. If you still see it in this window, click it once to load it, then try again. '
          + 'A closed tab that was never saved is under Unsaved Sessions.',
        warn: true
      };
    case 'refused': {
      const words = REFUSAL_WORDS[surface];
      return { text: result.reason === 'room-changed' ? words.roomChanged : words.other, warn: true };
    }
    case 'failed':
      return { text: `${named} couldn’t be opened. Try again.`, warn: true };
    default:
      return assertNever(result.outcome);
  }
}

function assertNever(value: never): never {
  throw new Error(`Unhandled saved-session outcome: ${JSON.stringify(value)}`);
}
