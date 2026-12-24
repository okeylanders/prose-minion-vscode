import type { WorkshopTurn } from '@messages';

/**
 * A turn whose words are the host's, not its participant's (`noMessage`; ADR
 * 2026-07-10, addendum 2026-12-22b T9), as anyone else in the room reads it:
 * the host says the participant sent nothing, and quotes nothing as theirs.
 */
export function workshopNoMessageRoomLine(turn: Pick<WorkshopTurn, 'artifact'>, speaker: string): string {
  return turn.artifact === 'tool_report' ? `${speaker} returned no report.` : `${speaker} sent no reply here.`;
}
