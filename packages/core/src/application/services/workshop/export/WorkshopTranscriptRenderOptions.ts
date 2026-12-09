import type { WorkshopTranscriptReplyEntry } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { workshopReplyParts } from '@/utils/workshopReplyParts';
import type { WorkshopExportDiagram, WorkshopTurnReactionSummary } from '@messages';
import { workshopReaction, type WorkshopReactionId } from '@shared/constants/workshopReactions';
import type { WorkshopModelLabelLookup } from '@shared/workshop/workshopTurnModelLabel';

/** Writer-only decorations, kept out of the transcript consumed by session recall. */
export interface WorkshopExportReaction {
  reaction: WorkshopReactionId;
  glyph: string;
  author: string;
  part?: number;
}

export interface WorkshopTranscriptRenderOptions {
  /** A model's display name; the raw id when it names none. */
  modelLabel?: WorkshopModelLabelLookup;
  writerName?: string;
  replyPartStartsByTurn?: ReadonlyMap<string, readonly number[]>;
  reactionsByTurn?: ReadonlyMap<string, readonly WorkshopExportReaction[]>;
  /** Each ` ```mermaid ` source as the webview rendered it for this export (ADR 2026-12-09 D7); absent: none drawn. */
  diagrams?: ReadonlyMap<string, WorkshopExportDiagram>;
}

/** Cut the projected text only while rendering the writer's export. */
export function workshopTranscriptReplyParts(
  entry: WorkshopTranscriptReplyEntry,
  options: WorkshopTranscriptRenderOptions
): string[] {
  return workshopReplyParts(entry.content, options.replyPartStartsByTurn?.get(entry.turnId));
}

export function workshopTranscriptReactions(
  options: WorkshopTranscriptRenderOptions,
  turnId: string,
  part?: number
): readonly WorkshopExportReaction[] {
  return options.reactionsByTurn?.get(turnId)?.filter((item) => item.part === part) ?? [];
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
      author: summary.author.kind === 'writer' ? writerName ?? 'you' : summary.label,
      ...(summary.part !== undefined && { part: summary.part })
    });
    byTurn.set(summary.turnId, items);
  }
  return byTurn;
}
