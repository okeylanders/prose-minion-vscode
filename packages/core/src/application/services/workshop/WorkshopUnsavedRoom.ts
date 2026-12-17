import type { WorkshopPersistedSessionV2 } from './WorkshopPersistedSession';
import type { WorkshopSessionStateV1 } from './WorkshopSessionStateV1';
import { DEFAULT_WORKSHOP_PERSONA_ID } from '@shared/constants/workshopPersonas';
import { isWorkshopBranchTitle } from './WorkshopSessionTitles';
import type { WorkshopTurn } from '@messages';
import { workshopWriterContextAttachmentCount } from '@shared/utils/workshopRoomWork';

export type WorkshopUnsavedRoomStatus = 'empty' | 'saved' | 'unsaved';

function isStartupTurn(turn: WorkshopTurn): boolean {
  if (turn.role !== 'system' || turn.participant !== 'session' || turn.kind !== 'divider' ||
    Object.keys(turn).some(key => !['artifact', 'content', 'excerptVersion', 'id', 'kind', 'participant', 'role', 'timestamp'].includes(key))) { return false; }
  return (turn.artifact === 'session_start' && turn.content.startsWith('Session started ')) ||
    (turn.artifact === 'session_resume' && turn.content.startsWith('Session resumed '));
}

/**
 * An untouched room still contains host-generated identity, counters,
 * timestamps, a start marker and the pinned files the room seed installed
 * (`seeded`, ADR 2026-11-25 D6d). The close and list rule: wider than
 * `workshopRoomHoldsWork`, so anything an Open keeps lists.
 */
export function hasWorkshopRoomWork(session: WorkshopPersistedSessionV2): boolean {
  if (session.branchEdit && session.branchEdit.kind !== 'consumed') { return true; }
  const room = session.workshop;
  // A writer can branch before their first message. Keep that intentional room on the closed-room shelf.
  return Boolean(isWorkshopBranchTitle(session.title) || room.excerpt || room.shelvedExcerpt || room.scope || room.selectedToolId ||
    room.turns.some(turn => !isStartupTurn(turn)) ||
    workshopWriterContextAttachmentCount(room.contextAttachments) || room.pendingMessageAttachments.length || room.threadArtifacts?.length ||
    room.todos.length || room.bookmarks?.length || room.reactions?.length || room.widgetConfigs?.length ||
    room.standingDirectives?.length || room.lastCommittedPersonaBehavior || room.pinnedModel ||
    room.participants.host.personaId !== DEFAULT_WORKSHOP_PERSONA_ID || room.participants.host.conversationKey ||
    room.participants.personaGuests.length || room.participants.toolSidecars.length ||
    room.writerSources.host.length || Object.values(room.writerSources.tools).some(sources => sources.length) ||
    room.writerSources.guests.some(guest => guest.sources.length) || session.conversations.length);
}

/**
 * Work an Open must never destroy (#74 U4; ADR 2026-11-25 D6d): what the
 * writer or a persona did. A conversation, to-dos, a live guest, an excerpt,
 * a shelved excerpt, a context file the writer added (never the seed's
 * pinned files), a staged message attachment, or a pending Branch edit. The
 * webview reads the same rule as `workshopRoomWork(...).holdsWork`, held
 * together by a test. Narrower than `hasWorkshopRoomWork`, so anything it
 * keeps lists under Unsaved Sessions.
 */
export function workshopRoomHoldsWork(session: WorkshopPersistedSessionV2): boolean {
  if (session.branchEdit && session.branchEdit.kind !== 'consumed') { return true; }
  const room = session.workshop;
  return Boolean(room.turns.some(turn => !isStartupTurn(turn)) || session.conversations.length || room.participants.host.conversationKey ||
    room.todos.length || room.participants.personaGuests.some(guest => guest.liveness === 'live') ||
    room.excerpt || room.shelvedExcerpt || workshopWriterContextAttachmentCount(room.contextAttachments) ||
    room.pendingMessageAttachments.length);
}

type PreviewSource = Pick<WorkshopSessionStateV1, 'turns'> & {
  excerpt?: { text: string };
  shelvedExcerpt?: { text: string };
};

export function workshopUnsavedRoomPreview(room: PreviewSource): string {
  const text = room.excerpt?.text || room.shelvedExcerpt?.text || room.turns.find(turn => turn.role === 'user')?.content || '';
  return text.trim().replace(/\s+/g, ' ').slice(0, 160);
}
