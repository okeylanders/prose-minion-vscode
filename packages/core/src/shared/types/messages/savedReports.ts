import type { InferenceCostView } from '@shared/utils/inferenceCost';
/**
 * The Assistant asks about a source once. Further requests carry only a host binding and row identity.
 * `excerptUri` is the file the sidebar remembers for its excerpt. It is a claim, read only when the host no longer
 * knows `excerptRef` (a restart clears its references), and the host checks it as it checks any source.
 */
import type { MessageEnvelope, MessageType } from './base';
import type { WorkshopToolId } from './workshop/participants';

export const SAVED_REPORT_PAGE_SIZE = 20;

export type SavedReportsAction =
  | { action: 'source'; excerptRef?: string | null; excerptUri?: string }
  /** Shows the automatic-saving setting in the host's settings. No reply: a change arrives as `saving`. */
  | { action: 'open-setting' }
  | { action: 'list'; sourceKey: string; all: boolean; page: number }
  | { action: 'open' | 'delete'; sourceKey: string; id: string; revision: string };

export interface SavedReportsRequestMessage extends MessageEnvelope<SavedReportsAction & { requestId: string }> {
  type: MessageType.SAVED_REPORTS_REQUEST;
}

export interface SavedReportRow {
  id: string;
  revision: string;
  toolId: WorkshopToolId;
  origin: 'assistant' | 'workshop' | 'batch';
  createdAt: string;
  model: string;
  selection?: { startLine: number; endLine: number };
  costUsd?: number;
  /** The report's cost in the one cost helper's words (#88): derived on the host, never stored. */
  cost?: InferenceCostView;
  standing: 'current' | 'earlier' | 'unsaved' | 'unavailable';
}

export interface SavedReportsSource {
  sourceKey: string;
  displayPath: string;
  total: number;
  durability: 'project' | 'session';
  sessionReason?: 'remote' | 'volume' | 'linked' | 'provider' | 'folders';
  /** Whether a finished analysis is saved without asking (`proseMinion.reports.saveAutomatically`). */
  savesAutomatically: boolean;
}

export interface SavedReportsPage extends SavedReportsSource {
  all: boolean;
  page: number;
  pages: number;
  matching: number;
  unreadable: number;
  recoveryNeeded: number;
  entries: SavedReportRow[];
}

export type SavedReportsResult =
  /** `lastSave`: how the last save on this file went while it was being looked up, when one landed then. */
  | ({ kind: 'source'; lastSave?: 'saved' | 'save-failed' } & SavedReportsSource)
  | ({ kind: 'list' } & SavedReportsPage)
  | { kind: 'open'; sourceKey: string; entry: SavedReportRow; markdown: string }
  | { kind: 'deleted'; sourceKey: string }
  | { kind: 'changed' }
  | { kind: 'record-changed'; sourceKey: string; action: 'open' | 'delete' }
  | { kind: 'unavailable' | 'failed' };

export type SavedReportsReply =
  | { kind: 'refresh'; reason: 'source-changed' | 'saved' | 'save-failed' | 'deleted'; sourceKey?: string }
  | { kind: 'saving'; savesAutomatically: boolean }
  | (SavedReportsResult & { requestId: string });

export interface SavedReportsReplyMessage extends MessageEnvelope<SavedReportsReply> {
  type: MessageType.SAVED_REPORTS_REPLY;
}
