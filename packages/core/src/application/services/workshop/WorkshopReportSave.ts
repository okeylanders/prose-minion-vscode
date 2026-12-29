import type { AnalysisResult } from '@/domain/models/AnalysisResult';
import { reportNotSavedReason, type ReportAttempt, type SavedReports } from '@/application/services/savedReports/SavedReports';
import type { WorkshopSessionService } from './WorkshopSessionService';

/**
 * Saves a Workshop report its room has adopted, whoever asked for the run (ADR 2026-12-15 D4b).
 * A report that isn't saved says why on its own turn, and only in the room it was adopted in.
 */
export async function saveWorkshopReport({ reports, capture, analysis, session, roomRevision, turnId, sessionChanged }: {
  reports: Pick<SavedReports, 'completed'>;
  capture: ReportAttempt;
  analysis: AnalysisResult;
  session: Pick<WorkshopSessionService, 'recordReportNotSaved'>;
  roomRevision: number;
  turnId: string;
  sessionChanged: () => void;
}): Promise<void> {
  const reason = reportNotSavedReason(await reports.completed(capture, analysis));
  if (reason && session.recordReportNotSaved(roomRevision, turnId, reason)) { sessionChanged(); }
}
