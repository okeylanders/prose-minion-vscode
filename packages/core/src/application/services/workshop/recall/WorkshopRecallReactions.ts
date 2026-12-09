/**
 * Reactions as session recall sees them (ADR 2026-12-04 D11, amending ADR
 * 2026-11-07 D7): one shape for a saved session's and the open room's, built
 * from a ledger and its stored reactions by the same rule. `transcript.reactions`
 * is the one door a persona reads them through; the shared transcript
 * projection still leaves reactions out.
 *
 * - **One row per reacted message, or per part of a split reply** (R3), as
 *   the writer's Reactions tab draws them. A split reply's part-less reaction
 *   is a whole-reply row.
 * - **Field by field:** the reaction's id from the store (already checked
 *   against the registry by the session codec), who made it by kind and
 *   persona id, and when. Never a glyph, a label a model wrote, or anything
 *   else the session holds.
 * - **The message is the turn as `projectWorkshopTranscriptTurn` shows it,**
 *   the rule reads and export use. A turn the transcript omits has no row.
 *
 * Pure: the caller supplies the turns, reactions and the room's host persona.
 */

import type { WorkshopPersonaId, WorkshopTurn, WorkshopTurnReaction } from '@messages';
import type { WorkshopReactionId } from '@shared/constants/workshopReactions';
import { workshopReplyParts } from '@/utils/workshopReplyParts';
import {
  projectWorkshopTranscriptTurn,
  type WorkshopTranscriptEntry
} from '@/application/services/workshop/transcript/WorkshopTranscript';
import {
  workshopRecallBookmarkSpeaker,
  type WorkshopRecallBookmarkSpeaker
} from '@/application/services/workshop/recall/WorkshopRecallBookmarks';

/** Who reacted: the writer, or a persona by its id. */
export type WorkshopRecallReactor =
  | { readonly kind: 'writer' }
  | { readonly kind: 'persona'; readonly personaId: WorkshopPersonaId };

export interface WorkshopRecallReaction {
  readonly reaction: WorkshopReactionId;
  readonly by: WorkshopRecallReactor;
  /** Epoch ms. */
  readonly createdAt: number;
}

export interface WorkshopRecallReactedMessage {
  readonly turnId: string;
  /** Zero-based part of a split reply the reactions name. */
  readonly part?: number;
  /** How many parts the reply is drawn in, when more than one. */
  readonly partCount?: number;
  /** A part-less reaction on a split reply. */
  readonly wholeReply?: true;
  /** The turn's 1-based ledger position: where it stands now. */
  readonly position: number;
  readonly speaker: WorkshopRecallBookmarkSpeaker;
  /** The part's own text, or the message's: what a row's snippet opens with. */
  readonly text: string;
  /** The turn as the thread shows it. */
  readonly entry: WorkshopTranscriptEntry;
  /** The writer's first, then the personas', each by when it was made. */
  readonly reactions: readonly WorkshopRecallReaction[];
  /** Epoch ms of the newest reaction. */
  readonly newestAt: number;
}

/** The reacted messages `turns` holds, in thread order. `turns` is the whole ledger in order. */
export function workshopRecallReactedMessages(
  turns: readonly WorkshopTurn[],
  reactions: readonly WorkshopTurnReaction[],
  hostPersonaId: WorkshopPersonaId
): WorkshopRecallReactedMessage[] {
  if (reactions.length === 0) {
    return [];
  }
  const positions = new Map(turns.map((turn, index) => [turn.id, index]));
  const groups = new Map<string, { index: number; part?: number; reactions: WorkshopTurnReaction[] }>();
  for (const reaction of reactions) {
    const index = positions.get(reaction.turnId);
    if (index === undefined) {
      continue;
    }
    const key = `${reaction.turnId}#${reaction.part ?? 'whole'}`;
    const group = groups.get(key) ?? { index, ...(reaction.part !== undefined ? { part: reaction.part } : {}), reactions: [] };
    group.reactions.push(reaction);
    groups.set(key, group);
  }
  const rows: WorkshopRecallReactedMessage[] = [];
  for (const { index, part, reactions: list } of groups.values()) {
    const turn = turns[index];
    const entry = projectWorkshopTranscriptTurn(turn);
    if (!entry) {
      continue;
    }
    const parts = workshopReplyParts(turn.content, turn.replyPartStarts);
    const split = parts.length > 1;
    const ordered = [...list].sort((left, right) =>
      Number(left.author.kind !== 'writer') - Number(right.author.kind !== 'writer') || left.createdAt - right.createdAt);
    rows.push({
      turnId: turn.id,
      ...(part !== undefined ? { part } : {}),
      ...(split ? { partCount: parts.length } : {}),
      ...(split && part === undefined ? { wholeReply: true as const } : {}),
      position: index + 1,
      speaker: workshopRecallBookmarkSpeaker(turn),
      text: part !== undefined && part < parts.length ? parts[part] : turn.content,
      entry,
      reactions: ordered.map((reaction) => ({ reaction: reaction.reaction, by: workshopRecallReactor(reaction, hostPersonaId), createdAt: reaction.createdAt })),
      newestAt: Math.max(...list.map((reaction) => reaction.createdAt))
    });
  }
  return rows.sort((left, right) => left.position - right.position || (left.part ?? -1) - (right.part ?? -1));
}

/** Who made a reaction, by the room's own identities: the host reacts as the room's host persona. */
export function workshopRecallReactor(reaction: WorkshopTurnReaction, hostPersonaId: WorkshopPersonaId): WorkshopRecallReactor {
  switch (reaction.author.kind) {
    case 'writer':
      return { kind: 'writer' };
    case 'host':
      return { kind: 'persona', personaId: hostPersonaId };
    case 'personaGuest':
      return { kind: 'persona', personaId: reaction.author.personaId };
    default: {
      const unreachable: never = reaction.author;
      return unreachable;
    }
  }
}
