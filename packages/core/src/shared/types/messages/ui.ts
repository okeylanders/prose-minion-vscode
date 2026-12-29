/**
 * UI domain messages
 * Tab changes, selections, and guide interactions
 */

import type { ConfiguredResourceEntry, ConfiguredResourceSearchResults } from './configuredResources';
import type { AssistantExcerptSource } from './context';
import { MessageEnvelope, MessageType } from './base';

// ============================================================================
// UI Types
// ============================================================================

export enum TabId {
  ANALYSIS = 'analysis',
  SUGGESTIONS = 'suggestions',
  SEARCH = 'search',
  METRICS = 'metrics',
  UTILITIES = 'utilities'
}

export type SelectionTarget =
  | 'assistant_excerpt'
  | 'assistant_context'
  | 'assistant_excerpt_verify'  // For Ctrl+V paste verification - compares, doesn't overwrite
  | 'workshop_excerpt_verify'   // Workshop panel's own verify lane (Sprint 12) - same compare-only contract
  | 'workshop_creative_variations_subject'
  | 'workshop_show_vs_tell_beat'
  | 'workshop_show_vs_tell_passage'  // Fills the writer's surrounding-passage box; never a reference
  | 'dictionary_word'
  | 'dictionary_context';

export interface TabChangedPayload {
  tabId: TabId;
}

export interface TabChangedMessage extends MessageEnvelope<TabChangedPayload> {
  type: MessageType.TAB_CHANGED;
}

export interface OpenGuideFilePayload {
  guidePath: string;  // Relative path from craft-guides/
}

export interface OpenGuideFileMessage extends MessageEnvelope<OpenGuideFilePayload> {
  type: MessageType.OPEN_GUIDE_FILE;
}

export interface OpenDocsFilePayload {
  docsPath: string;  // Relative path from docs/
}

export interface OpenDocsFileMessage extends MessageEnvelope<OpenDocsFilePayload> {
  type: MessageType.OPEN_DOCS_FILE;
}

export interface OpenResourcePayload {
  path: string;  // Workspace-relative path to resource file
}

export interface OpenResourceMessage extends MessageEnvelope<OpenResourcePayload> {
  type: MessageType.OPEN_RESOURCE;
}

export interface RequestSelectionPayload {
  target: SelectionTarget;
  /**
   * Optional correlation token minted by the requester. The host echoes it
   * on the matching `SELECTION_DATA`, so a consumer can bind a reply to the
   * request that asked for it and drop replies for requests it no longer
   * holds (a clipboard read can settle long after the ask). Consumers that
   * omit it keep today's uncorrelated behaviour.
   */
  requestId?: string;
}

export interface RequestSelectionMessage extends MessageEnvelope<RequestSelectionPayload> {
  type: MessageType.REQUEST_SELECTION;
}

export type AssistantExcerptFileAction =
  | { action: 'catalog' | 'explore' }
  | { action: 'search'; query: string }
  | { action: 'pick'; fileKey: string }
  /** A run on a chosen file asks for its text now (ADR 2026-12-15 D4b). `uri` is a claim, checked like any other. */
  | { action: 'reload'; uri: string };

export interface AssistantExcerptFileRequestMessage extends MessageEnvelope<AssistantExcerptFileAction & { requestId: string }> {
  type: MessageType.ASSISTANT_EXCERPT_FILE_REQUEST;
}

export type AssistantExcerptCatalogEntry = ConfiguredResourceEntry & { fileKey: string };

export type AssistantExcerptFileResult =
  | { kind: 'catalog'; entries: AssistantExcerptCatalogEntry[]; unreadable?: boolean }
  | { kind: 'search'; results: ConfiguredResourceSearchResults }
  /** `unsaved`: the file is open with changes this text, read from disk, leaves out. */
  | { kind: 'file'; text: string; source: AssistantExcerptSource; unsaved?: true }
  | { kind: 'refused'; message: string }
  | { kind: 'cancelled' };

export interface AssistantExcerptFileReplyMessage extends MessageEnvelope<AssistantExcerptFileResult & { requestId: string }> {
  type: MessageType.ASSISTANT_EXCERPT_FILE_REPLY;
}

export interface AssistantExcerptFindResult {
  complete: boolean;
  totalPlaces: number;
  places: AssistantExcerptSource[];
}

export interface CancelAssistantExcerptSearchMessage extends MessageEnvelope<{requestId: string}> {
  type: MessageType.CANCEL_ASSISTANT_EXCERPT_SEARCH;
}

export interface FindAssistantExcerptSourceMessage extends MessageEnvelope<{requestId: string; excerpt: string}> {
  type: MessageType.FIND_ASSISTANT_EXCERPT_SOURCE;
}

export interface AssistantExcerptSourceResultMessage extends MessageEnvelope<AssistantExcerptFindResult & {requestId: string}> {
  type: MessageType.ASSISTANT_EXCERPT_SOURCE_RESULT;
}

export interface AssistantExcerptSourceAdoptedMessage extends MessageEnvelope<{requestId: string; outcome: 'applied' | 'chosen' | 'none'}> {
  type: MessageType.ASSISTANT_EXCERPT_SOURCE_ADOPTED;
}

export interface SelectionDataPayload {
  /** The Assistant Paste button used the clipboard because the editor had no selection. */
  clipboardFallback?: true;
  target: SelectionTarget;
  /** Echo of the request's `requestId`, present exactly when the request carried one. */
  requestId?: string;
  content: string;
  sourceUri?: string;
  reportSourceRef?: string;
  relativePath?: string;
  /**
   * 1-based inclusive selection lines. Present only when the content came from
   * a live editor selection (never for the clipboard fallback) and the host
   * editor supplied a range.
   */
  startLine?: number;
  endLine?: number;
}

export interface SelectionDataMessage extends MessageEnvelope<SelectionDataPayload> {
  type: MessageType.SELECTION_DATA;
}

export interface SelectionUpdatedPayload {
  text: string;
  sourceUri?: string;
  reportSourceRef?: string;
  relativePath?: string;
  /** One-based inclusive editor lines from the selection command. */
  startLine?: number;
  endLine?: number;
  target?: 'assistant' | 'dictionary' | 'both';
  autoRun?: boolean;
}

export interface SelectionUpdatedMessage extends MessageEnvelope<SelectionUpdatedPayload> {
  type: MessageType.SELECTION_UPDATED;
}

export interface OpenSettingsMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.OPEN_SETTINGS;
}

export interface OpenSettingsToggleMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.OPEN_SETTINGS_TOGGLE;
}

export interface OpenWorkshopMessage extends MessageEnvelope<{ newTab?: boolean }> {
  type: MessageType.OPEN_WORKSHOP;
}

/** Ask the host shell to open or reveal the Lightbox tab (ADR 2026-10-19 D1). */
export interface OpenLightboxMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.OPEN_LIGHTBOX;
}

/** Ask the host shell to reveal the existing Prose Minion settings overlay. */
export interface OpenAssistantSettingsMessage extends MessageEnvelope<Record<string, never>> {
  type: MessageType.OPEN_ASSISTANT_SETTINGS;
}

// Webview diagnostics → extension output channel
export interface WebviewErrorPayload {
  message: string;
  details?: string;
}

export interface WebviewErrorMessage extends MessageEnvelope<WebviewErrorPayload> {
  type: MessageType.WEBVIEW_ERROR;
}

/** Longest webview-supplied error text a host log line will carry verbatim. */
export const WEBVIEW_ERROR_TEXT_MAX = 500;

/**
 * The ONE parser for `webview_error` wire traffic (PR #66 review, Oliver +
 * Patricia). Two producer shapes exist by design: React error paths post the
 * full envelope (`payload.message`), while the pre-React bootstrap scripts in
 * webviewHtml.ts post a flat `{ type, message }` because they run before any
 * envelope helper is loaded. Every consumer (UIHandler for the sidebar,
 * WorkshopPanelProvider for the panel) goes through here so the shapes can't
 * fork again.
 *
 * The input crosses the webview IPC boundary, so it is validated as `unknown`
 * — TS annotations on the other side prove nothing at runtime — and the text
 * is flattened (no newline forgery into the log) and length-capped.
 *
 * Returns undefined when the value is not a webview_error or carries no
 * usable text.
 */
export function coerceWebviewErrorText(raw: unknown): string | undefined {
  if (typeof raw !== 'object' || raw === null) {
    return undefined;
  }
  const candidate = raw as { type?: unknown; message?: unknown; payload?: { message?: unknown } };
  if (candidate.type !== MessageType.WEBVIEW_ERROR) {
    return undefined;
  }
  const text = typeof candidate.payload?.message === 'string'
    ? candidate.payload.message
    : typeof candidate.message === 'string'
      ? candidate.message
      : undefined;
  if (text === undefined) {
    return undefined;
  }
  const flattened = text.replace(/\s+/g, ' ').trim();
  if (flattened.length === 0) {
    return undefined;
  }
  return flattened.length > WEBVIEW_ERROR_TEXT_MAX
    ? `${flattened.slice(0, WEBVIEW_ERROR_TEXT_MAX)}…`
    : flattened;
}

/**
 * Startup notice (Sprint 14 §5). The webview asks whether the Workshop's
 * paged beta notice should show; the host answers from per-machine
 * GlobalStateStore against the current notice version. Dismissal is only
 * recorded when the writer checks "Don't show again" — a plain Dismiss
 * closes locally and sends nothing.
 */
export interface RequestStartupNoticeMessage
  extends MessageEnvelope<Record<string, never>> {
  type: MessageType.REQUEST_STARTUP_NOTICE;
}

export interface StartupNoticePayload {
  shouldShow: boolean;
  /** The current notice content version — echoed back on dismissal. */
  noticeVersion: string;
}

export interface StartupNoticeDataMessage extends MessageEnvelope<StartupNoticePayload> {
  type: MessageType.STARTUP_NOTICE_DATA;
}

export interface DismissStartupNoticePayload {
  noticeVersion: string;
}

export interface DismissStartupNoticeMessage
  extends MessageEnvelope<DismissStartupNoticePayload> {
  type: MessageType.DISMISS_STARTUP_NOTICE;
}

/** Sidebar actions carry a host-issued observation, never a path or a durable slot id. */
export interface UnsavedWorkshopSessionRow {
  token: string;
  title: string;
  preview: string;
  updatedAt: string;
  canDelete: boolean;
}

export interface ListUnsavedWorkshopSessionsMessage extends MessageEnvelope<{ requestId: string }> {
  type: MessageType.LIST_UNSAVED_WORKSHOP_SESSIONS;
}

export interface OpenUnsavedWorkshopSessionMessage extends MessageEnvelope<{ requestId: string; token: string }> {
  type: MessageType.OPEN_UNSAVED_WORKSHOP_SESSION;
}

export interface DeleteUnsavedWorkshopSessionMessage extends MessageEnvelope<{ requestId: string; token: string }> {
  type: MessageType.DELETE_UNSAVED_WORKSHOP_SESSION;
}

export type UnsavedWorkshopSessionsRequest = ListUnsavedWorkshopSessionsMessage
  | OpenUnsavedWorkshopSessionMessage | DeleteUnsavedWorkshopSessionMessage;

export interface UnsavedWorkshopSessionsResultPayload {
  requestId: string;
  rows: UnsavedWorkshopSessionRow[];
  error?: string;
}

export interface UnsavedWorkshopSessionsResultMessage extends MessageEnvelope<UnsavedWorkshopSessionsResultPayload> {
  type: MessageType.UNSAVED_WORKSHOP_SESSIONS_RESULT;
}

/** The launcher opens a listed named session by its workspace-scoped ticket. */
export interface RecentWorkshopSessionRow {
  token: string;
  title: string;
  updatedAt: string;
}

export interface ListRecentWorkshopSessionsMessage extends MessageEnvelope<{ requestId: string }> {
  type: MessageType.LIST_RECENT_WORKSHOP_SESSIONS;
}

export interface OpenRecentWorkshopSessionMessage extends MessageEnvelope<{ requestId: string; token: string }> {
  type: MessageType.OPEN_RECENT_WORKSHOP_SESSION;
}

export type RecentWorkshopSessionsRequest = ListRecentWorkshopSessionsMessage | OpenRecentWorkshopSessionMessage;

export interface RecentWorkshopSessionsResultPayload {
  requestId: string;
  rows: RecentWorkshopSessionRow[];
  error?: string;
}

export interface RecentWorkshopSessionsResultMessage extends MessageEnvelope<RecentWorkshopSessionsResultPayload> {
  type: MessageType.RECENT_WORKSHOP_SESSIONS_RESULT;
}
