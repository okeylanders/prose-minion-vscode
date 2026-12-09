/**
 * `transcript.catalog`'s text (ADR 2026-10-05 §4, D8; amendment 2026-12-09):
 * a page of saved sessions, newest first, numbered by their place in the
 * fresh listing, with what the page covered and, when older sessions remain,
 * the whole next call. Pure.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import { RECALL_PARTICIPANT_CHARACTERS } from './WorkshopRecallReadSection';
import { recallLabel, recallLabelList } from './WorkshopRecallText';
import { recallBody, recallCount, recallMatchWords, recallQuoted, recallSavedAt, recallScopeLine, recallUnavailable } from './WorkshopRecallCopy';
import { workshopCatalogNextCall } from './WorkshopRecallPagedCursors';
import type { WorkshopRecallCatalogResult, WorkshopRecallCatalogSession } from './WorkshopTranscriptRecallResults';

type Listed = Extract<WorkshopRecallCatalogResult, { outcome: 'catalog' }>;

/** The next page's call after the first `shown` rows, when older sessions remain. */
export function workshopRecallCatalogNextCall(result: Listed, shown: number): string | undefined {
  const { walk } = result;
  const after = walk.keys[shown - 1];
  if (!after || shown >= walk.remaining) { return undefined; }
  return workshopCatalogNextCall(
    { ...(walk.matchMode && { matchMode: walk.matchMode }), start: walk.start, after },
    { personaId: result.personaId, match: result.match?.text }
  );
}

/** A catalog page; `shown` is how many of its rows fit the room (all, by default). */
export function renderWorkshopRecallCatalog(
  result: WorkshopRecallCatalogResult,
  options: { readonly now: number },
  shown = result.available ? result.sessions.length : 0
): string {
  if (!result.available) {
    return recallUnavailable(result);
  }
  const which = [
    ...(result.personaId ? [` that include ${workshopPersonaLabel(result.personaId)}`] : []),
    ...(result.match ? [` with a ${recallMatchWords(result.match)}`] : [])
  ].join(',');
  const listingNote = result.listingTruncated
    ? ['Some workspace session files were not listed. The count covers the listed files only.']
    : [];
  const { walk } = result;
  const savedSince = walk.savedSince
    ? [`${recallCount(walk.savedSince, 'session')} ${walk.savedSince === 1 ? 'was' : 'were'} saved after this list began. Ask again from the start to include ${walk.savedSince === 1 ? 'it' : 'them'}.`]
    : [];
  const openRoom = walk.openRoom ? ['The session open as this room is never listed; it is the conversation you are in.'] : [];
  if (result.matchingSessions === 0) {
    const location = result.listingTruncated ? 'among the listed files' : 'in this workspace';
    return recallBody([`No other saved Workshop sessions ${location}${which}.`, ...listingNote]);
  }
  if (result.sessions.length === 0) {
    return recallBody([`No older saved sessions${which} remain after the previous page.`, ...savedSince, ...openRoom, ...listingNote]);
  }
  const rows = result.sessions.slice(0, shown);
  const stop = shown < result.sessions.length ? ' Stopped where the room ran out of space.'
    : result.sessions.length < walk.remaining ? ' Stopped at the session window.' : '';
  const next = workshopRecallCatalogNextCall(result, shown);
  return recallBody([
    `Saved Workshop sessions in this workspace${which}, newest first. ` +
      `The current session is never listed.`,
    '',
    ...rows.flatMap((session, index) => [
      ...(index > 0 ? [''] : []),
      ...catalogEntry(session, walk.from + index, options.now)
    ]),
    '',
    `Sessions ${walk.from}–${walk.from + rows.length - 1} of ${result.matchingSessions}${result.match ? ' matching' : ''}, newest first.${stop}`,
    ...savedSince,
    ...openRoom,
    ...listingNote,
    ...(next ? ['To list older sessions, follow this call exactly as written:', next] : [])
  ]);
}

function catalogEntry(session: WorkshopRecallCatalogSession, ordinal: number, now: number): string[] {
  return [
    `${ordinal}. ${recallQuoted(session.title)} · id ${recallLabel(session.sessionId)}`,
    `   Saved ${recallSavedAt(session.savedAt, session.timezone, now)}`,
    `   Host ${recallLabel(session.host)} · participants ${recallLabelList(session.participants, RECALL_PARTICIPANT_CHARACTERS)}`,
    `   ${[...recallScopeLine(session.scope, session.excerptLabel), `last turn ${session.lastTurn}`].join(' · ')}`,
    // Shown whole (design Q7): the topics' own bound, never a label's.
    ...(session.topics ? [`   Summary: ${recallQuoted(recallLabel(session.topics, PROMPT_BUDGETS.workshopSessionDescription.topicsCharacters))}`] : [])
  ];
}
