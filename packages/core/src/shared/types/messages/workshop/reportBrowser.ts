/**
 * The saved-item screen's Reports tab (ADR 2026-12-15, addendum R2–R7): every
 * saved report in the project, a page of files at a time. The writer's own
 * view: nothing here reaches a persona, a room frame or provider history.
 *
 * - **A walk is the host's.** The webview names it by `walkKey`, a report by
 *   the `id` and `revision` the walk sent, and a file by its `fileKey`. No
 *   request carries a path, and no answer carries a root, an absolute path, a
 *   URI, a session key or a digest.
 * - **A report belongs to a file, never a room** (#86 D8): no request names
 *   a room revision.
 * - **Rows carry no Markdown.** Only `open` answers a report's text.
 *
 * Every request carries a webview-minted `requestId` the host echoes. Report
 * text and file names are shown, never logged.
 */

import type { InferenceCostView } from '@shared/utils/inferenceCost';
import type { MessageEnvelope, MessageType } from '../base';
import type { WorkshopToolId } from './participants';

/** D3's standing words' keys: current, from an earlier version, from unsaved text, couldn't be checked. */
export type WorkshopReportStanding = 'current' | 'earlier' | 'unsaved' | 'unavailable';

/** Why Open file is off (#86 D11): nothing at the path now, or a file this window can't open from here. */
export type WorkshopReportFileUnavailable = 'missing' | 'not-openable';

/** Why the store keeps reports in this window only (#81's reasons). */
export type WorkshopReportSessionReason = 'remote' | 'volume' | 'linked' | 'provider' | 'folders';

export interface WorkshopReportRow {
  id: string;
  revision: string;
  fileKey: string;
  toolId: WorkshopToolId;
  origin: 'assistant' | 'workshop' | 'batch';
  /** ISO time. */
  createdAt: string;
  /** The model as served, or as asked for when the provider named none. */
  model: string;
  selection?: { startLine: number; endLine: number };
  costUsd?: number;
  /** The host's words from the report's stored charges (#88): whose key paid. Derived, never stored. */
  cost?: InferenceCostView;
  standing: WorkshopReportStanding;
}

export interface WorkshopReportFile {
  fileKey: string;
  /** Workspace-relative path, or this window's label for a session-only file. */
  displayPath: string;
  /** Absent when Open file can work; otherwise why it can't. */
  unavailable?: WorkshopReportFileUnavailable;
  /** Newest first: this answer's rows of the file. A file read across pages comes again with the same key. */
  rows: WorkshopReportRow[];
  /** Some of this file's reports are still to be read (addendum R3). */
  partial?: true;
}

export interface WorkshopReportCoverage {
  /** Files whose folders this walk has read. */
  filesRead: number;
  /** Files the walk listed. */
  filesListed: number;
  /** More files were found than a walk lists. */
  listingCut: boolean;
  /** Report files that didn't read: counted, never named. */
  unreadable: number;
  /** Interrupted deletes awaiting recovery. */
  recoveryNeeded: number;
  /** Reports past one file's listing bound: counted, never read. */
  notListed: number;
  /** Files whose report folder couldn't be listed: counted, never named. */
  foldersUnreadable: number;
  /** Every listed file has been read. */
  done: boolean;
}

export type WorkshopReportBrowserAction =
  | { action: 'page'; walkKey: string | null }
  | { action: 'open' | 'delete'; walkKey: string; id: string; revision: string }
  | { action: 'open-file'; walkKey: string; fileKey: string }
  /** Shows the automatic-saving setting in the host's settings. No reply: a change arrives as `saving`. */
  | { action: 'open-setting' }
  /** Report text, on the host (addendum R8). `continueFrom` carries on from where an earlier search stopped. */
  | { action: 'search'; walkKey: string; query: string; continueFrom?: string }
  /** Stops the page and the search in flight, or only the one `only` names. */
  | { action: 'cancel'; only?: 'page' | 'search' };

/** Around one hit in a report's text: bounded, whitespace collapsed, cut with an ellipsis. */
export interface WorkshopReportSnippet {
  before: string;
  hit: string;
  after: string;
}

export interface WorkshopReportSearchCoverage {
  /** Files whose reports this search, with the searches it continues, has read through. */
  filesSearched: number;
  filesListed: number;
  /** Reports this answer read. */
  reportsSearched: number;
  /** Reports that changed since the walk sent them, or no longer read: counted, never named. */
  changed: number;
  /** Why it stopped before the listing's end, when it did. */
  stopped?: 'reports' | 'bytes';
}

export type WorkshopReportBrowserRequestPayload = WorkshopReportBrowserAction & { requestId: string };

export interface WorkshopReportBrowserRequestMessage extends MessageEnvelope<WorkshopReportBrowserRequestPayload> {
  type: MessageType.WORKSHOP_REPORT_BROWSER_REQUEST;
}

export type WorkshopReportBrowserResult =
  | {
    kind: 'page';
    walkKey: string;
    /** The files this page read; a later page adds files, never repeats one. */
    files: WorkshopReportFile[];
    /** Coverage after this page, for the whole walk. */
    coverage: WorkshopReportCoverage;
    durability: 'project' | 'session';
    sessionReason?: WorkshopReportSessionReason;
    /** Automatic saving is off (D4b), so only a batch's Run adds reports. */
    savingOff?: true;
  }
  | {
    kind: 'open';
    walkKey: string;
    row: WorkshopReportRow;
    markdown: string;
    /** The walk's newest current report of the same tool on the same file, for an earlier version's sheet. */
    currentId?: string;
  }
  | {
    kind: 'search';
    walkKey: string;
    /** Matching reports, newest first within each file, at most `snippetsPerReport` snippets each. */
    matches: Array<{ id: string; snippets: WorkshopReportSnippet[] }>;
    /** Rows (and their files) for matches in files the tab hasn't paged in; merged by key and id. */
    files: WorkshopReportFile[];
    coverage: WorkshopReportSearchCoverage;
    /** Present when it stopped short: Search further sends it back. */
    continueFrom?: string;
  }
  | { kind: 'deleted'; walkKey: string; id: string }
  | { kind: 'opened'; walkKey: string; fileKey: string }
  | { kind: 'file-unavailable'; walkKey: string; fileKey: string; reason: WorkshopReportFileUnavailable }
  | { kind: 'record-changed'; walkKey: string; id: string; action: 'open' | 'delete' }
  /** The walk is gone (a workspace change, a newer walk, an unknown key): start a new one. */
  | { kind: 'expired' }
  | { kind: 'failed' };

export type WorkshopReportBrowserReply =
  | (WorkshopReportBrowserResult & { requestId: string })
  /** Not correlated. `workspace` expires the walk; the others leave it as read and offer Refresh. */
  | { kind: 'saving'; off: boolean }
  | { kind: 'refresh'; reason: 'workspace' | 'saved' | 'deleted-elsewhere' };

export interface WorkshopReportBrowserReplyMessage extends MessageEnvelope<WorkshopReportBrowserReply> {
  type: MessageType.WORKSHOP_REPORT_BROWSER_REPLY;
}
