import type { InferenceCostView } from '@shared/utils/inferenceCost';
/** The Assistant asks about a source once. Further requests carry only a host binding and row identity. */
import type { MessageEnvelope, MessageType } from './base';
import type { WorkshopToolId } from './workshop/participants';

export const SAVED_REPORT_PAGE_SIZE = 20;

export type SavedReportsAction =
  | { action: 'source'; excerptRef?: string | null }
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
  | ({ kind: 'source' } & SavedReportsSource)
  | ({ kind: 'list' } & SavedReportsPage)
  | { kind: 'open'; sourceKey: string; entry: SavedReportRow; markdown: string }
  | { kind: 'deleted'; sourceKey: string }
  | { kind: 'changed' }
  | { kind: 'record-changed'; sourceKey: string; action: 'open' | 'delete' }
  | { kind: 'unavailable' | 'failed' };

export type SavedReportsReply =
  | { kind: 'refresh'; reason: 'source-changed' | 'saved' | 'save-failed' | 'deleted'; sourceKey?: string }
  | (SavedReportsResult & { requestId: string });

export interface SavedReportsReplyMessage extends MessageEnvelope<SavedReportsReply> {
  type: MessageType.SAVED_REPORTS_REPLY;
}
