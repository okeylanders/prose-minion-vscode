/**
 * The Reactions tab's rows (ADR 2026-12-04 D10): every reacted message of a
 * room, the open room's or a saved session's, in thread order. Pure.
 *
 * - **A row is one message, or one part of a split reply** (R3). A reaction
 *   naming a part joins that part's row; a reaction on a split reply that
 *   names no part (drawn before parts existed) is a "whole reply" row.
 * - **Personas' reactions count** (R2), each named by who made it, by the
 *   room's own rule (`workshopReactionLabel`).
 * - **The message is the turn preview's own copy** (`workshopTurnPreview`):
 *   nothing host-private. A turn the transcript omits has no row.
 * - **Reaction ids come from the store**, already checked against the
 *   registry by the session codec: never a glyph.
 */

import type {
  WorkshopPersonaId,
  WorkshopReactedMessage,
  WorkshopReactedMessageReaction,
  WorkshopTurn,
  WorkshopTurnReaction
} from '@messages';
import { isWorkshopPersonaId } from '@shared/constants/workshopPersonas';
import { workshopReplyParts } from '@/utils/workshopReplyParts';
import { workshopReactionLabel } from '@/application/services/workshop/session/WorkshopReactionLedger';
import { workshopTurnPreview } from '@/application/services/workshop/transcript/WorkshopTurnPreview';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSavedScreenRows } from '@/application/services/workshop/savedScreens/WorkshopSavedScreenPager';

export function workshopReactedMessages(
  turns: readonly Readonly<WorkshopTurn>[],
  reactions: readonly WorkshopTurnReaction[],
  hostPersonaId: WorkshopPersonaId
): WorkshopReactedMessage[] {
  if (reactions.length === 0) {
    return [];
  }
  const byId = new Map(turns.map((turn) => [turn.id, turn]));
  const groups = new Map<string, { turn: Readonly<WorkshopTurn>; part?: number; reactions: WorkshopTurnReaction[] }>();
  for (const reaction of reactions) {
    const turn = byId.get(reaction.turnId);
    if (!turn) {
      continue;
    }
    const key = `${reaction.turnId}#${reaction.part ?? 'whole'}`;
    const group = groups.get(key) ?? { turn, ...(reaction.part !== undefined ? { part: reaction.part } : {}), reactions: [] };
    group.reactions.push(reaction);
    groups.set(key, group);
  }
  const order = new Map(turns.map((turn, index) => [turn.id, index]));
  const rows: WorkshopReactedMessage[] = [];
  for (const { turn, part, reactions: list } of groups.values()) {
    const message = workshopTurnPreview(turn as WorkshopTurn);
    if (!message) {
      continue;
    }
    const parts = workshopReplyParts(turn.content, turn.replyPartStarts);
    const split = parts.length > 1;
    const partText = part !== undefined && part < parts.length ? parts[part] : undefined;
    const ordered = [
      ...list.filter((reaction) => reaction.author.kind === 'writer'),
      ...list.filter((reaction) => reaction.author.kind !== 'writer')
    ];
    const drawn: WorkshopReactedMessageReaction[] = ordered.map((reaction) => ({
      reaction: reaction.reaction,
      author: { ...reaction.author },
      label: workshopReactionLabel(reaction, (id) => byId.get(id), hostPersonaId),
      createdAt: reaction.createdAt
    }));
    const identity = turn.participant === 'writer'
      ? undefined
      : turn.personaId && isWorkshopPersonaId(turn.personaId) ? turn.personaId : turn.toolId ? `tool:${turn.toolId}` : undefined;
    rows.push({
      turnId: turn.id,
      ...(part !== undefined ? { part } : {}),
      ...(split ? { partCount: parts.length } : {}),
      ...(split && part === undefined ? { wholeReply: true as const } : {}),
      speaker: message.speaker,
      ...(identity ? { identity } : {}),
      ...(partText !== undefined ? { text: partText } : {}),
      message,
      reactions: drawn,
      newestAt: Math.max(...list.map((reaction) => reaction.createdAt))
    });
  }
  return rows.sort((left, right) => (order.get(left.turnId)! - order.get(right.turnId)!) || ((left.part ?? -1) - (right.part ?? -1)));
}

export const WORKSHOP_REACTION_SCREEN_ROWS: WorkshopSavedScreenRows<WorkshopReactedMessage> = Object.freeze({
  screen: 'reaction',
  rowsOf: (session: WorkshopPersistedSessionV2) => workshopReactedMessages(
    session.workshop.turns,
    session.workshop.reactions ?? [],
    session.workshop.participants.host.personaId
  )
});
