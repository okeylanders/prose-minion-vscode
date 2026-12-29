/**
 * Why a finished analysis has no saved report, in the writer's words (ADR 2026-12-15 D4b). The sidebar and the
 * Workshop show the same line beside the result. The keys are also closed reasons in the log, which adds
 * the two the writer isn't told: text with no file, and automatic saving being off.
 */
export const REPORT_NOT_SAVED_WORDS = {
  'source-unavailable': 'its file couldn’t be checked',
  'text-mismatch': 'the text isn’t an exact copy of what’s in the file now',
  'excerpt-cut': 'the excerpt was cut to fit, so it isn’t the whole file',
  'result-incomplete': 'the analysis stopped before the end',
  'save-failed': 'it couldn’t be written. The result is still here'
} as const;

export type ReportNotSavedReason = keyof typeof REPORT_NOT_SAVED_WORDS;

export function isReportNotSavedReason(value: unknown): value is ReportNotSavedReason {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(REPORT_NOT_SAVED_WORDS, value);
}

export function reportNotSavedLine(reason: ReportNotSavedReason): string {
  return `Report not saved: ${REPORT_NOT_SAVED_WORDS[reason]}.`;
}
