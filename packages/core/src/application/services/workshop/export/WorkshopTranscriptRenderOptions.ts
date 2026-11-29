import type { WorkshopTurnReactionSummary } from '@messages';
import { workshopReaction, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import type { WorkshopModelLabelLookup } from '@shared/workshop/workshopTurnModelLabel';

/** Writer-only decorations, kept out of the transcript consumed by session recall. */
export interface WorkshopExportReaction {
  reaction: WorkshopReactionId;
  glyph: string;
  author: string;
}

export interface WorkshopTranscriptRenderOptions {
  /** A model's display name; the raw id when it names none. */
  modelLabel?: WorkshopModelLabelLookup;
  writerName?: string;
  reactionsByTurn?: ReadonlyMap<string, readonly WorkshopExportReaction[]>;
}

/** Apply current writer and historical persona labels to the visible reactions on each turn. */
export function workshopExportReactionsByTurn(
  summaries: readonly WorkshopTurnReactionSummary[],
  writerName: string | undefined
): ReadonlyMap<string, readonly WorkshopExportReaction[]> {
  const byTurn = new Map<string, WorkshopExportReaction[]>();
  for (const summary of summaries) {
    const items = byTurn.get(summary.turnId) ?? [];
    items.push({
      reaction: summary.reaction,
      glyph: workshopReaction(summary.reaction).glyph,
      author: summary.author.kind === 'writer' ? writerName ?? 'you' : summary.label
    });
    byTurn.set(summary.turnId, items);
  }
  return byTurn;
}
