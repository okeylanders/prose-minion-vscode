/**
 * The one way session recall reaches the other Workshop tabs open in this
 * window (ADR 2026-10-05, amendment 2026-12-29 T7): a read-only, types-only
 * port, seen from the tab whose persona asks. The host implements it over
 * the panels it holds (`openTabs/WorkshopOpenTabs`) and builds it in
 * `extension.ts`; recall never imports that side, the session service or
 * the coordinator.
 *
 * - It answers from each tab's room as it stands, so a turn not yet on disk
 *   and a tab never saved both read. It changes nothing in either room.
 * - What it returns is already the transcript projection; no body the
 *   thread hides can come through it.
 */

import type { WorkshopOpenTabRef } from '@shared/utils/workshopOpenTabRef';
import type { WorkshopRecallHeader, WorkshopRecallReadable } from '@/application/services/workshop/recall/WorkshopRecallDocument';
import type { WorkshopRecallOpenTabUnread, WorkshopRecallUnavailable } from '@/application/services/workshop/recall/WorkshopTranscriptRecallResults';

/** One open tab. Its header's `title` is the name the tab shows, and `sessionId` its id (`tab@…`). */
export type WorkshopRecallOpenTabRow =
  /** The tab whose persona asks. */
  | { readonly kind: 'this-tab'; readonly header: WorkshopRecallHeader }
  | { readonly kind: 'open'; readonly header: WorkshopRecallHeader }
  /** Its room is still loading, so only its name is known. */
  | { readonly kind: 'opening'; readonly name: string };

export interface WorkshopRecallOpenTabList {
  readonly available: true;
  /** This tab first, then newest message first, then those still opening. */
  readonly tabs: readonly WorkshopRecallOpenTabRow[];
  /** Tabs VS Code restored but has not loaded: it does when the writer shows one. */
  readonly notLoaded: number;
  /** What those tabs' labels read, for display alone; absent when they can't be told from the loaded ones. */
  readonly notLoadedNames?: readonly string[];
}

export type WorkshopRecallOpenTabRead =
  | { readonly kind: 'open'; readonly record: WorkshopRecallReadable }
  | { readonly kind: 'unread'; readonly reason: WorkshopRecallOpenTabUnread };

export type WorkshopRecallOpenTabLink =
  /** `savedSessionId`: the tab holds a saved session, which a saved-session link then names. */
  | { readonly kind: 'open'; readonly savedSessionId?: string }
  | { readonly kind: 'dropped'; readonly reason: 'tab-not-open' | 'turn-not-found' };

export interface WorkshopRecallOpenTabs {
  /** Why nothing may be read from the asking tab now; undefined when it may. */
  unavailable(): WorkshopRecallUnavailable | undefined;
  list(): WorkshopRecallOpenTabList | WorkshopRecallUnavailable;
  /** `tabId` as the list wrote it. An id no open tab answers to is `not-open`, never another tab. */
  read(tabId: string): WorkshopRecallOpenTabRead;
  /** What a persona's link to an open tab comes to as its reply commits (T6). */
  link(ref: WorkshopOpenTabRef): WorkshopRecallOpenTabLink;
  /** The tab a link shows when the writer presses it; undefined when none answers to it now. */
  destination(sessionId: string): { readonly roomId: string; readonly thisTab: boolean } | undefined;
}
