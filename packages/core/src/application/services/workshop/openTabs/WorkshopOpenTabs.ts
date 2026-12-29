/**
 * The Workshop tabs open in this window, as a persona in one of them may
 * read the others (ADR 2026-10-05, amendment 2026-12-29). Built once, in
 * `extension.ts`: the panel provider says which tabs are attached and what
 * each shows, and each room asks through its own view (`forRoom`).
 *
 * - **Read only.** Every fact is a copy the room's own services return.
 *   Nothing here writes, flushes, marks or notifies either room.
 * - **An id lives as long as the conversation in its tab** (T2). It names
 *   the session the tab holds. Saving mints that session a new id, so an id
 *   given out is remembered with its room and open-room instance, which a
 *   Save and a Rewind keep, and New, Open and a close end.
 * - **Never another tab.** An id that no tab answers to, or that two do, is
 *   `not-open`.
 * - **The workspace rule.** A room whose workspace changed after it loaded
 *   neither asks nor is read. A window with no single folder still can:
 *   its tabs are in memory.
 */

import type { WorkshopSessionPersistenceCoordinator } from '@/application/services/workshop/WorkshopSessionPersistenceCoordinator';
import type { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopSessionTimeService } from '@/application/services/workshop/WorkshopSessionTimeService';
import {
  workshopRecallEntries,
  type WorkshopRecallHeader,
  type WorkshopRecallReadable
} from '@/application/services/workshop/recall/WorkshopRecallDocument';
import { workshopRecallBookmarks } from '@/application/services/workshop/recall/WorkshopRecallBookmarks';
import type {
  WorkshopRecallOpenTabLink,
  WorkshopRecallOpenTabList,
  WorkshopRecallOpenTabRead,
  WorkshopRecallOpenTabRow,
  WorkshopRecallOpenTabs
} from '@/application/services/workshop/recall/WorkshopRecallOpenTabs';
import type { WorkshopRecallUnavailable } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import { projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { formatWorkshopOpenTabRef, parseWorkshopOpenTabRef, type WorkshopOpenTabRef } from '@shared/utils/workshopOpenTabRef';
import { workshopExcerptSourcePath, type WorkshopTurn } from '@messages';

/** One tab's room: the reads its services already offer. `CoreServices` satisfies it. */
export interface WorkshopOpenTabRoom {
  readonly workshopSessionService: Pick<WorkshopSessionService, 'getSnapshot' | 'readRoomLedger' | 'readRoomTurn' | 'readRoomBookmarks'>;
  readonly workshopSessionPersistenceCoordinator: Pick<
    WorkshopSessionPersistenceCoordinator, 'recallScope' | 'openRoomIdentity' | 'openRoomInstance'
  >;
  readonly workshopSessionTimeService: Pick<WorkshopSessionTimeService, 'exportState'>;
}

export interface WorkshopOpenTab {
  readonly roomId: string;
  /** Exactly what the tab shows. */
  readonly name: string;
  readonly room: WorkshopOpenTabRoom;
}

/** The panel provider's side. */
export interface WorkshopOpenTabsHost {
  openTabs(): { readonly tabs: readonly WorkshopOpenTab[]; readonly notLoaded: number; readonly notLoadedNames?: readonly string[] };
}

/** The conversation an id was given out for. */
interface IssuedId {
  readonly room: WorkshopOpenTabRoom;
  readonly instance: number;
}

export class WorkshopOpenTabs {
  private readonly issued = new Map<string, IssuedId>();

  constructor(private readonly host: WorkshopOpenTabsHost) {}

  forRoom(roomId: string, room: WorkshopOpenTabRoom): WorkshopRecallOpenTabs {
    const unavailable = () => closedTo(room);
    return {
      unavailable,
      list: () => unavailable() ?? this.list(roomId),
      read: (tabId) => this.read(roomId, tabId),
      link: (ref) => this.link(roomId, ref),
      destination: (sessionId) => {
        const tab = this.resolve(sessionId);
        if (tab) { this.issue(tab.room); }
        return tab && { roomId: tab.roomId, thisTab: tab.roomId === roomId };
      }
    };
  }

  private list(asking: string): WorkshopRecallOpenTabList {
    const { tabs, notLoaded, notLoadedNames } = this.host.openTabs();
    this.forgetClosed(tabs);
    const here: WorkshopRecallOpenTabRow[] = [];
    const open: Extract<WorkshopRecallOpenTabRow, { kind: 'open' }>[] = [];
    const opening: WorkshopRecallOpenTabRow[] = [];
    for (const tab of tabs) {
      const closed = closedTo(tab.room);
      if (closed) {
        // A room of a former workspace is left out; one still loading is named.
        if (closed.reason === 'not-ready') { opening.push({ kind: 'opening', name: tab.name }); }
        continue;
      }
      const header = tabHeader(tab, tab.room.workshopSessionService.readRoomLedger());
      if (tab.roomId === asking) {
        here.push({ kind: 'this-tab', header });
      } else {
        this.issue(tab.room);
        open.push({ kind: 'open', header });
      }
    }
    open.sort((left, right) => (right.header.openTab?.lastMessageAt ?? 0) - (left.header.openTab?.lastMessageAt ?? 0));
    return { available: true, tabs: [...here, ...open, ...opening], notLoaded, ...(notLoadedNames ? { notLoadedNames } : {}) };
  }

  private read(asking: string, tabId: string): WorkshopRecallOpenTabRead {
    const sessionId = parseWorkshopOpenTabRef(tabId)?.sessionId;
    const tab = sessionId === undefined ? undefined : this.resolve(sessionId);
    if (!tab) {
      return { kind: 'unread', reason: 'not-open' };
    }
    if (tab.roomId === asking) {
      return { kind: 'unread', reason: 'this-tab' };
    }
    if (closedTo(tab.room)) {
      return { kind: 'unread', reason: 'opening' };
    }
    this.issue(tab.room);
    return { kind: 'open', record: tabRecord(tab) };
  }

  private link(asking: string, { sessionId, turnId }: WorkshopOpenTabRef): WorkshopRecallOpenTabLink {
    const tab = this.resolve(sessionId);
    if (!tab || tab.roomId === asking || closedTo(tab.room)) {
      return { kind: 'dropped', reason: 'tab-not-open' };
    }
    if (turnId !== undefined) {
      const turn = tab.room.workshopSessionService.readRoomTurn(turnId);
      if (!turn || !projectWorkshopTranscriptTurn(turn)) { return { kind: 'dropped', reason: 'turn-not-found' }; }
    }
    this.issue(tab.room);
    const { namedSessionId } = tab.room.workshopSessionPersistenceCoordinator.openRoomIdentity();
    return { kind: 'open', ...(namedSessionId !== undefined ? { savedSessionId: namedSessionId } : {}) };
  }

  /** The one open tab an id names now, by the session it holds or the conversation the id was given out for. */
  private resolve(sessionId: string): WorkshopOpenTab | undefined {
    const issued = this.issued.get(sessionId);
    const answering = this.host.openTabs().tabs.filter(({ room }) => {
      if (closedTo(room)?.reason === 'workspace-changed') { return false; }
      const sessions = room.workshopSessionPersistenceCoordinator;
      return sessions.openRoomIdentity().sessionId === sessionId
        || (issued?.room === room && issued.instance === sessions.openRoomInstance());
    });
    return answering.length === 1 ? answering[0] : undefined;
  }

  private issue(room: WorkshopOpenTabRoom): void {
    const sessions = room.workshopSessionPersistenceCoordinator;
    this.issued.set(sessions.openRoomIdentity().sessionId, { room, instance: sessions.openRoomInstance() });
  }

  /** Drop what no open conversation answers to, so a closed room's services are not held. */
  private forgetClosed(tabs: readonly WorkshopOpenTab[]): void {
    for (const [id, { room, instance }] of this.issued) {
      if (!tabs.some((tab) => tab.room === room) || room.workshopSessionPersistenceCoordinator.openRoomInstance() !== instance) {
        this.issued.delete(id);
      }
    }
  }
}

/** Why a room may neither ask nor be read; no single workspace folder is no reason. */
function closedTo(room: WorkshopOpenTabRoom): WorkshopRecallUnavailable | undefined {
  const scope = room.workshopSessionPersistenceCoordinator.recallScope();
  return scope.available || scope.reason === 'no-workspace' || scope.reason === 'multi-root'
    ? undefined
    : { available: false, reason: scope.reason };
}

/** The tab's record: the parts a saved session's document is built from, over the live ledger. */
function tabRecord(tab: WorkshopOpenTab): WorkshopRecallReadable {
  const turns = tab.room.workshopSessionService.readRoomLedger();
  return {
    header: tabHeader(tab, turns),
    entries: workshopRecallEntries(turns),
    bookmarks: workshopRecallBookmarks(turns, tab.room.workshopSessionService.readRoomBookmarks())
  };
}

function tabHeader({ name, room }: WorkshopOpenTab, turns: readonly WorkshopTurn[]): WorkshopRecallHeader {
  const snapshot = room.workshopSessionService.getSnapshot();
  const identity = room.workshopSessionPersistenceCoordinator.openRoomIdentity();
  const temporal = room.workshopSessionTimeService.exportState();
  const hostPersonaId = snapshot.participants.host.personaId;
  const participantPersonaIds = [...new Set([hostPersonaId, ...snapshot.participants.personaGuests.map((guest) => guest.personaId)])];
  const lastMessage = [...turns].reverse().find((turn) => turn.participant !== 'session' && !turn.capability);
  const excerptPath = snapshot.excerpt && workshopExcerptSourcePath(snapshot.excerpt.source);
  const excerptLabel = snapshot.excerpt && (excerptPath?.split(/[\\/]/).filter(Boolean).pop() ?? 'Pasted excerpt');
  return {
    sessionId: formatWorkshopOpenTabRef({ sessionId: identity.sessionId }),
    title: name,
    savedAt: new Date(lastMessage?.timestamp ?? Date.parse(temporal.startedAt)).toISOString(),
    startedAt: temporal.startedAt,
    timezone: temporal.timezone,
    hostPersonaId,
    host: workshopPersonaLabel(hostPersonaId),
    participantPersonaIds,
    participants: participantPersonaIds.map(workshopPersonaLabel),
    ...(snapshot.scope ? { scope: snapshot.scope } : {}),
    ...(excerptLabel ? { excerptLabel } : {}),
    contextLabels: snapshot.contextAttachments.map((attachment) => attachment.label),
    turnCount: turns.length,
    excerptVersion: snapshot.excerptVersion,
    openTodos: snapshot.todos.filter((todo) => todo.status === 'open').length,
    completedTodos: snapshot.todos.filter((todo) => todo.status === 'completed').length,
    openTab: {
      saved: identity.namedSessionId !== undefined,
      replying: snapshot.activeRequestId !== undefined,
      ...(lastMessage ? { lastMessageAt: lastMessage.timestamp } : {})
    }
  };
}
