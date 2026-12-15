/**
 * Semantic and referential invariants for structurally valid V1 Workshop state.
 */

import { assertWorkshopDraftEditLinks } from './draftEdit/WorkshopDraftEditRecords';
import { assertWorkshopCategorySearchLinks } from './categorySearch/WorkshopCategorySearchRecords';
import { assertWorkshopPastedTextRecord } from './WorkshopPastedText';
import { sameWorkshopImageMeta } from './WorkshopImageAttachment';
import { WorkshopPersonaId, WorkshopToolId } from '@messages';
import { isWorkshopPersonaId } from '@shared/constants/workshopPersonas';
import { isWorkshopToolId } from '@shared/constants/workshopTools';
import {
  isWorkshopTurnAlreadyVisibleToPrincipal,
  isWorkshopPublishableCapabilityEvidence,
  workshopTurnAudience
} from '@/application/services/workshop/WorkshopRoomAudience';
import {
  workshopWidgetArtifactKind
} from '@shared/constants/workshopWidgets';
import { workshopMessageAttachmentKind } from '@shared/constants/workshopThreadArtifactKinds';
import type {
  WorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  assertWorkshopWidgetDraftIntegrity
} from '@/application/services/workshop/widgets/WorkshopWidgetPersistenceLifecycle';
import {
  findInconsistentRetainedHistoryMarkKeys
} from '@/application/services/workshop/session/WorkshopRetainedHistoryMarks';
import { assertWorkshopBookmarkIntegrity } from '@/application/services/workshop/session/WorkshopBookmarkRecords';
import { assertWorkshopReactionIntegrity } from '@/application/services/workshop/session/WorkshopReactionRecords';

export interface WorkshopSessionStateV1ValidationOptions {
  /**
   * The pre-lock product could persist `scope: open` with a pinned excerpt.
   * Only raw-checkpoint preflight may tolerate it; hydration normalizes the
   * state and validates again under the current invariant.
   */
  allowLegacyOpenSessionWithExcerpt?: boolean;
  /** Raw checkpoint preflight runs before widget-local normalization. */
  skipWidgetDraftIntegrity?: boolean;
  /**
   * Raw checkpoint preflight runs before retained-history marks are
   * reconciled (ADR 2026-09-30 §3): an inconsistent mark is dropped with a
   * logged normalization, never allowed to refuse a writer's session open.
   */
  skipRetainedHistoryMarkIntegrity?: boolean;
  /** Raw checkpoint preflight runs before a dangling bookmark is dropped (ADR 2026-11-03 D9). */
  allowDanglingBookmarks?: boolean;
  /** Raw checkpoint preflight runs before a dangling reaction is dropped (ADR 2026-11-07 D2). */
  allowDanglingReactions?: boolean;
}

export function validateWorkshopSessionStateV1(
  state: WorkshopSessionStateV1,
  options: WorkshopSessionStateV1ValidationOptions = {}
): void {
  const requireCounter = (value: number, label: string): void => {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`Persisted Workshop ${label} must be a non-negative safe integer`);
    }
  };
  requireCounter(state.revisions.excerpt, 'excerpt revision');
  requireCounter(state.revisions.replacementCount, 'replacement count');
  requireCounter(state.revisions.context, 'context revision');
  requireCounter(state.counters.attachment, 'attachment counter');
  requireCounter(state.counters.threadArtifact, 'thread-artifact counter');
  requireCounter(state.counters.turn, 'turn counter');
  requireCounter(state.counters.todo, 'todo counter');
  requireCounter(state.counters.widgetConfig ?? 0, 'widget-config counter');
  requireCounter(state.counters.standingDirective ?? 0, 'standing-directive counter');

  // Sprint 13A: the revision counter belongs to the passage, and a SHELVED
  // passage still owns it — shelving is not a deletion, so the version stands
  // and a later re-pin restores that exact version. Exactly one of the two
  // slots may hold it.
  if (state.excerpt && state.shelvedExcerpt) {
    throw new Error('Persisted Workshop state has both a pinned and a shelved excerpt');
  }
  if (
    state.scope === 'open'
    && state.excerpt !== undefined
    && options.allowLegacyOpenSessionWithExcerpt !== true
  ) {
    throw new Error('Persisted Workshop open session cannot hold a pinned excerpt');
  }
  const versionedExcerpt = state.excerpt ?? state.shelvedExcerpt;
  if (versionedExcerpt) {
    if (versionedExcerpt.version !== state.revisions.excerpt) {
      throw new Error('Persisted Workshop excerpt version does not match its revision counter');
    }
  } else if (state.revisions.excerpt !== 0) {
    throw new Error('Persisted Workshop state has an excerpt revision without an excerpt');
  }
  if (
    state.revisions.pendingExcerpt !== undefined
    && state.revisions.pendingExcerpt !== state.revisions.excerpt
  ) {
    throw new Error('Persisted Workshop pending excerpt revision is not current');
  }
  // `pendingExcerptWithdrawal` and `pendingExcerptChange` are deliberately NOT
  // validated. ADR 2026-07-25 retired both; they survive in the grammar only
  // so pre-lock checkpoints parse, and they are discarded on hydrate. Asserting
  // consistency between fields we are about to throw away would fail a
  // writer's real session open over state that no longer means anything.
  if (
    state.revisions.pendingContext !== undefined
    && (
      !Number.isSafeInteger(state.revisions.pendingContext)
      || state.revisions.pendingContext < 1
      || state.revisions.pendingContext > state.revisions.context
    )
  ) {
    throw new Error('Persisted Workshop pending context revision is invalid');
  }

  const attachmentIds = new Set<string>();
  let greatestAttachmentNumber = 0;
  for (const attachment of state.contextAttachments) {
    if (attachmentIds.has(attachment.id)) {
      throw new Error(`Duplicate persisted Workshop context attachment ${attachment.id}`);
    }
    attachmentIds.add(attachment.id);
    greatestAttachmentNumber = Math.max(
      greatestAttachmentNumber,
      numericIdSuffix(attachment.id, /^ctx-(\d+)$/, 'context attachment')
    );
  }
  if (greatestAttachmentNumber > state.counters.attachment) {
    throw new Error('Persisted Workshop attachment counter trails an existing id');
  }
  if (state.hostContextDelivery) {
    requireCounter(state.hostContextDelivery.revision, 'host context delivery revision');
    if (state.hostContextDelivery.revision > state.revisions.context) {
      throw new Error('Persisted Workshop host context delivery is ahead of the working set');
    }
    const deliveredIds = new Set<string>();
    for (const row of state.hostContextDelivery.attachments) {
      const suffix = numericIdSuffix(row.id, /^ctx-(\d+)$/, 'delivered context attachment');
      if (deliveredIds.has(row.id) || suffix > state.counters.attachment) {
        throw new Error('Persisted Workshop host context delivery has duplicate or unissued attachment ids');
      }
      deliveredIds.add(row.id);
    }
  }

  const turnIds = new Set<string>();
  let greatestTurnNumber = 0;
  let greatestThreadArtifactNumber = 0;
  for (const turn of state.turns) {
    if (turnIds.has(turn.id)) {
      throw new Error(`Duplicate persisted Workshop turn ${turn.id}`);
    }
    turnIds.add(turn.id);
    greatestTurnNumber = Math.max(
      greatestTurnNumber,
      numericIdSuffix(
        turn.id,
        /^turn-(\d+)-(?:user|assistant|system)-\d+$/,
        'turn'
      )
    );
    for (const attachment of turn.messageAttachments ?? []) {
      greatestThreadArtifactNumber = Math.max(
        greatestThreadArtifactNumber,
        numericIdSuffix(attachment.id, /^ta-(\d+)$/, 'thread artifact')
      );
    }
  }
  if (greatestTurnNumber > state.counters.turn) {
    throw new Error('Persisted Workshop turn counter trails an existing id');
  }

  const turnIndexes = new Map(state.turns.map((turn, index) => [turn.id, index]));
  for (const [index, turn] of state.turns.entries()) {
    const publicationTurnId = turn.capability?.publishedWithTurnId;
    if (publicationTurnId === undefined) {
      continue;
    }
    const principal = turn.capability?.invokedBy;
    const responseIndex = turnIndexes.get(publicationTurnId);
    const response = responseIndex === undefined ? undefined : state.turns[responseIndex];
    if (
      !turn.capability
      || !principal
      || !isWorkshopPublishableCapabilityEvidence(turn.capability)
      || responseIndex === undefined
      || responseIndex <= index
      || response?.role !== 'assistant'
      || (response.artifact !== 'persona_message' && response.artifact !== 'persona_synthesis')
      || !isWorkshopTurnAlreadyVisibleToPrincipal(response, principal)
    ) {
      throw new Error(
        `Persisted Workshop capability ${turn.id} has an invalid publication response`
      );
    }
  }

  const pendingMessageIds = new Set<string>();
  for (const attachment of state.pendingMessageAttachments) {
    if (pendingMessageIds.has(attachment.id)) {
      throw new Error(`Duplicate persisted Workshop pending message attachment ${attachment.id}`);
    }
    pendingMessageIds.add(attachment.id);
    greatestThreadArtifactNumber = Math.max(
      greatestThreadArtifactNumber,
      numericIdSuffix(attachment.id, /^ta-(\d+)$/, 'thread artifact')
    );
  }
  const committedArtifactIds = new Set<string>();
  for (const artifact of state.threadArtifacts ?? []) {
    if (committedArtifactIds.has(artifact.id)) {
      throw new Error(`Duplicate persisted Workshop thread artifact ${artifact.id}`);
    }
    committedArtifactIds.add(artifact.id);
    greatestThreadArtifactNumber = Math.max(
      greatestThreadArtifactNumber,
      numericIdSuffix(artifact.id, /^ta-(\d+)$/, 'thread artifact')
    );
    const turnIndex = turnIndexes.get(artifact.turnId);
    const turn = turnIndex === undefined ? undefined : state.turns[turnIndex];
    if (!turn) {
      throw new Error(
        `Persisted Workshop thread artifact ${artifact.id} references an unknown turn`
      );
    }
    if (workshopTurnAudience(turn).kind !== 'room') {
      throw new Error(
        `Persisted Workshop thread artifact ${artifact.id} references a private turn`
      );
    }
    const attachment = (turn.messageAttachments ?? []).find(
      (candidate) => candidate.id === artifact.id
    );
    const attachmentReference = attachment !== undefined;
    const widgetReference = turn.widgetCommit?.rail === 'thread-artifact'
      && turn.widgetCommit.artifactId === artifact.id;
    if (!attachmentReference && !widgetReference) {
      throw new Error(
        `Persisted Workshop thread artifact ${artifact.id} is not referenced by its turn`
      );
    }
    // One owner per artifact (PR #151 F-05): a widget's artifact or a message
    // attachment, never both, so neither owner's kind check can stand aside
    // for the other.
    if (attachmentReference && widgetReference) {
      throw new Error(
        `Persisted Workshop thread artifact ${artifact.id} is referenced both as a message attachment and as a widget artifact`
      );
    }
    if (widgetReference && turn.widgetCommit) {
      if (artifact.kind === undefined) {
        throw new Error(
          `Persisted Workshop widget artifact ${artifact.id} has no widget kind`
        );
      }
      if (artifact.kind !== workshopWidgetArtifactKind(turn.widgetCommit.widgetId)) {
        throw new Error(
          `Persisted Workshop thread artifact ${artifact.id} has the wrong widget kind`
        );
      }
    } else if (attachment && artifact.kind !== workshopMessageAttachmentKind(attachment)) {
      // A message attachment's kind follows from its own shape (a Lightbox tile's, Slice 4); a file has none.
      throw new Error(
        `Persisted Workshop thread artifact ${artifact.id} has the wrong attachment kind`
      );
    }
    if (attachment?.pastedText) {
      if (artifact.name !== attachment.label || artifact.sourcePath !== undefined || artifact.truncation !== undefined) {
        throw new Error('A pasted-text artifact must keep its attachment label and carry no file provenance');
      }
      assertWorkshopPastedTextRecord({ ...attachment, content: artifact.content }, 'Workshop pasted-text artifact');
    }
    // An image artifact names the same stored picture its reference does (ADR 2026-12-09 D6).
    if (attachment?.image && (!artifact.image || !sameWorkshopImageMeta(artifact.image, attachment.image)
      || artifact.name !== attachment.label)) {
      throw new Error(`Persisted Workshop image artifact ${artifact.id} does not match its attachment reference`);
    }
  }
  // Conversation Widgets (ADR 2026-07-22): `wc-N` ids are monotonic like
  // `ta-N`, widget artifact ids share the thread-artifact counter, and commit
  // linkage must reference real turns and configs.
  const widgetConfigIds = new Set<string>();
  const widgetConfigsById = new Map(
    (state.widgetConfigs ?? []).map((config) => [config.id, config])
  );
  let greatestWidgetConfigNumber = 0;
  for (const config of state.widgetConfigs ?? []) {
    if (widgetConfigIds.has(config.id)) {
      throw new Error(`Duplicate persisted Workshop widget config ${config.id}`);
    }
    widgetConfigIds.add(config.id);
    greatestWidgetConfigNumber = Math.max(
      greatestWidgetConfigNumber,
      numericIdSuffix(config.id, /^wc-(\d+)$/, 'widget config')
    );
    if (config.committedTurnId !== undefined && !turnIds.has(config.committedTurnId)) {
      throw new Error(`Persisted Workshop widget config ${config.id} references an unknown turn`);
    }
    if (config.clonedFromConfigId === config.id) {
      throw new Error(`Persisted Workshop widget config ${config.id} clones itself`);
    }
    if (config.artifactId !== undefined) {
      greatestThreadArtifactNumber = Math.max(
        greatestThreadArtifactNumber,
        numericIdSuffix(config.artifactId, /^ta-(\d+)$/, 'thread artifact')
      );
    }
    if (config.directiveId !== undefined) {
      numericIdSuffix(config.directiveId, /^pd-(\d+)$/, 'standing directive');
    }
    if (config.artifactId !== undefined && config.directiveId !== undefined) {
      throw new Error(`Persisted Workshop widget config ${config.id} spans both rails`);
    }
    if (options.skipWidgetDraftIntegrity !== true) {
      assertWorkshopWidgetDraftIntegrity(
        config.widgetId,
        config.draft,
        `Workshop session state.widgetConfigs.${config.id}.draft`
      );
    }
  }
  if (greatestWidgetConfigNumber > (state.counters.widgetConfig ?? 0)) {
    throw new Error('Persisted Workshop widget-config counter trails an existing id');
  }
  for (const config of state.widgetConfigs ?? []) {
    if (config.clonedFromConfigId !== undefined) {
      const source = widgetConfigsById.get(config.clonedFromConfigId);
      if (!source) {
        throw new Error(
          `Persisted Workshop widget config ${config.id} clones an unknown config`
        );
      }
      if (source.widgetId !== config.widgetId) {
        throw new Error(
          `Persisted Workshop widget config ${config.id} clones a different widget`
        );
      }
      const sourceNumber = numericIdSuffix(source.id, /^wc-(\d+)$/, 'widget config');
      const cloneNumber = numericIdSuffix(config.id, /^wc-(\d+)$/, 'widget config');
      if (sourceNumber >= cloneNumber) {
        throw new Error(
          `Persisted Workshop widget config ${config.id} does not clone an earlier config`
        );
      }
    }
    assertWidgetConfigCommitLinkage(config, state);
  }
  for (const turn of state.turns) {
    if (!turn.widgetCommit) {
      continue;
    }
    if (turn.widgetCommit.rail === 'thread-artifact') {
      greatestThreadArtifactNumber = Math.max(
        greatestThreadArtifactNumber,
        numericIdSuffix(turn.widgetCommit.artifactId, /^ta-(\d+)$/, 'thread artifact')
      );
    } else {
      numericIdSuffix(
        turn.widgetCommit.directiveId,
        /^pd-(\d+)$/,
        'standing directive'
      );
    }
    const config = widgetConfigsById.get(turn.widgetCommit.widgetConfigId);
    if (!config) {
      throw new Error(`Persisted Workshop turn ${turn.id} references an unknown widget config`);
    }
    if (config.widgetId !== turn.widgetCommit.widgetId) {
      throw new Error(`Persisted Workshop turn ${turn.id} references the wrong widget config`);
    }
    if (
      turn.widgetCommit.rail === 'thread-artifact'
      && (
        config.committedTurnId !== turn.id
        || config.artifactId !== turn.widgetCommit.artifactId
        || config.directiveId !== undefined
      )
    ) {
      throw new Error(`Persisted Workshop thread widget ${turn.id} has invalid config linkage`);
    }
    const standingChange = turn.standingDirectiveChange;
    if (turn.widgetCommit.rail === 'standing') {
      if (
        turn.artifact !== 'standing_directive_change'
        || !standingChange
        || standingChange.directiveId !== turn.widgetCommit.directiveId
        || standingChange.widgetConfigId !== turn.widgetCommit.widgetConfigId
        || standingChange.widgetId !== turn.widgetCommit.widgetId
        || standingChange.revision !== turn.widgetCommit.revision
      ) {
        throw new Error(`Persisted Workshop standing marker ${turn.id} is incoherent`);
      }
    } else if (standingChange !== undefined) {
      throw new Error(`Persisted Workshop thread widget ${turn.id} carries a standing change`);
    }
  }

  const standingDirectiveIds = new Set<string>();
  const standingDirectiveFamilies = new Set<string>();
  let greatestStandingDirectiveNumber = 0;
  for (const directive of state.standingDirectives ?? []) {
    if (standingDirectiveIds.has(directive.id)) {
      throw new Error(`Duplicate persisted Workshop standing directive ${directive.id}`);
    }
    if (standingDirectiveFamilies.has(directive.family)) {
      throw new Error(`Duplicate persisted Workshop standing family ${directive.family}`);
    }
    standingDirectiveIds.add(directive.id);
    standingDirectiveFamilies.add(directive.family);
    greatestStandingDirectiveNumber = Math.max(
      greatestStandingDirectiveNumber,
      numericIdSuffix(directive.id, /^pd-(\d+)$/, 'standing directive')
    );
    const config = (state.widgetConfigs ?? []).find(
      (candidate) => candidate.id === directive.widgetConfigId
    );
    if (
      !config
      || config.widgetId !== directive.widgetId
      || config.revision !== directive.revision
      || config.directiveId !== directive.id
      || directive.family !== directive.widgetId
    ) {
      throw new Error(`Persisted Workshop standing directive ${directive.id} has invalid config linkage`);
    }
  }
  if (greatestStandingDirectiveNumber > (state.counters.standingDirective ?? 0)) {
    throw new Error('Persisted Workshop standing-directive counter trails an existing id');
  }

  for (const turn of state.turns) {
    if (
      turn.artifact === 'standing_directive_change'
      && (turn.widgetCommit?.rail !== 'standing' || !turn.standingDirectiveChange)
    ) {
      throw new Error(`Persisted Workshop standing change ${turn.id} lacks standing metadata`);
    }
  }

  if (greatestThreadArtifactNumber > state.counters.threadArtifact) {
    throw new Error('Persisted Workshop thread-artifact counter trails an existing id');
  }

  const todoIds = new Set<string>();
  let greatestTodoNumber = 0;
  for (const todo of state.todos) {
    if (todoIds.has(todo.id)) {
      throw new Error(`Duplicate persisted Workshop task ${todo.id}`);
    }
    todoIds.add(todo.id);
    greatestTodoNumber = Math.max(
      greatestTodoNumber,
      numericIdSuffix(todo.id, /^todo-(\d+)-\d+$/, 'task')
    );
    if (!turnIds.has(todo.source.turnId)) {
      throw new Error(`Persisted Workshop task ${todo.id} references an unknown turn`);
    }
  }
  if (greatestTodoNumber > state.counters.todo) {
    throw new Error('Persisted Workshop task counter trails an existing id');
  }
  assertWorkshopCategorySearchLinks(state.turns);
  assertWorkshopDraftEditLinks(state.turns);
  assertWorkshopBookmarkIntegrity(state.bookmarks, state.turns, {
    allowDanglingTurns: options.allowDanglingBookmarks
  });
  assertWorkshopReactionIntegrity(state.reactions, state.turns, {
    allowDanglingTurns: options.allowDanglingReactions
  });

  if (!isWorkshopPersonaId(state.participants.host.personaId)) {
    throw new Error('Persisted Workshop host persona is invalid');
  }
  if (
    state.participants.host.conversationKey !== undefined
    && state.participants.host.conversationKey !== 'host'
  ) {
    throw new Error('Persisted Workshop host conversation key is invalid');
  }
  if (
    state.participants.host.lastSeenRoomTurnId !== undefined
    && !turnIds.has(state.participants.host.lastSeenRoomTurnId)
  ) {
    throw new Error('Persisted Workshop host has an invalid room offset');
  }

  const toolIds = new Set<WorkshopToolId>();
  for (const sidecar of state.participants.toolSidecars) {
    if (!isWorkshopToolId(sidecar.toolId) || toolIds.has(sidecar.toolId)) {
      throw new Error(`Duplicate or invalid persisted Workshop tool sidecar ${String(sidecar.toolId)}`);
    }
    toolIds.add(sidecar.toolId);
    if (sidecar.conversationKey !== `tool:${sidecar.toolId}`) {
      throw new Error(`Persisted Workshop tool ${sidecar.toolId} has the wrong conversation key`);
    }
    const report = state.turns.find((turn) => turn.id === sidecar.latestReportTurnId);
    if (
      !report
      || report.artifact !== 'tool_report'
      || report.toolId !== sidecar.toolId
    ) {
      throw new Error(`Persisted Workshop tool ${sidecar.toolId} has an invalid latest report`);
    }
    // The legacy delivery cursor is intentionally ignored. Hydration strips
    // it, and sidecars are no longer readers in the shared room protocol.
  }

  const guestIds = new Set<WorkshopPersonaId>();
  for (const guest of state.participants.personaGuests) {
    if (!isWorkshopPersonaId(guest.personaId) || guestIds.has(guest.personaId)) {
      throw new Error(`Duplicate or invalid persisted Workshop guest ${String(guest.personaId)}`);
    }
    guestIds.add(guest.personaId);
    const expectedKey = `guest:${guest.personaId}`;
    if (guest.conversationKey !== undefined && guest.conversationKey !== expectedKey) {
      throw new Error(`Persisted Workshop guest ${guest.personaId} has the wrong conversation key`);
    }
    if (guest.liveness === 'live' && guest.conversationKey === undefined) {
      throw new Error(`Persisted live Workshop guest ${guest.personaId} has no conversation key`);
    }
    if (
      guest.lastSeenRoomTurnId !== undefined
      && !turnIds.has(guest.lastSeenRoomTurnId)
    ) {
      throw new Error(`Persisted Workshop guest ${guest.personaId} has an invalid room offset`);
    }
    // Both legacy guest cursors are known-but-ignored compatibility fields.
  }

  const writerSourceGuests = new Set<WorkshopPersonaId>();
  for (const guest of state.writerSources.guests) {
    if (!isWorkshopPersonaId(guest.personaId) || writerSourceGuests.has(guest.personaId)) {
      throw new Error(`Duplicate or invalid persisted Workshop guest manifest ${String(guest.personaId)}`);
    }
    writerSourceGuests.add(guest.personaId);
  }
  for (const rawToolId of Object.keys(state.writerSources.tools)) {
    if (!isWorkshopToolId(rawToolId)) {
      throw new Error(`Invalid persisted Workshop tool manifest ${rawToolId}`);
    }
  }
  const activeHostPins = state.writerSources.host.filter(
    (source) => source.kind === 'pin' && source.stale !== true
  );
  if (activeHostPins.length > 1) {
    const excerptVersions = activeHostPins
      .map((source) => source.excerptVersion ?? 'unknown')
      .join(',');
    throw new Error(
      'Persisted Workshop state contains multiple live host pins ' +
      `(count=${activeHostPins.length}; excerptVersions=${excerptVersions})`
    );
  }

  const target = state.participants.chatTarget;
  if (target.kind === 'tool' && !toolIds.has(target.toolId)) {
    throw new Error('Persisted Workshop chat target references an unknown tool sidecar');
  }
  if (
    target.kind === 'personaGuest'
    && !state.participants.personaGuests.some(
      (guest) => guest.personaId === target.personaId && guest.liveness === 'live'
    )
  ) {
    throw new Error('Persisted Workshop chat target references a non-live guest');
  }

  if (options.skipRetainedHistoryMarkIntegrity !== true) {
    const inconsistentMarkKeys = [...findInconsistentRetainedHistoryMarkKeys(state)];
    if (inconsistentMarkKeys.length > 0) {
      throw new Error(
        'Persisted Workshop retained-history marks are inconsistent ' +
        `(keys=${inconsistentMarkKeys.sort().join(',')})`
      );
    }
  }
}

function assertWidgetConfigCommitLinkage(
  config: NonNullable<WorkshopSessionStateV1['widgetConfigs']>[number],
  state: WorkshopSessionStateV1
): void {
  const linkageCount = [
    config.committedTurnId,
    config.artifactId,
    config.directiveId
  ].filter((value) => value !== undefined).length;
  if (linkageCount === 0) {
    return;
  }

  // Durable validity comes from the persisted commit record, not the current
  // product catalog: retiring or regrouping a widget cannot invalidate an
  // otherwise self-describing archived session.
  if (config.directiveId !== undefined) {
    const turn = state.turns.find(
      (candidate) => candidate.id === config.committedTurnId
    );
    const commit = turn?.widgetCommit;
    const change = turn?.standingDirectiveChange;
    const directive = (state.standingDirectives ?? []).find(
      (candidate) => candidate.id === config.directiveId
    );
    const coherentStandingTurn =
      turn?.artifact === 'standing_directive_change'
      && commit?.rail === 'standing'
      && commit.widgetConfigId === config.id
      && commit.widgetId === config.widgetId
      && commit.directiveId === config.directiveId
      && commit.revision === config.revision
      && change?.widgetConfigId === config.id
      && change.widgetId === config.widgetId
      && change.directiveId === config.directiveId
      && change.revision === config.revision;
    const activeLinkage =
      turn !== undefined
      && directive !== undefined
      && directive.widgetConfigId === config.id
      && directive.widgetId === config.widgetId
      && directive.revision === config.revision;
    // Removing a standing directive deliberately leaves its authoring config
    // addressable through the terminal audit marker while removing the active
    // ledger entry. That is a closed lifecycle arm, not a dangling link.
    const removedLinkage =
      directive === undefined
      && coherentStandingTurn
      && change?.action === 'removed';
    if (
      linkageCount !== 2
      || config.committedTurnId === undefined
      || config.directiveId === undefined
      || (!activeLinkage && !removedLinkage)
    ) {
      throw new Error(
        `Persisted Workshop standing config ${config.id} has invalid config linkage`
      );
    }
    return;
  }

  const turn = state.turns.find((candidate) => candidate.id === config.committedTurnId);
  if (!turn?.widgetCommit || turn.widgetCommit.widgetConfigId !== config.id) {
    throw new Error(
      `Persisted Workshop widget config ${config.id} has incomplete commit linkage`
    );
  }
  if (turn.widgetCommit.widgetId !== config.widgetId) {
    throw new Error(
      `Persisted Workshop widget config ${config.id} links to a different widget`
    );
  }

  if (turn.widgetCommit.rail === 'thread-artifact') {
    if (
      linkageCount !== 2
      || config.artifactId === undefined
      || turn.widgetCommit.rail !== 'thread-artifact'
      || turn.widgetCommit.artifactId !== config.artifactId
    ) {
      throw new Error(
        `Persisted Workshop one-shot config ${config.id} has invalid artifact linkage`
      );
    }
    return;
  }

  throw new Error(
    `Persisted Workshop widget config ${config.id} has invalid standing linkage`
  );
}

function numericIdSuffix(id: string, pattern: RegExp, label: string): number {
  const match = pattern.exec(id);
  const value = match ? Number(match[1]) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`Persisted Workshop ${label} id is invalid: ${id}`);
  }
  return value;
}
