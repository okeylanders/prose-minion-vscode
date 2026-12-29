/**
 * The writer's words for a dropped trailer's warning (ADR 2026-12-04 D1;
 * #71's design, "What it says"). Pure; the host and the webview both read
 * it.
 *
 * - **The writer's table, beside the persona's.** The recorded reasons'
 *   phrases in `workshopTrailerOutcomeWords` speak *to* the persona ("you
 *   did not receive that link…"); these speak to the writer *about* the
 *   request. Each is a `Record` over the same closed reasons, so a reason
 *   with no phrase does not compile.
 * - **"It" is always the request,** never the persona: no phrase names
 *   anyone by pronoun.
 * - **Fixed words only.** No title, quote, path, group, file or anything a
 *   model wrote ever reaches a line (the design's Q1; ADR 2026-11-17 D14).
 */

import type { WorkshopHighlightFrameReason, WorkshopTrailerDropReason } from '@shared/types/workshopTrailerOutcomes';
import type {
  WorkshopTrailerRetryRefusal,
  WorkshopTrailerWarningKind,
  WorkshopTrailerWarningRefusal,
  WorkshopTrailerWarningRetry,
  WorkshopTrailerWarningRow,
  WorkshopTrailerWarningView
} from '@shared/types/messages/workshop/trailerWarning';
import { WORKSHOP_MEMORY_EDIT_TRAILER_DROP_REASONS } from '@shared/types/workshopTrailerOutcomes';
import { PROMPT_BUDGETS } from './promptBudgets';

const EDIT = PROMPT_BUDGETS.workshopFileEdits;

const MALFORMED = "the request wasn't written in a form Prose Minion can read";
const MISPLACED = "it wasn't at the end of the reply";
/** The one honest notice for a frame the response limit cut (amendment 2026-12-17b): the setting first, then Try again. */
const CUT_OFF = 'it was cut off at the response limit before it finished. Raise proseMinion.maxTokens first, so a reply that long can finish';

/* eslint-disable @typescript-eslint/naming-convention -- keyed by the recorded reasons' kebab-case words. */
export const WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS: Readonly<Record<WorkshopTrailerDropReason, string>> = Object.freeze({
  'room-changed': 'it pointed into a different conversation',
  'turn-not-found': 'the message is no longer here',
  'not-visible': "it pointed to a message that persona can't see",
  'not-delivered': "it used a link that didn't come from a search or recall result",
  'tab-not-open': 'that tab was closed, or another conversation was opened in it',
  malformed: MALFORMED,
  'cut-off': CUT_OFF,
  misplaced: MISPLACED,
  duplicate: 'it repeated another in the same reply',
  'over-cap': 'it was past the number one reply can carry',
  off: 'that kind of suggestion is turned off',
  oversized: 'it was too long',
  'provider-limit': 'creating files requires a supported local drive on macOS or Linux. Create is unavailable on Windows',
  'one-folder': 'creating a file requires exactly one trusted local folder open in VS Code desktop',
  exists: 'the file already exists. Suggest an edit instead',
  'not-in-group': 'the path is outside the configured group. Suggest a project location first',
  'unsafe-path': 'a new file needs a safe path relative to one project folder',
  'wrong-type': 'use a Markdown or plain-text file ending in .md or .txt',
  'too-long': `the new file exceeded the ${EDIT.createCharacters.toLocaleString('en-US')}-character limit or its path exceeded the ${PROMPT_BUDGETS.workshopResource.pathCharacters}-character limit`,
  'folder-is-file': 'a file occupies a required folder name',
  link: 'the proposed path crosses a link',
  'rewrite-too-long': `the whole-note rewrite exceeded the ${EDIT.rewriteCharacters.toLocaleString('en-US')}-character limit`,
  'find-too-long': `the quoted passage exceeded the ${EDIT.findCharacters.toLocaleString('en-US')}-character limit`,
  'replace-with-too-long': `the replacement exceeded the ${EDIT.replaceWithCharacters.toLocaleString('en-US')}-character limit`,
  'insert-too-long': `the added passage exceeded the ${EDIT.insertCharacters.toLocaleString('en-US')}-character limit`,
  'not-staged': "Prose Minion couldn't prepare it",
  'notes-unreadable': "the project's notes couldn't be read just then",
  'target-not-found': "it named a note that isn't there",
  'target-not-in-effect': 'the note it named is archived or replaced',
  'target-busy': 'the note it named was being saved',
  'find-not-found': "the text it meant to change isn't in the note",
  'find-ambiguous': 'the text it meant to change is in the note more than once',
  'edits-conflict': 'its changes overlap or contradict each other',
  'result-invalid': 'the note it would leave breaks the note format',
  'no-change': 'it would change nothing',
  'pinned-budget': 'the note is loaded in full, and the change would pass that budget',
  'session-not-found': "it named a saved session that isn't there",
  'session-unreadable': "the session it named couldn't be read, or must be opened first",
  'sessions-unavailable': "saved sessions couldn't be reached just then",
  'ambiguous-session': 'more than one saved session file has the id it named',
  'todo-not-found': "it named a to-do that isn't in that session",
  'todo-not-open': "the to-do it named isn't open",
  'nothing-kept': 'none of its patterns was safe and found a file',
  'workspace-unavailable': "the project's folders couldn't be checked just then",
  'too-large': "a group's current context paths are too long to show on a card",
  'extra-batch': 'one reply may ask for one report batch',
  'unknown-tool': 'the batch named an unknown Assistant tool',
  'repeated-tool': 'the batch repeated an Assistant tool',
  'whole-file-required': 'a batch needs a complete pinned file or configured files',
  'extra-reading': 'one reply can ask for only one passage to be read aloud',
  'quote-not-found': "the passage it quoted isn't in the excerpt word for word",
  'quote-ambiguous': 'the passage it quoted is in the excerpt more than once',
  'lines-not-found': "the file doesn't have the lines it named",
  'nothing-to-read': 'there are no words to read aloud there',
  'file-unreadable': "the file it named couldn't be read just then",
  'extra-run': 'one reply can ask for only one Draft Edit run',
  'pasted-excerpt': 'the excerpt was pasted and has no file',
  'excerpt-unreadable': 'the file behind this excerpt could no longer be verified',
  extra: 'one reply can ask for only one search',
  'unknown-group': "it named a group that isn't one of your context groups",
  'unknown-file': "it named a file that isn't in the group it named",
  'ambiguous-file': 'it named a file that more than one workspace folder holds',
  'no-excerpt': 'it named the excerpt, and this conversation has none',
  'unsafe-match': "a pattern narrowing a group isn't a safe context path",
  'match-found-nothing': 'a pattern narrowing a group finds no file in that group',
  'catalog-unreadable': "the project's files couldn't be listed just then",
  empty: 'it was empty',
  'wrong-run': "that kind of reply can't carry one"
});

/** A highlight set's reasons. `skipped` is the writer's own choice and never warns; it still has words. */
export const WORKSHOP_HIGHLIGHT_FRAME_REASON_WRITER_WORDS: Readonly<Record<WorkshopHighlightFrameReason, string>> = Object.freeze({
  malformed: MALFORMED,
  'cut-off': CUT_OFF,
  misplaced: MISPLACED,
  extra: 'one reply can propose only one set',
  unavailable: "the file wasn't open to highlight just then",
  skipped: 'you chose not to place the set',
  'no-target': 'no file was named, and the excerpt has no source file',
  'file-not-found': "the file it named isn't in the configured group, or couldn't be found",
  'file-ambiguous': 'the file it named matches more than one configured file',
  'file-unverified': "the configured file couldn't be checked"
});
/* eslint-enable @typescript-eslint/naming-convention */

/** `off`, said for the kind whose setting was off (the design: "suggested file edits are turned off"). */
const OFF_WORDS: Readonly<Partial<Record<WorkshopTrailerWarningKind, string>>> = Object.freeze({
  'file-edit': 'suggested file edits are turned off',
  memory: 'memory suggestions are turned off',
  'next-prompt': 'suggested next messages are turned off'
});

interface KindWords {
  readonly one: string;
  readonly many: string;
  /** The verb after the kind: "couldn't run". */
  readonly failed: string;
  readonly failedMany?: string;
}

const KIND_WORDS: Readonly<Record<WorkshopTrailerWarningKind, KindWords>> = Object.freeze({
  'passage-search': { one: 'passage search', many: 'passage searches', failed: "couldn't run" },
  'category-search': { one: 'category search', many: 'category searches', failed: "couldn't run" },
  'draft-edit-run': { one: 'Draft Edit request', many: 'Draft Edit requests', failed: "couldn't be shown" },
  'report-batch': { one: 'report batch request', many: 'report batch requests', failed: "couldn't be shown" },
  'read-aloud': { one: 'read aloud request', many: 'read aloud requests', failed: "couldn't be shown" },
  'file-edit': { one: 'suggested edit', many: 'suggested edits', failed: "couldn't be shown" },
  memory: { one: 'memory note', many: 'memory notes', failed: "couldn't be shown" },
  locations: { one: 'context-path suggestion', many: 'context-path suggestions', failed: "couldn't be shown" },
  todos: { one: 'to-do change', many: 'to-do changes', failed: "wasn't made", failedMany: "weren't made" },
  'go-to': { one: 'link to a message', many: 'links to messages', failed: "couldn't be shown" },
  'next-prompt': { one: 'suggested next message', many: 'suggested next messages', failed: "couldn't be shown" },
  highlights: { one: 'highlights', many: 'highlights', failed: "couldn't be placed" }
});

/** A go-to link that named a saved session (ADR 2026-12-04 D12; #70's design). */
const SAVED_SESSION_LINK_WORDS: KindWords = { one: 'link to a saved session', many: 'links to saved sessions', failed: "couldn't be shown" };

/** A go-to link that named another open tab (ADR 2026-10-05, amendment 2026-12-29 T6). */
const OPEN_TAB_LINK_WORDS: KindWords = { one: 'link to another tab', many: 'links to other tabs', failed: "couldn't be shown" };

/** A memory side whose every drop is a change's reason reads as a change to a note (the design). */
const MEMORY_CHANGE_WORDS: KindWords = { one: 'change to a memory note', many: 'changes to memory notes', failed: "couldn't be shown" };
const MEMORY_CHANGE_REASONS: ReadonlySet<string> = new Set(WORKSHOP_MEMORY_EDIT_TRAILER_DROP_REASONS);

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** The second line of a warning that offers Dismiss alone (the design's "Dismiss only"). */
const RETRY_NOTES: Readonly<Record<Exclude<WorkshopTrailerWarningRetry, 'offered'>, (persona: string) => string>> = Object.freeze({
  'not-latest': (persona: string) => `${persona} was told with your next message.`,
  'turned-off': (persona: string) => `Turn them on under Conversation behavior, then ask ${persona} again.`,
  'author-left': (persona: string) => `${persona} isn't in this conversation now.`,
  // Highlights alone: a set is placed against the writer's own message, so a retry cannot place it. No second line.
  'not-retryable': () => ''
});

/** A warning in words: the bold lead, the why (one kind) or a line a kind (several), and the second line. */
export interface WorkshopTrailerWarningText {
  /** Who and what, drawn bold: "Jill's passage search couldn't run:". */
  readonly lead: string;
  /** For a warning of one kind: the why, after the lead. */
  readonly why?: string;
  /** For a warning of several kinds: one line a kind. */
  readonly lines: readonly string[];
  /** The second line, when Try again is not offered. */
  readonly note?: string;
  /** The group's accessible name. */
  readonly label: string;
}

export function workshopTrailerWarningText(view: WorkshopTrailerWarningView, persona: string): WorkshopTrailerWarningText {
  const dropped = view.rows.reduce((sum, row) => sum + droppedOf(row), 0);
  // Suggested next messages are switched in Settings, not on the Conversation behavior tab (addendum 2026-12-09, N3).
  const note = view.retry === 'offered' ? undefined : turnedOffNote(view, persona) ?? (RETRY_NOTES[view.retry](persona) || undefined);
  const label = `${dropped === 1 ? 'A request' : 'Requests'} in ${persona}'s reply didn't go through`;
  if (view.rows.length === 1) {
    const [row] = view.rows;
    // A trailer-only retry dropped again (the design's frame 6): "Jill tried again, and the passage search still couldn't run:".
    const lead = view.again ? `${persona} tried again, and the ${againLead(row)}` : rowLead(row, `${persona}'s`);
    return { lead: `${lead}:`, why: `${reasonsOf(row)}.`, lines: [], ...(note ? { note } : {}), label };
  }
  return {
    lead: view.again
      ? `${persona} tried again, and ${countWord(dropped).toLowerCase()} requests still didn't go through:`
      : `${countWord(dropped)} requests in ${persona}'s reply didn't go through:`,
    lines: view.rows.map((row) => `${capitalize(rowLead(row, ''))}: ${reasonsOf(row)}.`),
    ...(note ? { note } : {}),
    label
  };
}

/** Where a turned-off kind is turned back on: Settings for suggestions, Conversation behavior for the rest, or both (PR #435 P3-3). */
function turnedOffNote(view: WorkshopTrailerWarningView, persona: string): string | undefined {
  if (view.retry !== 'turned-off' || !view.rows.some((row) => row.kind === 'next-prompt')) {
    return undefined;
  }
  const settings = 'in Settings (Workshop › Next Prompt: Suggestions)';
  return view.rows.every((row) => row.kind === 'next-prompt')
    ? `Turn them on ${settings}, then ask ${persona} again.`
    : `Turn them on under Conversation behavior and ${settings}, then ask ${persona} again.`;
}

/** "Jill's passage search couldn't run", "2 of Jill's 3 suggested edits couldn't be shown"; with no owner, "passage search couldn't run". */
function rowLead(row: WorkshopTrailerWarningRow, owner: string): string {
  const words = kindWords(row);
  const dropped = droppedOf(row);
  const total = row.kept + dropped;
  const of = owner ? `${owner} ` : '';
  if (row.kept > 0 && row.kind !== 'highlights') {
    return `${dropped} of ${of}${total} ${words.many} ${words.failedMany ?? words.failed}`;
  }
  return dropped === 1 || row.kind === 'highlights'
    ? `${of}${words.one} ${words.failed}`
    : `${of}${dropped} ${words.many} ${words.failedMany ?? words.failed}`;
}

/** A second try's lead for one kind: "passage search still couldn't run". */
function againLead(row: WorkshopTrailerWarningRow): string {
  const words = kindWords(row);
  const dropped = droppedOf(row);
  return dropped === 1 || row.kind === 'highlights'
    ? `${words.one} still ${words.failed}`
    : `${dropped} ${words.many} still ${words.failedMany ?? words.failed}`;
}

/** One reason's words, or each with its count when there are several. */
function reasonsOf(row: WorkshopTrailerWarningRow): string {
  const said = row.kind === 'highlights'
    ? row.reasons.map(({ reason, count }) => ({ words: WORKSHOP_HIGHLIGHT_FRAME_REASON_WRITER_WORDS[reason], count }))
    : row.reasons.map(({ reason, count }) => ({
      words: reason === 'off' ? OFF_WORDS[row.kind] ?? WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS.off : WORKSHOP_TRAILER_DROP_REASON_WRITER_WORDS[reason],
      count
    }));
  return said.length === 1 ? said[0].words : said.map(({ words, count }) => `${words} (${count})`).join('; ');
}

function kindWords(row: WorkshopTrailerWarningRow): KindWords {
  if (row.kind === 'memory' && row.reasons.every(({ reason }) => MEMORY_CHANGE_REASONS.has(reason))) {
    return MEMORY_CHANGE_WORDS;
  }
  if (row.kind === 'go-to' && row.saved) {
    return SAVED_SESSION_LINK_WORDS;
  }
  if (row.kind === 'go-to' && row.tab) {
    return OPEN_TAB_LINK_WORDS;
  }
  return KIND_WORDS[row.kind];
}

function droppedOf(row: WorkshopTrailerWarningRow): number {
  return row.reasons.reduce((sum, { count }) => sum + count, 0);
}

function countWord(count: number): string {
  return NUMBER_WORDS[count] ?? String(count);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The writer's words for a refused Dismiss (D2): one for each closed reason. */
/* eslint-disable @typescript-eslint/naming-convention -- keyed by the refusals' kebab-case words. */
export const WORKSHOP_TRAILER_WARNING_REFUSAL_WORDS: Readonly<Record<WorkshopTrailerWarningRefusal, string>> = Object.freeze({
  'invalid-request': "That warning couldn't be dismissed.",
  'room-changed': 'That warning belongs to a conversation that is no longer open.',
  'session-operation': 'Wait for the session to finish saving, then dismiss it.',
  'no-turn': 'That reply is no longer in this conversation.',
  'no-warning': 'That warning was already dismissed.'
});
/* eslint-enable @typescript-eslint/naming-convention */

/** The writer's words for a Try again that was refused or left no answer (D5). */
/* eslint-disable @typescript-eslint/naming-convention -- keyed by the refusals' kebab-case words. */
export const WORKSHOP_TRAILER_RETRY_REFUSAL_WORDS: Readonly<Record<WorkshopTrailerRetryRefusal, string>> = Object.freeze({
  'invalid-request': "That couldn't be asked again.",
  'room-changed': 'That reply belongs to a conversation that is no longer open.',
  'session-operation': 'Wait for the session to finish saving, then try again.',
  'run-active': 'Wait for the reply in progress to finish, then try again.',
  'no-turn': 'That reply is no longer in this conversation.',
  'not-offered': "That reply's requests can't be asked for again now.",
  'already-asked': 'That reply is already being asked again.',
  'not-sent': "The conversation couldn't take the request just then. Try again in a moment.",
  stopped: 'Stopped. The warning is as it was.',
  failed: "Asking again didn't work. The warning is as it was."
});
/* eslint-enable @typescript-eslint/naming-convention */

/** The host's sentence on a Try again's writer-role turn (the design's request line): "Asked Jill to send the passage search again." */
export function workshopTrailerRetryRequestLine(persona: string, kinds: readonly WorkshopTrailerWarningKind[]): string {
  const distinct = [...new Set(kinds)];
  return distinct.length === 1
    ? `Asked ${persona} to send the ${KIND_WORDS[distinct[0]].one} again.`
    : `Asked ${persona} to send the requests again.`;
}

/** A trailer-only answer that landed, announced once (the design's frame 4): "Jill's passage search is ready, under the reply." */
export function workshopTrailerRetryLandedLine(persona: string, kinds: readonly WorkshopTrailerWarningKind[]): string {
  const distinct = [...new Set(kinds)];
  // A suggestion lands in the composer, never under the reply (addendum 2026-12-09, N7).
  if (distinct.length === 1 && distinct[0] === 'next-prompt') {
    return `${persona}'s suggested next message is ready in the composer.`;
  }
  return distinct.length === 1
    ? `${persona}'s ${KIND_WORDS[distinct[0]].one} is ready, under the reply.`
    : `${persona}'s requests are ready, under the reply.`;
}

/** Try again's accessible name (the design): "Try again: ask Jill to send it again". */
export function workshopTrailerRetryButtonLabel(persona: string): string {
  return `Try again: ask ${persona} to send it again`;
}

/** Try again while it waits (the design's frame 3): "Asking Jill again…". */
export function workshopTrailerRetryPendingLabel(persona: string): string {
  return `Asking ${persona} again…`;
}
