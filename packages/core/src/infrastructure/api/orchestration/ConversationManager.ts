/**
 * Conversation Manager - Application Layer
 * Manages multi-turn conversation state for AI tools
 */

import { LogSink } from '@/platform';
import { OpenRouterMessage } from '@providers/OpenRouterClient';
import { ContextBudgetSnapshot, ContextSourceEntry } from '@shared/types';
import { conversationCacheEstimate, conversationRoutingKey, type ConversationCacheEstimate } from './ConversationCacheMetadata';
import { randomUUID } from 'node:crypto';
import {
  assertArchivedContextSources,
  cloneStoredContextSource,
  ContextSourceReadIdentity,
  findContextSourceRead,
  projectContextSource,
  StoredContextSourceEntry
} from '@orchestration/ContextSourceRecord';
import {
  cloneContextTally, ConversationContextAccount, contextTallyFault, importableContextTally, StoredContextTallyEntry
} from '@orchestration/ContextTallyRecord';

/**
 * Thrown when a caller references a conversation id this manager no longer
 * holds — typically after a config change rebuilt the AI resources (each
 * rebuild gets a fresh manager) or an explicit delete. Multi-turn callers
 * (WorkshopRoomHandler) catch this by name to surface an honest "conversation
 * expired" message instead of silently cold-restarting.
 */
export class ConversationNotFoundError extends Error {
  constructor(conversationId: string) {
    super(`Conversation ${conversationId} not found`);
    this.name = 'ConversationNotFoundError';
  }
}

export interface ConversationContext {
  /** Provider affinity for this retained history, independent of the runtime lookup id. */
  routingKey: string;
  /** Available before the restored participant has its first new token measurement. */
  restoredCacheEstimate?: ConversationCacheEstimate;
  toolName: string;
  messages: OpenRouterMessage[];
  lastActivity: number;
  /** Pinned conversations survive clearOldConversations (multi-turn sessions). */
  pinned?: boolean;
  /** Provider-measured context after the latest atomically committed turn. */
  contextBudget?: ContextBudgetSnapshot;
  /**
   * Agent-fetched manifest rows committed beside contextBudget (Sprint 12
   * Phase 7): what this conversation is carrying. Same lifecycle — written
   * only after an atomic turn commit, cleared with reset/delete. Stored with
   * the host-private fingerprint; `getContextSources` projects it away.
   */
  contextSources?: StoredContextSourceEntry[];
  /** Each committed turn's opening-message tally (ADR 2026-11-18 D6), same lifecycle. */
  contextTally?: StoredContextTallyEntry[];
  /**
   * Monotonic mint for agent-fetched artifact ids (`art-N`, ADR 2026-07-18).
   * Never reused within a conversation — cancelled turns may skip numbers,
   * which keeps ids stable without densifying them.
   */
  nextArtifactNumber?: number;
}

/**
 * One entry in a between-run system-message replacement batch (ADR
 * 2026-07-20): the retained conversation to retarget and the fully assembled
 * system prompt it carries from the next run onward.
 */
export interface ConversationSystemMessageReplacement {
  conversationId: string;
  systemMessage: string;
}

/** Provider-neutral committed history stored without its replaceable system prompt. */
export interface ArchivedConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * One V1 retained conversation addressed by an application-owned logical key.
 * Runtime conversation ids and the leading system prompt are deliberately
 * absent: import mints a fresh id and receives a current rebuilt prompt.
 */
export interface ConversationArchiveEntryV1<K extends string = string> {
  key: K;
  /** Optional host-private V1 metadata. Older archives have none. */
  routingKey?: string;
  estimatedCacheExpiresAt?: number;
  cacheRequestModelId?: string;
  cacheRequestServiceTier?: ConversationCacheEstimate['cacheRequestServiceTier'];
  toolName: string;
  messages: ArchivedConversationMessage[];
  lastActivity: number;
  /** Host rows, fingerprint included: the archive is host-side storage. */
  contextSources: StoredContextSourceEntry[];
  nextArtifactNumber: number;
  /** Optional and additive (ADR 2026-11-18 D7): written only when entries exist. */
  contextTally?: StoredContextTallyEntry[];
}

/**
 * Committed retained-history lengths, measured in the same units the archive
 * persists: messages exclude the replaceable system prompt, and context
 * sources count manifest rows. Applications record these beside their own
 * ledger so a later cut can slice an archive to an exact committed prefix.
 */
export interface ConversationHistoryCounts {
  messageCount: number;
  contextSourceCount: number;
}

export interface ConversationExportTarget<K extends string = string> {
  key: K;
  conversationId: string;
}

export interface ConversationImportTarget<K extends string = string> {
  entry: ConversationArchiveEntryV1<K>;
  systemMessage: string;
}

export type ConversationImportOutcome<K extends string = string> =
  | { key: K; status: 'imported'; conversationId: string }
  | { key: K; status: 'degraded'; reason: string };

/**
 * Supersede identity for a manifest row: re-delivering the same canonical
 * resource (or same-kind/same-label item) supersedes its earlier row. The
 * earlier row stays as stale, dimmed history (Sprint 12 Phase 7), because the
 * history really does still carry that earlier delivery.
 */
const contextSourceKey = (entry: ContextSourceEntry): string =>
  `${entry.kind}${entry.origin}${entry.configuredResource
    ? `${entry.configuredResource.group}:${entry.configuredResource.path}`
    : `label:${entry.label}`}`;

/**
 * Recompute the supersede chain over committed manifest rows: the latest row
 * for each resource is live and every earlier one is stale. A history cut
 * keeps a prefix of the rows (ADR 2026-09-30), and a row superseded only
 * after the cut must become live again.
 */
export function withContextSourceSupersedeChain(
  sources: readonly StoredContextSourceEntry[]
): StoredContextSourceEntry[] {
  const latestIndexByKey = new Map<string, number>();
  sources.forEach((entry, index) => latestIndexByKey.set(contextSourceKey(entry), index));
  return sources.map((entry, index) => {
    const { stale: _stale, ...row } = cloneStoredContextSource(entry);
    return latestIndexByKey.get(contextSourceKey(entry)) === index
      ? row
      : { ...row, stale: true };
  });
}

export class ConversationManager {
  private conversations: Map<string, ConversationContext> = new Map();
  private nextId = 1;

  constructor(private readonly log?: LogSink) {}

  /**
   * Start a new conversation with a system message
   * @returns conversationId
   */
  startConversation(toolName: string, systemMessage: string): string {
    const conversationId = this.createConversationId(toolName);

    this.conversations.set(conversationId, {
      routingKey: randomUUID(),
      toolName,
      messages: [
        {
          role: 'system',
          content: systemMessage
        }
      ],
      lastActivity: Date.now()
    });

    return conversationId;
  }

  /**
   * Snapshot a coherent set of committed conversations. Any invalid target
   * rejects the whole export: callers must never persist a deceptively
   * partial room. The leading system entry is validated and excluded.
   */
  exportConversations<K extends string>(
    targets: readonly ConversationExportTarget<K>[]
  ): ConversationArchiveEntryV1<K>[] {
    const seenKeys = new Set<string>();
    const seenConversationIds = new Set<string>();
    return targets.map(({ key, conversationId }) => {
      if (!key.trim()) {
        throw new Error('Conversation export key cannot be blank');
      }
      if (seenKeys.has(key)) {
        throw new Error(`Duplicate conversation export key: ${key}`);
      }
      if (seenConversationIds.has(conversationId)) {
        throw new Error(`Conversation ${conversationId} appears more than once in export`);
      }
      seenKeys.add(key);
      seenConversationIds.add(conversationId);

      const conversation = this.conversations.get(conversationId);
      if (!conversation) {
        throw new ConversationNotFoundError(conversationId);
      }
      this.assertCommittedMessageShape(conversation.messages, `conversation ${conversationId}`);

      const cache = conversation.contextBudget ?? conversation.restoredCacheEstimate;
      return {
        key,
        routingKey: conversation.routingKey,
        ...conversationCacheEstimate(cache?.estimatedCacheExpiresAt, cache?.cacheRequestModelId, cache?.cacheRequestServiceTier),
        toolName: conversation.toolName,
        messages: conversation.messages.slice(1).map((message) => ({
          role: message.role as ArchivedConversationMessage['role'],
          content: message.content
        })),
        lastActivity: conversation.lastActivity,
        contextSources: cloneContextSources(conversation.contextSources ?? []),
        nextArtifactNumber: conversation.nextArtifactNumber ?? 0,
        ...(conversation.contextTally?.length ? { contextTally: cloneContextTally(conversation.contextTally) } : {})
      };
    });
  }

  /**
   * Restore every independently valid archive entry with a fresh runtime id.
   * Candidates are all validated before any valid entry is installed; one bad
   * participant degrades locally without poisoning its siblings.
   */
  importConversations<K extends string>(
    targets: readonly ConversationImportTarget<K>[]
  ): ConversationImportOutcome<K>[] {
    const duplicateKeys = duplicateValues(targets.map(({ entry }) => entry.key));
    const candidates: Array<{
      key: K;
      conversationId: string;
      context: ConversationContext;
    }> = [];
    const outcomes: ConversationImportOutcome<K>[] = [];

    for (const { entry, systemMessage } of targets) {
      try {
        if (duplicateKeys.has(entry.key)) {
          throw new Error(`Duplicate conversation import key: ${entry.key}`);
        }
        this.validateArchiveEntry(entry, systemMessage);
        const conversationId = this.createConversationId(entry.toolName);
        const key = conversationRoutingKey(entry.routingKey);
        const cache = key ? conversationCacheEstimate(entry.estimatedCacheExpiresAt, entry.cacheRequestModelId, entry.cacheRequestServiceTier) : undefined;
        candidates.push({
          key: entry.key,
          conversationId,
          context: {
            routingKey: key ?? randomUUID(),
            restoredCacheEstimate: cache,
            toolName: entry.toolName,
            messages: [
              { role: 'system', content: systemMessage },
              ...entry.messages.map((message) => ({ ...message }))
            ],
            lastActivity: entry.lastActivity,
            pinned: true,
            contextSources: cloneContextSources(entry.contextSources),
            nextArtifactNumber: entry.nextArtifactNumber,
            contextTally: importableContextTally(entry, this.log)
          }
        });
      } catch (error) {
        outcomes.push({
          key: entry.key,
          status: 'degraded',
          reason: error instanceof Error ? error.message : String(error)
        });
      }
    }

    for (const candidate of candidates) {
      this.conversations.set(candidate.conversationId, candidate.context);
      outcomes.push({
        key: candidate.key,
        status: 'imported',
        conversationId: candidate.conversationId
      });
    }

    const outcomeByKey = new Map(outcomes.map((outcome) => [outcome.key, outcome]));
    return targets.map(({ entry }) => outcomeByKey.get(entry.key) ?? {
      key: entry.key,
      status: 'degraded',
      reason: `Conversation ${entry.key} was not imported`
    });
  }

  /**
   * Add a message to an existing conversation
   */
  addMessage(conversationId: string, message: OpenRouterMessage): void {
    const conversation = this.conversations.get(conversationId);

    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }

    conversation.messages.push(message);
    conversation.lastActivity = Date.now();
  }

  /**
   * Commit one completed user turn atomically from the engine's working
   * transcript. No message from a cancelled or failed turn reaches history.
   */
  addMessages(conversationId: string, messages: readonly OpenRouterMessage[]): void {
    const conversation = this.conversations.get(conversationId);

    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }

    conversation.messages.push(...messages);
    conversation.lastActivity = Date.now();
  }

  /**
   * Get all messages for a conversation
   */
  getMessages(conversationId: string): OpenRouterMessage[] {
    const conversation = this.conversations.get(conversationId);

    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }

    return [...conversation.messages]; // Return copy to prevent external mutation
  }

  /**
   * Exempt a conversation from idle cleanup. A multi-turn session (Workshop)
   * outlives the 5-minute reaper window by design — the user is thinking, not
   * gone. Explicit deleteConversation always works regardless of pinning.
   */
  pinConversation(conversationId: string): void {
    const conversation = this.conversations.get(conversationId);

    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }

    conversation.pinned = true;
  }

  /**
   * True when the id names a conversation this manager currently holds.
   */
  hasConversation(conversationId: string): boolean {
    return this.conversations.has(conversationId);
  }

  /**
   * Reset a conversation (clear all messages except system)
   */
  resetConversation(conversationId: string): void {
    const conversation = this.conversations.get(conversationId);

    if (!conversation) {
      return; // No-op if conversation doesn't exist
    }

    // Keep only the system message (first message)
    conversation.routingKey = randomUUID();
    conversation.restoredCacheEstimate = undefined;
    conversation.messages = conversation.messages.slice(0, 1);
    conversation.contextBudget = undefined;
    conversation.contextSources = undefined;
    conversation.contextTally = undefined;
    conversation.lastActivity = Date.now();
  }

  /**
   * Replace each listed conversation's retained system message as one atomic
   * batch (ADR 2026-07-20). A mode change swaps the system prompt of the host
   * and every live persona guest between runs, so the complete batch is
   * validated before any conversation changes — a bad final entry leaves
   * every earlier entry's system message, history, and context snapshot
   * exactly as they were. An empty batch is a valid no-op.
   *
   * Application builds a new messages array around a new system entry rather
   * than mutating the old object, so copies handed out by getMessages keep
   * showing the content their turns actually ran against. contextBudget is
   * cleared because it was measured against the previous system prompt;
   * conversation ids, pinning, committed non-system history, and monotonic
   * artifact numbering all survive the swap.
   */
  replaceSystemMessages(replacements: readonly ConversationSystemMessageReplacement[]): void {
    const seen = new Set<string>();
    for (const { conversationId, systemMessage } of replacements) {
      if (seen.has(conversationId)) {
        throw new Error(`Duplicate conversation ${conversationId} in system-message replacement batch`);
      }
      seen.add(conversationId);
      const conversation = this.conversations.get(conversationId);
      if (!conversation) {
        throw new ConversationNotFoundError(conversationId);
      }
      if (!systemMessage.trim()) {
        throw new Error(`Blank replacement system message for conversation ${conversationId}`);
      }
      // The primitive only ever swaps a sole leading system entry. Any other
      // shape — missing, displaced, or duplicated system message — is
      // corrupted state this method fails closed on rather than silently
      // repairing into something no run has ever seen.
      const messages = conversation.messages;
      const holdsSoleLeadingSystemMessage =
        messages.length > 0 &&
        messages[0].role === 'system' &&
        !messages.some((message, index) => index > 0 && message.role === 'system');
      if (!holdsSoleLeadingSystemMessage) {
        throw new Error(`Conversation ${conversationId} does not hold a sole leading system message`);
      }
    }

    for (const { conversationId, systemMessage } of replacements) {
      const conversation = this.conversations.get(conversationId)!;
      conversation.messages = [
        { role: 'system', content: systemMessage },
        ...conversation.messages.slice(1)
      ];
      conversation.contextBudget = undefined;
      conversation.restoredCacheEstimate = undefined;
      conversation.lastActivity = Date.now();
    }
  }

  /**
   * Commit agent-fetched manifest rows for an atomically committed turn
   * (Sprint 12 Phase 7). A re-delivered canonical resource appends a new row
   * and marks its earlier row stale, so rows only ever grow and a retained-
   * history mark's row count slices to exactly what the history held (ADR
   * 2026-09-30). Callers commit only after history commits — a cancelled
   * turn never reaches this, so the prior manifest survives it.
   */
  appendContextSources(conversationId: string, entries: readonly StoredContextSourceEntry[]): void {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }
    conversation.contextSources ??= [];
    for (const entry of entries) {
      const key = contextSourceKey(entry);
      for (const existing of conversation.contextSources) {
        if (existing.stale !== true && contextSourceKey(existing) === key) {
          existing.stale = true;
        }
      }
      // A delivery is live when it lands; only a later delivery supersedes it.
      const { stale: _stale, ...stored } = cloneStoredContextSource(entry);
      conversation.contextSources.push(stored);
    }
  }

  /**
   * Store one committed turn's opening-message tally (ADR 2026-11-18 D6).
   * Never throws past a committed turn: a tally that does not fit the history
   * is logged and left out, and the answer says whether it was kept.
   */
  appendContextTally(conversationId: string, entry: StoredContextTallyEntry): boolean {
    const conversation = this.conversations.get(conversationId);
    const next = [...(conversation?.contextTally ?? []), entry];
    const fault = conversation ? contextTallyFault(next, conversation.messages.length - 1) : 'no conversation';
    if (!conversation || fault) {
      this.log?.appendLine(`[ConversationManager] Context tally for ${conversationId} left out: ${fault}`);
      return false;
    }
    conversation.contextTally = cloneContextTally(next);
    return true;
  }

  /** What the owner can account for in a conversation; host-side only (ADR 2026-11-18 D4, D6). */
  getContextAccount(conversationId: string | undefined): ConversationContextAccount | undefined {
    const conversation = conversationId ? this.conversations.get(conversationId) : undefined;
    if (!conversation || conversation.messages[0]?.role !== 'system') return undefined;
    return {
      systemMessage: conversation.messages[0].content,
      messageCount: conversation.messages.length - 1,
      tally: cloneContextTally(conversation.contextTally ?? [])
    };
  }

  /**
   * History lengths an archive of this conversation would carry right now.
   * Every turn commits atomically through addMessages, so held messages are
   * always committed; undefined names a conversation this manager lacks.
   */
  getCommittedHistoryCounts(conversationId: string): ConversationHistoryCounts | undefined {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      return undefined;
    }
    return {
      messageCount: Math.max(0, conversation.messages.length - 1),
      contextSourceCount: conversation.contextSources?.length ?? 0
    };
  }

  /** The display-safe manifest: every row without its host-private fingerprint. */
  getContextSources(conversationId: string | undefined): ContextSourceEntry[] {
    if (!conversationId) return [];
    return (this.conversations.get(conversationId)?.contextSources ?? []).map(projectContextSource);
  }

  /**
   * What the host recorded when a file was read (Workshop Wayfinding D4): the
   * newest `resource` row naming it at that delivery time. Host-side only —
   * the fingerprint it carries is compared here, never sent.
   */
  findContextSourceRead(
    conversationId: string | undefined,
    identity: ContextSourceReadIdentity
  ): Pick<StoredContextSourceEntry, 'lineRange' | 'sourceFingerprint'> | undefined {
    if (!conversationId) {
      return undefined;
    }
    const row = findContextSourceRead(this.conversations.get(conversationId)?.contextSources ?? [], identity);
    if (!row) {
      return undefined;
    }
    return {
      ...(row.lineRange ? { lineRange: { ...row.lineRange } } : {}),
      ...(row.sourceFingerprint ? { sourceFingerprint: row.sourceFingerprint } : {})
    };
  }

  /**
   * Mint the next stable agent-artifact id for evidence injected into this
   * conversation (ADR 2026-07-18). Ids address stored entries for the Phase 7
   * manifest and future tombstone surgery; indices shift, ids never do.
   */
  nextArtifactId(conversationId: string): string {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }
    conversation.nextArtifactNumber = (conversation.nextArtifactNumber ?? 0) + 1;
    return `art-${conversation.nextArtifactNumber}`;
  }

  /** Store provider-measured context only after its matching turn commits. */
  /** `undefined` clears it: a committed turn with no usage leaves no total for the history it changed. */
  setContextBudget(conversationId: string, snapshot: ContextBudgetSnapshot | undefined): void {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) {
      throw new ConversationNotFoundError(conversationId);
    }
    conversation.restoredCacheEstimate = undefined;
    conversation.contextBudget = snapshot ? { ...snapshot } : undefined;
  }

  getContextBudget(conversationId: string | undefined): ContextBudgetSnapshot | undefined {
    if (!conversationId) return undefined;
    const snapshot = this.conversations.get(conversationId)?.contextBudget;
    return snapshot ? { ...snapshot } : undefined;
  }

  getRoutingKey(conversationId: string): string {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) { throw new ConversationNotFoundError(conversationId); }
    return conversation.routingKey;
  }

  getConversationCacheEstimate(conversationId: string | undefined): ConversationCacheEstimate | undefined {
    const conversation = conversationId ? this.conversations.get(conversationId) : undefined;
    const cache = conversation?.contextBudget ?? conversation?.restoredCacheEstimate;
    return conversationCacheEstimate(cache?.estimatedCacheExpiresAt, cache?.cacheRequestModelId, cache?.cacheRequestServiceTier);
  }

  /**
   * Delete a conversation entirely
   */
  deleteConversation(conversationId: string): void {
    this.conversations.delete(conversationId);
  }

  /**
   * Clear old conversations that haven't been active recently
   * @param maxAgeMs Maximum age in milliseconds (default: 5 minutes)
   */
  clearOldConversations(maxAgeMs: number = 300000): string[] {
    const now = Date.now();
    const idsToDelete: string[] = [];

    for (const [id, conversation] of this.conversations) {
      if (!conversation.pinned && now - conversation.lastActivity > maxAgeMs) {
        idsToDelete.push(id);
      }
    }

    for (const id of idsToDelete) {
      this.conversations.delete(id);
    }

    if (idsToDelete.length > 0) {
      this.log?.appendLine(`[ConversationManager] Cleared ${idsToDelete.length} old conversation(s)`);
    }
    return idsToDelete;
  }

  /**
   * Get total number of active conversations
   */
  getActiveConversationCount(): number {
    return this.conversations.size;
  }

  /**
   * Get conversation metadata (without messages)
   */
  getConversationInfo(conversationId: string): { toolName: string; messageCount: number; lastActivity: number } | null {
    const conversation = this.conversations.get(conversationId);

    if (!conversation) {
      return null;
    }

    return {
      toolName: conversation.toolName,
      messageCount: conversation.messages.length,
      lastActivity: conversation.lastActivity
    };
  }

  private createConversationId(toolName: string): string {
    return `${toolName}-${this.nextId++}-${Date.now()}-${randomUUID()}`;
  }

  private validateArchiveEntry<K extends string>(
    entry: ConversationArchiveEntryV1<K>,
    systemMessage: string
  ): void {
    if (!entry.key.trim()) {
      throw new Error('Conversation import key cannot be blank');
    }
    if (!entry.toolName.trim()) {
      throw new Error(`Conversation ${entry.key} has a blank tool name`);
    }
    if (!systemMessage.trim()) {
      throw new Error(`Conversation ${entry.key} has a blank rebuilt system message`);
    }
    if (!Number.isFinite(entry.lastActivity) || entry.lastActivity < 0) {
      throw new Error(`Conversation ${entry.key} has invalid last activity`);
    }
    if (!Number.isInteger(entry.nextArtifactNumber) || entry.nextArtifactNumber < 0) {
      throw new Error(`Conversation ${entry.key} has an invalid artifact counter`);
    }
    this.assertArchivedMessageShape(entry.messages, `conversation ${entry.key}`);
    assertArchivedContextSources(entry.contextSources, entry.key);
    const highestArtifactNumber = Math.max(
      0,
      ...entry.messages.flatMap(({ content }) => artifactNumbers(content)),
      ...entry.contextSources.flatMap(({ artifactId }) =>
        artifactId ? artifactNumbers(artifactId) : []
      )
    );
    if (entry.nextArtifactNumber < highestArtifactNumber) {
      throw new Error(
        `Conversation ${entry.key} artifact counter ${entry.nextArtifactNumber} is below retained art-${highestArtifactNumber}`
      );
    }
  }

  private assertCommittedMessageShape(
    messages: readonly OpenRouterMessage[],
    label: string
  ): void {
    const hasSoleLeadingSystem =
      messages.length > 0 &&
      messages[0].role === 'system' &&
      !messages.some((message, index) => index > 0 && message.role === 'system');
    if (!hasSoleLeadingSystem) {
      throw new Error(`${label} does not hold a sole leading system message`);
    }
    this.assertArchivedMessageShape(messages.slice(1), label);
  }

  private assertArchivedMessageShape(
    messages: readonly Pick<OpenRouterMessage, 'role' | 'content'>[],
    label: string
  ): void {
    if (messages.length === 0 || messages.length % 2 !== 0) {
      throw new Error(`${label} does not contain complete committed user/assistant exchanges`);
    }
    messages.forEach((message, index) => {
      const expectedRole = index % 2 === 0 ? 'user' : 'assistant';
      if (message.role !== expectedRole) {
        throw new Error(`${label} has ${message.role} at message ${index}; expected ${expectedRole}`);
      }
      if (typeof message.content !== 'string') {
        throw new Error(`${label} has non-string content at message ${index}`);
      }
    });
  }
}

const cloneContextSources = (
  sources: readonly StoredContextSourceEntry[]
): StoredContextSourceEntry[] => sources.map((entry) => cloneStoredContextSource(entry));

const duplicateValues = <T>(values: readonly T[]): Set<T> => {
  const seen = new Set<T>();
  const duplicates = new Set<T>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return duplicates;
};

const artifactNumbers = (value: string): number[] =>
  [...value.matchAll(/\bart-(\d+)\b/g)].map((match) => Number(match[1]));
