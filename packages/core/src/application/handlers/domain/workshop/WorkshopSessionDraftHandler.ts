/**
 * The helper's draft of a session's name and topics (ADR 2026-12-04 D7;
 * ADR 2026-11-05 amendment D7): `WORKSHOP_SESSION_DRAFT_REQUEST`, answered
 * by `WORKSHOP_SESSION_DRAFT_RESULT` with the request's id. It writes no
 * file, so it is direct, not behind the room's gate.
 *
 * - **Ids only.** The host reads the open room's ledger, or a saved session
 *   through the coordinator's read-only port; the webview sends no text.
 * - **When.** An opening (`open`) drafts only an unnamed room with an
 *   exchange, and only while `proseMinion.workshop.helperDrafts` is on; a
 *   press drafts with it off (design Q6), a named room included.
 * - **The room it was asked in.** Its revision is read before anything is
 *   awaited and again before the answer lands; a room replaced meanwhile is
 *   refused.
 * - **Code builds the name** from the excerpt's file name, the draft's
 *   middle and the room's start date (`workshopSessionName`). A draft whose
 *   middle could not be used answers with its topics and no name.
 * - **The open room keeps its draft** by the machine rule (the coordinator's
 *   `acceptMachineTopics`); a saved session's row only has it offered.
 * - **One draft serves the room as it stands.** An opening answers from the
 *   last draft while the room's revision and ledger length are the same. A
 *   draft with no name is not reused.
 * - **One call at a time.** A newer request, `WORKSHOP_SESSION_DRAFT_CANCEL`
 *   and disposal abort the call in flight; a stopped call answers nothing
 *   and lands nothing (design Q4).
 * - **Logs** carry ids, outcomes and counts, never the name, the topics or
 *   a turn's text.
 */

import type { MessageRouter } from '@handlers/MessageRouter';
import type { MessageTransport } from '@handlers/MessageHandlerContracts';
import type { HelperRunResult } from '@services/helper/HelperAgentService';
import type { SessionDraft, SessionDraftInput } from '@services/helper/tasks/SessionDraftTask';
import type { WorkshopPersistedSessionV2 } from '@/application/services/workshop/WorkshopPersistedSession';
import type { WorkshopSessionStateV1 } from '@/application/services/workshop/WorkshopSessionStateV1';
import type { LogSink } from '@/platform';
import {
  workshopHelperDraftsEnabled,
  type WorkshopHelperDraftsSettings
} from '@/application/services/workshop/WorkshopHelperDraftsSetting';
import {
  MessageType,
  type WorkshopExcerptSource,
  type WorkshopExcerptSourceSnapshot,
  type WorkshopRoomStart,
  type WorkshopSessionDraftCancelMessage,
  type WorkshopSessionDraftOutcome,
  type WorkshopSessionDraftRequestMessage,
  type WorkshopSessionDraftResultMessage,
  type WorkshopSessionDraftResultPayload,
  type WorkshopSessionScope,
  type WorkshopSessionTopics,
  type WorkshopTodoStatus,
  type WorkshopTurn
} from '@messages';
import { workshopSessionChanges, workshopSessionChangesLines } from '@shared/utils/workshopSessionChanges';
import { workshopSessionExcerptName, workshopSessionName } from '@shared/utils/workshopSessionName';
import { workshopSessionDraftStatus } from '@shared/utils/workshopSessionDraft';
import { workshopSessionDraftInput } from '@/application/services/workshop/sessionDraft/WorkshopSessionDraftInput';

export interface WorkshopSessionDraftHelper {
  run(task: 'session-draft', input: SessionDraftInput, options?: { signal?: AbortSignal }): Promise<HelperRunResult<SessionDraft>>;
}

/** The facts a draft reads about a room, open or saved. */
export interface WorkshopSessionDraftRoomFacts {
  readonly turns: readonly WorkshopTurn[];
  readonly todos: readonly { readonly status: WorkshopTodoStatus; readonly createdAt: number }[];
  readonly scope: WorkshopSessionScope;
  readonly excerptSource?: WorkshopExcerptSourceSnapshot;
  readonly start: WorkshopRoomStart;
}

/** The open room, as this route reads it. */
export interface WorkshopSessionDraftRoom {
  readRoomRevision(): number;
  facts(): WorkshopSessionDraftRoomFacts;
  /** The open room's named session, when it has one. */
  namedSessionId(): string | undefined;
}

/** The coordinator's part: the open room's draft kept by the machine rule, a saved one offered, a saved file read. */
export interface WorkshopSessionDraftSessions {
  acceptMachineTopics(topics: WorkshopSessionTopics & { by: 'helper' }): 'landed' | 'offered';
  offerSavedTopics(sessionId: string, topics: WorkshopSessionTopics): void;
  readNamedForDraft(sessionId: string): Promise<WorkshopPersistedSessionV2 | undefined>;
}

export interface WorkshopSessionDraftPorts {
  readonly helper: WorkshopSessionDraftHelper;
  readonly settings: WorkshopHelperDraftsSettings;
  readonly now?: () => Date;
}

const LOG = '[WorkshopSessionDraftHandler]';
const ID_CHARACTERS = 256;

function idOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= ID_CHARACTERS ? value : undefined;
}

/** A room's facts from its committed state and start: the open room's, or a saved file's. */
export function workshopSessionDraftFactsOfState(
  state: Pick<WorkshopSessionStateV1, 'turns' | 'todos' | 'scope' | 'excerpt'>,
  start: WorkshopRoomStart
): WorkshopSessionDraftRoomFacts {
  const source = state.excerpt?.source;
  return {
    turns: state.turns,
    todos: state.todos,
    scope: state.scope ?? null,
    ...(source ? { excerptSource: workshopSessionDraftNameSource(source) } : {}),
    start
  } as WorkshopSessionDraftRoomFacts;
}

/**
 * The display-safe part of an excerpt's source the name reads: a file's or a
 * verified editor selection's workspace-relative path, as the default name
 * reads it (PR #404 review P2). The selection's document URI stays behind.
 */
function workshopSessionDraftNameSource(source: WorkshopExcerptSource | WorkshopExcerptSourceSnapshot): WorkshopExcerptSourceSnapshot {
  return source.kind === 'manual' ? { kind: 'manual' } : { kind: source.kind, relativePath: source.relativePath };
}

/** A saved session's facts, read from its file. */
export function workshopSessionDraftFactsOf(session: WorkshopPersistedSessionV2): WorkshopSessionDraftRoomFacts {
  return workshopSessionDraftFactsOfState(session.workshop, {
    startedAt: Date.parse(session.temporal.startedAt),
    timezone: session.temporal.timezone
  });
}

export class WorkshopSessionDraftHandler {
  private inFlight?: { readonly requestId: string; readonly controller: AbortController };
  private last?: { readonly revision: number; readonly turns: number; readonly result: WorkshopSessionDraftResultPayload };

  constructor(
    private readonly ports: WorkshopSessionDraftPorts,
    private readonly room: WorkshopSessionDraftRoom,
    private readonly sessions: WorkshopSessionDraftSessions,
    private readonly postMessage: MessageTransport,
    private readonly outputChannel: LogSink
  ) {}

  registerRoutes(router: MessageRouter): void {
    router.register(MessageType.WORKSHOP_SESSION_DRAFT_REQUEST, this.handleRequest.bind(this));
    router.register(MessageType.WORKSHOP_SESSION_DRAFT_CANCEL, this.handleCancel.bind(this));
  }

  dispose(): void {
    this.inFlight?.controller.abort();
    this.inFlight = undefined;
  }

  async handleCancel(message: WorkshopSessionDraftCancelMessage): Promise<void> {
    const requestId = idOf(message.payload?.requestId);
    if (requestId !== undefined && this.inFlight?.requestId === requestId) {
      this.log(`request ${requestId} cancelled`);
      this.inFlight.controller.abort();
      this.inFlight = undefined;
    }
  }

  async handleRequest(message: WorkshopSessionDraftRequestMessage): Promise<void> {
    // Before anything is awaited: the room this request belongs to.
    const revision = this.room.readRoomRevision();
    const payload = message.payload;
    const requestId = idOf(payload?.requestId);
    if (!requestId) {
      this.log('request refused reason=malformed');
      return;
    }
    const trigger = payload.trigger;
    const sessionId = payload.sessionId === undefined ? undefined : idOf(payload.sessionId);
    if ((trigger !== 'open' && trigger !== 'press') || (payload.sessionId !== undefined && (!sessionId || trigger !== 'press'))
      || (payload.roomRevision !== undefined && typeof payload.roomRevision !== 'number')) {
      this.answer({ requestId, outcome: 'refused' }, 'malformed');
      return;
    }
    if (sessionId === undefined && payload.roomRevision !== undefined && payload.roomRevision !== revision) {
      this.answer({ requestId, outcome: 'refused' }, 'room-changed');
      return;
    }
    if (trigger === 'open' && !workshopHelperDraftsEnabled(this.ports.settings)) {
      this.answer({ requestId, outcome: 'off' });
      return;
    }
    if (sessionId === undefined && trigger === 'open' && this.room.namedSessionId() !== undefined) {
      this.answer({ requestId, outcome: 'named' });
      return;
    }
    this.inFlight?.controller.abort();
    const controller = new AbortController();
    const owner = { requestId, controller };
    this.inFlight = owner;
    try {
      const facts = sessionId === undefined ? this.room.facts() : await this.savedFacts(sessionId);
      if (controller.signal.aborted) {
        return;
      }
      if (!facts) {
        this.answer({ requestId, outcome: 'refused' }, 'session-unreadable');
        return;
      }
      const status = workshopSessionDraftStatus(facts.turns);
      if (status !== 'ready') {
        this.answer({ requestId, outcome: 'nothing-to-draft', reason: status });
        return;
      }
      const cached = this.last;
      if (sessionId === undefined && trigger === 'open' && cached && cached.revision === revision && cached.turns === facts.turns.length) {
        this.answer({ ...cached.result, requestId }, 'reused');
        return;
      }
      const changes = workshopSessionChangesLines(workshopSessionChanges({ ...facts, startedAt: facts.start.startedAt })).map((line) => line.text);
      const input = workshopSessionDraftInput(facts.turns, changes);
      const result = await this.ports.helper.run('session-draft', input, { signal: controller.signal });
      if (controller.signal.aborted) {
        this.log(`request ${requestId} stopped`);
        return;
      }
      if (sessionId === undefined && this.room.readRoomRevision() !== revision) {
        this.answer({ requestId, outcome: 'refused' }, 'room-changed');
        return;
      }
      if (result.kind !== 'drafted') {
        this.answer({ requestId, outcome: 'failed' }, result.kind === 'rejected' ? result.fault : result.kind === 'failed' ? result.reason : result.kind);
        return;
      }
      const topics: WorkshopSessionTopics & { by: 'helper' } = {
        text: result.value.topics,
        by: 'helper',
        turnCount: facts.turns.length,
        writtenAt: (this.ports.now?.() ?? new Date()).toISOString()
      };
      const { nameSummary, nameFault } = result.value;
      const name = nameSummary === undefined ? undefined : workshopSessionName({
        excerptName: workshopSessionExcerptName(facts.scope, facts.excerptSource),
        middle: nameSummary,
        startedAt: facts.start.startedAt,
        timeZone: facts.start.timezone
      });
      const drafted: WorkshopSessionDraftResultPayload = { requestId, outcome: 'drafted', ...(name === undefined ? {} : { name }), topics };
      const counts = `messages=${input.messages.length}${nameFault ? `; name left out: ${nameFault}` : ''}`;
      if (sessionId === undefined) {
        const landing = this.sessions.acceptMachineTopics(topics);
        // A draft with no name is not kept, so the next opening asks for one again. It also ends an earlier draft's
        // turn: reusing that would put older topics over these.
        this.last = name === undefined ? undefined
          : { revision: this.room.readRoomRevision(), turns: facts.turns.length, result: drafted };
        this.answer(drafted, `topics ${landing}; ${counts}`);
      } else {
        this.sessions.offerSavedTopics(sessionId, topics);
        this.answer(drafted, `saved session; ${counts}`);
      }
    } catch (error) {
      this.log(`request ${requestId} failed: ${error instanceof Error ? error.name : 'error'}`);
      if (!controller.signal.aborted) {
        this.answer({ requestId, outcome: 'failed' });
      }
    } finally {
      if (this.inFlight === owner) {
        this.inFlight = undefined;
      }
    }
  }

  private async savedFacts(sessionId: string): Promise<WorkshopSessionDraftRoomFacts | undefined> {
    try {
      const session = await this.sessions.readNamedForDraft(sessionId);
      return session ? workshopSessionDraftFactsOf(session) : undefined;
    } catch {
      return undefined;
    }
  }

  private answer(payload: WorkshopSessionDraftResultPayload, detail?: string): void {
    this.log(`request ${payload.requestId} ${payload.outcome as WorkshopSessionDraftOutcome}${detail ? ` (${detail})` : ''}`);
    const message: WorkshopSessionDraftResultMessage = {
      type: MessageType.WORKSHOP_SESSION_DRAFT_RESULT,
      source: 'extension.workshop',
      payload,
      timestamp: Date.now()
    };
    void this.postMessage(message);
  }

  private log(line: string): void {
    this.outputChannel.appendLine(`${LOG} ${line}`);
  }
}
