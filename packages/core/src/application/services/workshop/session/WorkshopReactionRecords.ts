/**
 * Reactions in the persisted session (ADR 2026-11-07 D2, D3).
 *
 * `reactions` is an optional, additive key, like `bookmarks`: a session
 * without it reads and writes exactly as before, and no `schemaVersion` bump.
 * When present, each entry is exact:
 * `{ turnId, part?, reaction, author, viaTurnId?, createdAt }`, with a known id, an
 * author of a known kind, `viaTurnId` present exactly when the author is a
 * persona, the identity `(turnId, part?, author, reaction)` used once, and at most
 * `PROMPT_BUDGETS.workshopReactions.perSession` entries.
 *
 * A reaction whose turn (or, for a persona's, whose carrying reply) is gone
 * is a development checkpoint's drift: checkpoint normalization drops it with
 * a named, logged normalization (ADR 2026-07-30), and strict validation
 * refuses it after.
 */

import type {
  WorkshopTurn,
  WorkshopTurnReaction,
  WorkshopTurnReactionAuthor
} from '@messages';
import { WORKSHOP_REPLY_SPLIT_SHAPE } from '@shared/constants/workshopReplyParts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { isWorkshopPersonaId } from '@shared/constants/workshopPersonas';
import {
  isWorkshopReactableTurn,
  isWorkshopReactionPartTarget,
  isWorkshopReactionId,
  workshopReactionAuthorKey
} from '@shared/constants/workshopReactions';
import {
  boundedArrayAt,
  exactObject,
  shapeError
} from '@/application/services/workshop/persistedValidation';

const PATH = 'Workshop session state.reactions';

/** A stable key for the reaction identity. */
export function workshopReactionKey(
  reaction: Pick<WorkshopTurnReaction, 'turnId' | 'part' | 'author' | 'reaction'>
): string {
  const target = `${reaction.turnId}\u0000${workshopReactionAuthorKey(reaction.author)}\u0000${reaction.reaction}`;
  return reaction.part === undefined ? target : `${target}\u0000${reaction.part}`;
}

/** The exact optional index in a standing reaction or a retained delivery. */
export function readWorkshopReactionPart(value: unknown, path: string, author: WorkshopTurnReactionAuthor): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (author.kind !== 'writer' || typeof value !== 'number' || !Number.isSafeInteger(value)
    || value < 0 || value >= WORKSHOP_REPLY_SPLIT_SHAPE.maxParts) {
    shapeError(path, 'a valid split-reply index on a writer reaction');
  }
  return value;
}

/** Strict structure of a reaction's author; the delivery records read it too. */
export function assertWorkshopReactionAuthorShape(value: unknown, path: string): WorkshopTurnReactionAuthor {
  const author = exactObject(value, path, ['kind'], ['personaId']);
  if (author.kind === 'writer' || author.kind === 'host') {
    if (author.personaId !== undefined) {
      shapeError(`${path}.personaId`, 'absent for the writer or the host');
    }
    return { kind: author.kind };
  }
  if (author.kind !== 'personaGuest') {
    shapeError(`${path}.kind`, 'writer, host, or personaGuest');
  }
  if (!isWorkshopPersonaId(author.personaId)) {
    shapeError(`${path}.personaId`, 'a known Workshop persona id');
  }
  return { kind: 'personaGuest', personaId: author.personaId };
}

/** Strict structure of `reactions`: entries, keys, types, bound and uniqueness. */
export function assertWorkshopReactionsShape(value: unknown): void {
  boundedArrayAt(value, PATH, 0, PROMPT_BUDGETS.workshopReactions.perSession, 'reactions');
  const keys = new Set<string>();
  const carriers = new Set<string>();
  value.forEach((item, index) => {
    const path = `${PATH}[${index}]`;
    const entry = exactObject(item, path, ['turnId', 'reaction', 'author', 'createdAt'], ['viaTurnId', 'part']);
    if (typeof entry.turnId !== 'string' || entry.turnId.length === 0) {
      shapeError(`${path}.turnId`, 'non-empty string');
    }
    if (!isWorkshopReactionId(entry.reaction)) {
      shapeError(`${path}.reaction`, 'a known Workshop reaction id');
    }
    const author = assertWorkshopReactionAuthorShape(entry.author, `${path}.author`);
    if (author.kind === 'writer') {
      if (entry.viaTurnId !== undefined) {
        shapeError(`${path}.viaTurnId`, 'absent on the writer\'s reaction');
      }
    } else if (typeof entry.viaTurnId !== 'string' || entry.viaTurnId.length === 0) {
      shapeError(`${path}.viaTurnId`, 'the non-empty id of the reply that carried a persona\'s reaction');
    }
    if (!Number.isSafeInteger(entry.createdAt) || (entry.createdAt as number) < 0) {
      shapeError(`${path}.createdAt`, 'non-negative safe integer');
    }
    const part = readWorkshopReactionPart(entry.part, `${path}.part`, author);
    const key = workshopReactionKey({ turnId: entry.turnId, part, author, reaction: entry.reaction });
    if (keys.has(key)) {
      shapeError(path, 'a reaction no other entry already gives (turn, part, author and reaction)');
    }
    keys.add(key);
    // A persona reacts at most once per reply (ADR 2026-11-07 D5).
    if (author.kind !== 'writer') {
      if (carriers.has(entry.viaTurnId as string)) {
        shapeError(`${path}.viaTurnId`, 'a reply no other persona reaction names (one reaction per reply)');
      }
      carriers.add(entry.viaTurnId as string);
    }
  });
}

/**
 * Strict structure of a turn's `noMessage` (PR #247 M1): exactly `true`, on
 * a host or guest reply (a message or a synthesis) or a tool's own turn (its
 * report or a direct reply; ADR 2026-07-10, addendum 2026-12-22b T9), never
 * beside `reactionOnly`.
 */
export function assertWorkshopNoMessageShape(
  value: unknown,
  path: string,
  turn: { readonly role?: unknown; readonly participant?: unknown; readonly artifact?: unknown; readonly capability?: unknown; readonly reactionOnly?: unknown }
): void {
  if (value !== true) {
    shapeError(path, 'true');
  }
  const persona = (turn.participant === 'host' || turn.participant === 'guest')
    && (turn.artifact === 'persona_message' || turn.artifact === 'persona_synthesis');
  const tool = turn.participant === 'tool' && (turn.artifact === 'tool_report' || turn.artifact === 'direct_tool_response');
  if (turn.role !== 'assistant' || (!persona && !tool) || turn.capability !== undefined) {
    shapeError(path, 'a mark on a persona or tool reply');
  }
  if (turn.reactionOnly !== undefined) {
    shapeError(path, 'absent beside reactionOnly');
  }
}

/**
 * Strict structure of a turn's `reactionOnly` (ADR 2026-11-07 R1): a known
 * id, on a host or guest reply to the room. The reaction it names may since
 * have been hidden (Q6), so nothing requires it still to stand.
 */
export function assertWorkshopReactionOnlyShape(
  value: unknown,
  path: string,
  turn: { readonly role?: unknown; readonly participant?: unknown; readonly artifact?: unknown; readonly capability?: unknown }
): void {
  if (turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest')
    || turn.artifact !== 'persona_message' || turn.capability !== undefined) {
    shapeError(path, 'a mark on a persona reply');
  }
  if (!isWorkshopReactionId(value)) {
    shapeError(path, 'a known Workshop reaction id');
  }
}

/** Whether a reaction's turns (its target and, for a persona's, its carrying reply) are all in `turnIds`. */
const standsIn = (reaction: WorkshopTurnReaction, turnIds: ReadonlySet<string>): boolean =>
  turnIds.has(reaction.turnId)
  && (reaction.viaTurnId === undefined || turnIds.has(reaction.viaTurnId));

/** Reactions whose turn, or carrying reply, is not in the ledger. */
export function danglingWorkshopReactions(
  reactions: readonly WorkshopTurnReaction[] | undefined,
  turns: readonly Pick<WorkshopTurn, 'id'>[]
): WorkshopTurnReaction[] {
  if (!reactions || reactions.length === 0) {
    return [];
  }
  const turnIds = new Set(turns.map((turn) => turn.id));
  return reactions.filter((reaction) => !standsIn(reaction, turnIds));
}

/**
 * The reactions that survive in a room of `turnIds`, or undefined when none
 * do, so a room without them writes no key (ADR 2026-11-07 D3). An entry
 * stays when its turn is kept and, for a persona's, its carrying reply too:
 * a persona's reaction goes with the reply that made it, even when the
 * writer message it sits on survives. Used by the checkpoint normalization
 * and by the rewind transform, the one code that cuts a room.
 */
export function workshopReactionsWithin(
  reactions: readonly WorkshopTurnReaction[] | undefined,
  turnIds: ReadonlySet<string>
): WorkshopTurnReaction[] | undefined {
  const kept = (reactions ?? []).filter((reaction) => standsIn(reaction, turnIds));
  return kept.length > 0 ? kept : undefined;
}

/** Whether `reply` is a reply by the persona `author` names, after the turn it reacts to. */
function carriesPersonaReaction(
  author: Exclude<WorkshopTurnReactionAuthor, { kind: 'writer' }>,
  reply: WorkshopTurn
): boolean {
  // A reply whose only reaction was dropped carries none (PR #247 M1).
  if (reply.role !== 'assistant' || reply.artifact !== 'persona_message' || reply.noMessage !== undefined) {
    return false;
  }
  return author.kind === 'host'
    ? reply.participant === 'host'
    : reply.participant === 'guest' && reply.personaId === author.personaId;
}

/** Whether `turn` is a writer room message: the kind of turn a persona's reply answers. */
const isWriterRoomMessage = (turn: WorkshopTurn): boolean =>
  turn.role === 'user' && turn.kind === 'message' && turn.participant === 'writer'
  && turn.artifact === 'persona_message';

/**
 * Whether the reply at `viaPosition` is the one that answers the writer
 * message at `position` for `author` (ADR 2026-11-07 D2, D5; PR #245 M1):
 * that persona's first reply after it, with no later writer room message
 * between them.
 */
function answersWriterMessage(
  author: Exclude<WorkshopTurnReactionAuthor, { kind: 'writer' }>,
  turns: readonly WorkshopTurn[],
  position: number,
  viaPosition: number
): boolean {
  if (viaPosition <= position || !carriesPersonaReaction(author, turns[viaPosition])) {
    return false;
  }
  for (let index = position + 1; index < viaPosition; index += 1) {
    if (isWriterRoomMessage(turns[index]) || carriesPersonaReaction(author, turns[index])) {
      return false;
    }
  }
  return true;
}

/**
 * Referential integrity: every reaction names a turn in the ledger that its
 * author may react to, and a persona's names the reply of that persona that
 * answers the writer message it is on. Raw checkpoint preflight skips the existence rules, because
 * normalization drops a dangling reaction; it never skips the others.
 */
export function assertWorkshopReactionIntegrity(
  reactions: readonly WorkshopTurnReaction[] | undefined,
  turns: readonly WorkshopTurn[],
  options: { allowDanglingTurns?: boolean } = {}
): void {
  const positions = new Map(turns.map((turn, index) => [turn.id, index]));
  // A delivery outlives a removed reaction. If its target is still here, the
  // recorded part must exist on that turn, even when no reaction stands now.
  for (const turn of turns) {
    for (const delivery of turn.reactionDelivery ?? []) {
      for (const seen of delivery.reactions) {
        if (seen.part === undefined) {
          continue;
        }
        const target = positions.get(seen.turnId);
        if (target !== undefined && !isWorkshopReactionPartTarget(seen.part, turns[target], seen.author)) {
          throw new Error('Persisted Workshop reactionDelivery.part must name an existing part of a split reply');
        }
      }
    }
  }
  for (const reaction of reactions ?? []) {
    const label = `Persisted Workshop reaction ${reaction.reaction} (${workshopReactionAuthorKey(reaction.author)})`;
    const position = positions.get(reaction.turnId);
    const viaPosition = reaction.viaTurnId === undefined ? undefined : positions.get(reaction.viaTurnId);
    if (position === undefined || (reaction.viaTurnId !== undefined && viaPosition === undefined)) {
      if (options.allowDanglingTurns === true) {
        continue;
      }
      throw new Error(`${label} references an unknown turn`);
    }
    if (reaction.part !== undefined && !isWorkshopReactionPartTarget(reaction.part, turns[position], reaction.author)) {
      throw new Error(`${label}.part must name an existing part of a split reply`);
    }
    if (!isWorkshopReactableTurn(turns[position], reaction.author)) {
      throw new Error(`${label} is on a turn its author cannot react to`);
    }
    if (reaction.author.kind !== 'writer' && (
      viaPosition === undefined
      || !answersWriterMessage(reaction.author, turns, position, viaPosition)
    )) {
      throw new Error(`${label} does not name its persona's reply to that message`);
    }
  }
}
