import { isWorkshopReplyPartStarts, parseWorkshopReplyParts } from '@/utils/workshopReplyParts';
/**
 * Exact structural grammar for WorkshopSessionStateV1.
 *
 * This module answers only "does this raw value have the frozen V1 shape?".
 * Cross-reference and counter invariants live in the sibling integrity module.
 */

import { isReportNotSavedReason } from '@shared/constants/reportNotSavedWords';
import { assertWorkshopDroppedTrailerFramesShape, assertWorkshopTrailerRetryAnswerShape, assertWorkshopTrailerRetryRequestShape } from '@/application/services/workshop/session/WorkshopTrailerRetryRecords';
import { MODEL_SERVICE_TIERS } from '@shared/types/messages/modelRunPreferences';
import {
  CONTEXT_SOURCE_KINDS,
  WORKSHOP_LIGHTBOX_TILE_LIMITS,
  isHttpUrl,
  isModelReasoningEffort,
  isModelServiceTier,
  isWorkshopInteractionMode,
  isWorkshopPersonaExpressionLevel,
  isWorkshopRelationalDepth,
  isWorkshopSessionScope,
  WORKSHOP_TURN_ARTIFACTS
} from '@messages';
import { WORKSHOP_CAPABILITY_OPERATIONS } from '@shared/types/workshopCapabilities';
import { isContextPathGroup } from '@shared/types';
import {
  isWorkshopPersonaId,
  WORKSHOP_GUEST_CAPACITY
} from '@shared/constants/workshopPersonas';
import { isWorkshopToolId } from '@shared/constants/workshopTools';
import { assertWorkshopInferenceCalls } from './session/WorkshopInferenceCallRecords';
import { assertWorkshopTurnModel } from '@/application/services/workshop/WorkshopTurnModel';
import { contextSourceProvenanceFault } from '@orchestration/ContextSourceRecord';
import { assertWorkshopBookmarksShape } from '@/application/services/workshop/session/WorkshopBookmarkRecords';
import {
  assertWorkshopNoMessageShape,
  assertWorkshopReactionOnlyShape,
  assertWorkshopReactionsShape
} from '@/application/services/workshop/session/WorkshopReactionRecords';
import { assertWorkshopMemoryProposalShape } from '@/application/services/workshop/session/WorkshopMemoryProposalRecords';
import { assertWorkshopFileEditProposalShape } from '@/application/services/workshop/session/WorkshopFileEditProposalRecords';
import { assertWorkshopEditOfferPressShape, assertWorkshopEditOfferShape } from '@/application/services/workshop/session/WorkshopEditOfferRecords';
import { assertWorkshopMemoryReceiptShape } from '@/application/services/workshop/session/WorkshopMemoryReceiptRecords';
import { assertWorkshopPastedTextRecord } from './WorkshopPastedText';
import { assertOptionalWorkshopImageMeta, assertWorkshopImageRecord } from './WorkshopImageAttachment';
import { assertOptionalWorkshopSelectedTextMeta } from '@/application/services/workshop/selection/WorkshopSelectedTextAttachment';
import {
  isLiveWorkshopWidgetId,
  isWorkshopWidgetId
} from '@shared/constants/workshopWidgets';
import {
  WORKSHOP_THREAD_ARTIFACT_KIND_EXPECTED,
  isWorkshopThreadArtifactKind
} from '@shared/constants/workshopThreadArtifactKinds';
import {
  WORKSHOP_TODO_BOUNDS
} from '@/application/services/workshop/WorkshopSessionLimits';
import {
  arrayOf,
  booleanAt,
  boundedStringAt,
  enumAt,
  exactKeys,
  exactObject,
  jsonObjectAt,
  numberAt,
  objectAt,
  optionalBooleanAt,
  optionalNumberAt,
  optionalStringAt,
  shapeError,
  stringAt
} from '@/application/services/workshop/persistedValidation';
import { assertWorkshopProjectMemoryDeliveryShape } from '@/application/services/workshop/session/WorkshopProjectMemoryDeliveryRecords';
import { assertWorkshopReactionDeliveryShape } from '@/application/services/workshop/session/WorkshopReactionDeliveryRecords';
import { assertWorkshopLocationsProposalShape } from '@/application/services/workshop/locations/WorkshopLocationsProposalRecords';
import { parseWorkshopSavedTurnRef } from '@shared/utils/workshopSavedTurnRef';
import { parseWorkshopCurrentTurnRef } from '@shared/utils/workshopCurrentTurnRef';
import { assertWorkshopHighlightRecord } from './highlights/WorkshopHighlightRecord';
import { assertWorkshopCategorySearchShapes } from './categorySearch/WorkshopCategorySearchRecords';
import { assertReportBatchShape } from './reportBatch/WorkshopReportBatchRecords';
import { assertWorkshopReadAloudShapes } from './readAloud/WorkshopReadAloudRecords';
import { assertWorkshopDraftEditShape } from './draftEdit/WorkshopDraftEditRecords';
import { assertWorkshopPassageSearchShapes } from '@/application/services/workshop/passageSearch/WorkshopPassageSearchRecords';
import { assertWorkshopTrailerOutcomesShape, assertWorkshopTrailerWarningDismissedShape } from '@/application/services/workshop/session/WorkshopTrailerOutcomeRecords';
import { assertWorkshopTodoClosedByShape, assertWorkshopTodoStatusChangesShape } from '@/application/services/workshop/session/WorkshopTodoStatusRecords';
import type {
  WorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  assertCreativeVariationsRecommendationSeedShape
} from '@/application/services/workshop/widgets/creativeVariations/CreativeVariationsConfigCodec';
import {
  assertShowVsTellRecommendationSeedShape
} from '@/application/services/workshop/widgets/showVsTell/ShowVsTellConfigCodec';
import { decodeWorkshopNextPrompt, isWorkshopNextPromptWithinBounds } from '@/utils/workshopReplyNextPrompt';
import {
  assertGesturePlaygroundRecommendationSeedShape
} from '@/application/services/workshop/widgets/gesturePlayground/GesturePlaygroundConfigCodec';
import {
  assertLexicalGravityRecommendationSeedShape
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityConfigCodec';
import {
  assertWorkshopWidgetCheckpointDraftShape,
  assertWorkshopWidgetCurrentDraftShape,
  isPersistedWorkshopWidgetId
} from '@/application/services/workshop/widgets/WorkshopWidgetPersistenceLifecycle';

export function assertWorkshopSessionStateShape(
  value: unknown
): asserts value is WorkshopSessionStateV1 {
  assertWorkshopSessionShape(value, false);
}

export function assertWorkshopSessionCheckpointShape(
  value: unknown
): asserts value is WorkshopSessionStateV1 {
  assertWorkshopSessionShape(value, true);
}

function assertWorkshopSessionShape(
  value: unknown,
  checkpoint: boolean
): asserts value is WorkshopSessionStateV1 {
  const state = exactObject(
    value,
    'Workshop session state',
    [
      'contextAttachments',
      'pendingMessageAttachments',
      'revisions',
      'counters',
      'writerSources',
      'turns',
      'participants',
      'todos'
    ],
    [
      'excerpt',
      'scope',
      'shelvedExcerpt',
      'pinnedModel',
      'selectedToolId',
      'lastCommittedPersonaBehavior',
      // Optional since ADR 2026-07-22: pre-widget checkpoints have none.
      'widgetConfigs',
      // Optional since Sprint 02B: pre-directive checkpoints have none.
      'standingDirectives',
      // Optional: pre-room-artifact-ledger checkpoints retain refs only.
      'threadArtifacts',
      // Optional since ADR 2026-09-30: pre-rewind checkpoints carry no marks.
      'retainedHistoryMarks',
      'hostContextDelivery',
      // Optional since ADR 2026-11-03 D9: written only when one exists.
      'bookmarks',
      // Optional since ADR 2026-11-07 D2: written only when one exists.
      'reactions'
    ]
  );
  if (state.pinnedModel !== undefined) {
    const path = 'Workshop session state.pinnedModel';
    const pin = exactObject(state.pinnedModel, path, ['modelId'], ['serviceTier', 'reasoningEffort']);
    if (pin.serviceTier !== undefined && !isModelServiceTier(pin.serviceTier)) {
      shapeError(`${path}.serviceTier`, 'known service tier');
    }
    if (pin.reasoningEffort !== undefined && !isModelReasoningEffort(pin.reasoningEffort)) {
      shapeError(`${path}.reasoningEffort`, 'known reasoning effort');
    }
    if (typeof pin.modelId !== 'string' || !pin.modelId.trim() || pin.modelId !== pin.modelId.trim()) {
      shapeError(`${path}.modelId`, 'non-empty trimmed model id');
    }
  }
  if (state.excerpt !== undefined) {
    assertExcerpt(state.excerpt, 'Workshop session state.excerpt');
  }
  if (state.scope !== undefined && !isWorkshopSessionScope(state.scope)) {
    shapeError('Workshop session state.scope', 'excerpt, open, or null');
  }
  if (state.shelvedExcerpt !== undefined) {
    assertExcerpt(state.shelvedExcerpt, 'Workshop session state.shelvedExcerpt');
  }
  arrayOf(state.contextAttachments, 'Workshop session state.contextAttachments', assertContextAttachment);
  if (state.hostContextDelivery !== undefined) {
    const label = 'Workshop session state.hostContextDelivery';
    const baseline = exactObject(state.hostContextDelivery, label, ['revision', 'attachments']);
    numberAt(baseline.revision, `${label}.revision`);
    arrayOf(baseline.attachments, `${label}.attachments`, (value, rowLabel) => {
      const row = exactObject(value, rowLabel, ['id', 'fingerprint']);
      stringAt(row.id, `${rowLabel}.id`);
      if (typeof row.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(row.fingerprint)) {
        shapeError(`${rowLabel}.fingerprint`, 'SHA-256 hex fingerprint');
      }
    });
  }
  arrayOf(
    state.pendingMessageAttachments,
    'Workshop session state.pendingMessageAttachments',
    assertMessageAttachment
  );
  assertRevisions(state.revisions);
  assertCounters(state.counters);
  assertWriterSources(state.writerSources);
  arrayOf(
    state.turns,
    'Workshop session state.turns',
    (turn, path) => assertTurn(turn, path, checkpoint)
  );
  assertParticipants(state.participants);
  if (state.selectedToolId !== undefined && !isWorkshopToolId(state.selectedToolId)) {
    shapeError('Workshop session state.selectedToolId', 'known Workshop tool id');
  }
  arrayOf(state.todos, 'Workshop session state.todos', assertStoredTodo);
  if (state.bookmarks !== undefined) {
    assertWorkshopBookmarksShape(state.bookmarks);
  }
  if (state.reactions !== undefined) {
    assertWorkshopReactionsShape(state.reactions);
  }
  if (state.widgetConfigs !== undefined) {
    arrayOf(
      state.widgetConfigs,
      'Workshop session state.widgetConfigs',
      (config, path) => assertWidgetConfig(config, path, checkpoint)
    );
  }
  if (state.standingDirectives !== undefined) {
    arrayOf(
      state.standingDirectives,
      'Workshop session state.standingDirectives',
      assertStandingDirective
    );
  }
  if (state.threadArtifacts !== undefined) {
    arrayOf(
      state.threadArtifacts,
      'Workshop session state.threadArtifacts',
      assertThreadArtifact
    );
  }
  if (state.retainedHistoryMarks !== undefined) {
    arrayOf(
      state.retainedHistoryMarks,
      'Workshop session state.retainedHistoryMarks',
      assertRetainedHistoryMark
    );
  }
  if (state.lastCommittedPersonaBehavior !== undefined) {
    assertLastCommittedBehavior(
      state.lastCommittedPersonaBehavior,
      'Workshop session state.lastCommittedPersonaBehavior'
    );
  }
}

/**
 * Structure only. Key well-formedness, turn references, even message counts,
 * and per-key order are integrity rules; an inconsistent mark degrades
 * rewindability at the checkpoint boundary instead of refusing the file.
 */
function assertRetainedHistoryMark(value: unknown, path: string): void {
  const mark = exactObject(
    value,
    path,
    [
      'turnId',
      'conversationKey',
      'messageCount',
      'contextSourceCount',
      'writerSourceCount',
      'origin'
    ],
    ['lastSeenRoomTurnId', 'contextRevision']
  );
  stringAt(mark.turnId, `${path}.turnId`);
  stringAt(mark.conversationKey, `${path}.conversationKey`);
  numberAt(mark.messageCount, `${path}.messageCount`);
  numberAt(mark.contextSourceCount, `${path}.contextSourceCount`);
  numberAt(mark.writerSourceCount, `${path}.writerSourceCount`);
  optionalStringAt(mark.lastSeenRoomTurnId, `${path}.lastSeenRoomTurnId`);
  optionalNumberAt(mark.contextRevision, `${path}.contextRevision`);
  enumAt(mark.origin, `${path}.origin`, ['commit', 'baseline']);
}

function assertThreadArtifact(value: unknown, path: string): void {
  const artifact = exactObject(
    value,
    path,
    ['id', 'turnId', 'name', 'content'],
    ['kind', 'sourcePath', 'truncation', 'image']
  );
  stringAt(artifact.id, `${path}.id`);
  stringAt(artifact.turnId, `${path}.turnId`);
  stringAt(artifact.name, `${path}.name`);
  stringAt(artifact.content, `${path}.content`);
  optionalStringAt(artifact.sourcePath, `${path}.sourcePath`);
  if (
    artifact.kind !== undefined
    && (
      typeof artifact.kind !== 'string'
      || !isWorkshopThreadArtifactKind(artifact.kind)
    )
  ) {
    shapeError(`${path}.kind`, WORKSHOP_THREAD_ARTIFACT_KIND_EXPECTED);
  }
  // An image artifact carries its reference and nothing of a file (ADR 2026-12-09 D6); no other artifact carries one.
  assertOptionalWorkshopImageMeta(artifact.image, `${path}.image`);
  if ((artifact.image !== undefined) !== (artifact.kind === 'image')
    || (artifact.image !== undefined && (artifact.content !== '' || artifact.sourcePath !== undefined || artifact.truncation !== undefined))) {
    shapeError(path, 'an image reference exactly on an image artifact, with no body and no file provenance');
  }
  if (artifact.truncation !== undefined) {
    const truncation = exactObject(
      artifact.truncation,
      `${path}.truncation`,
      ['keptWords', 'totalWords']
    );
    numberAt(truncation.keptWords, `${path}.truncation.keptWords`);
    numberAt(truncation.totalWords, `${path}.truncation.totalWords`);
  }
}

function assertExcerpt(value: unknown, path: string): void {
  const excerpt = exactObject(
    value,
    path,
    ['text', 'version', 'source', 'pinnedAt'],
    ['truncation', 'sourceFingerprint']
  );
  stringAt(excerpt.text, `${path}.text`);
  numberAt(excerpt.version, `${path}.version`);
  assertExcerptSource(excerpt.source, `${path}.source`);
  numberAt(excerpt.pinnedAt, `${path}.pinnedAt`);
  if (excerpt.truncation !== undefined) {
    const truncation = exactObject(
      excerpt.truncation,
      `${path}.truncation`,
      ['pinnedWords', 'totalWords']
    );
    numberAt(truncation.pinnedWords, `${path}.truncation.pinnedWords`);
    numberAt(truncation.totalWords, `${path}.truncation.totalWords`);
  }
  optionalStringAt(excerpt.sourceFingerprint, `${path}.sourceFingerprint`);
}

function assertExcerptSource(value: unknown, path: string): void {
  const source = objectAt(value, path);
  if (source.kind === 'manual') {
    exactKeys(source, path, ['kind']);
    return;
  }
  if (source.kind === 'file') {
    exactKeys(source, path, ['kind', 'sourceUri', 'relativePath'], ['configuredResource']);
    stringAt(source.sourceUri, `${path}.sourceUri`);
    stringAt(source.relativePath, `${path}.relativePath`);
    assertOptionalConfiguredResource(source.configuredResource, `${path}.configuredResource`);
    return;
  }
  if (source.kind === 'editor-selection') {
    exactKeys(
      source,
      path,
      ['kind', 'sourceUri', 'relativePath'],
      ['startLine', 'endLine', 'configuredResource']
    );
    stringAt(source.sourceUri, `${path}.sourceUri`);
    stringAt(source.relativePath, `${path}.relativePath`);
    optionalNumberAt(source.startLine, `${path}.startLine`);
    optionalNumberAt(source.endLine, `${path}.endLine`);
    assertOptionalConfiguredResource(source.configuredResource, `${path}.configuredResource`);
    return;
  }
  shapeError(`${path}.kind`, 'manual, file, or editor-selection');
}

function assertContextAttachment(value: unknown, path: string): void {
  const attachment = exactObject(
    value,
    path,
    ['id', 'kind', 'origin', 'label', 'words', 'content', 'addedAt'],
    ['relativePath', 'configuredResource', 'truncation', 'sourceUri', 'seeded']
  );
  stringAt(attachment.id, `${path}.id`);
  if (attachment.seeded !== undefined && attachment.seeded !== true) {
    shapeError(`${path}.seeded`, 'true when present');
  }
  enumAt(attachment.kind, `${path}.kind`, ['text', 'file']);
  enumAt(attachment.origin, `${path}.origin`, ['writer', 'wizard']);
  stringAt(attachment.label, `${path}.label`);
  numberAt(attachment.words, `${path}.words`);
  stringAt(attachment.content, `${path}.content`);
  numberAt(attachment.addedAt, `${path}.addedAt`);
  optionalStringAt(attachment.relativePath, `${path}.relativePath`);
  optionalStringAt(attachment.sourceUri, `${path}.sourceUri`);
  assertOptionalConfiguredResource(attachment.configuredResource, `${path}.configuredResource`);
  if (attachment.truncation !== undefined) {
    assertKeptWordTruncation(attachment.truncation, `${path}.truncation`);
  }
}

function assertMessageAttachment(value: unknown, path: string): void {
  const attachment = exactObject(
    value,
    path,
    ['id', 'label', 'words', 'content'],
    ['relativePath', 'configuredResource', 'truncation', 'sourceUri', 'lightboxTile', 'selectedText', 'pastedText', 'image']
  );
  stringAt(attachment.id, `${path}.id`);
  stringAt(attachment.label, `${path}.label`);
  numberAt(attachment.words, `${path}.words`);
  stringAt(attachment.content, `${path}.content`);
  optionalStringAt(attachment.relativePath, `${path}.relativePath`);
  optionalStringAt(attachment.sourceUri, `${path}.sourceUri`);
  assertOptionalConfiguredResource(attachment.configuredResource, `${path}.configuredResource`);
  if (attachment.truncation !== undefined) {
    assertKeptWordTruncation(attachment.truncation, `${path}.truncation`);
  }
  assertOptionalLightboxTileMeta(attachment.lightboxTile, `${path}.lightboxTile`);
  assertWorkshopPastedTextRecord(attachment, path);
  assertWorkshopImageRecord(attachment, path);
  assertOptionalWorkshopSelectedTextMeta(attachment.selectedText, `${path}.selectedText`);
}

/** A Lightbox tile staged or sent as a message attachment (Lightbox Slice 4): display-safe ids and labels only. */
function assertOptionalLightboxTileMeta(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  const limits = WORKSHOP_LIGHTBOX_TILE_LIMITS;
  const meta = exactObject(value, path, ['boardId', 'tileId', 'kindLabel', 'quotes', 'sourceLabel']);
  boundedStringAt(meta.boardId, `${path}.boardId`, limits.idCharacters, false);
  boundedStringAt(meta.tileId, `${path}.tileId`, limits.idCharacters, false);
  boundedStringAt(meta.kindLabel, `${path}.kindLabel`, limits.labelCharacters, false);
  boundedStringAt(meta.sourceLabel, `${path}.sourceLabel`, limits.sourceLabelCharacters);
  if (!Number.isSafeInteger(meta.quotes) || (meta.quotes as number) < 1 || (meta.quotes as number) > limits.quotes) {
    shapeError(`${path}.quotes`, `a whole number from 1 to ${limits.quotes}`);
  }
}

function assertKeptWordTruncation(value: unknown, path: string): void {
  const truncation = exactObject(value, path, ['keptWords', 'totalWords']);
  numberAt(truncation.keptWords, `${path}.keptWords`);
  numberAt(truncation.totalWords, `${path}.totalWords`);
}

function assertOptionalConfiguredResource(value: unknown, path: string): void {
  if (value === undefined) {
    return;
  }
  const resource = exactObject(value, path, ['group', 'path']);
  if (typeof resource.group !== 'string' || !isContextPathGroup(resource.group)) {
    shapeError(`${path}.group`, 'known context resource group');
  }
  stringAt(resource.path, `${path}.path`);
}

function assertRevisions(value: unknown): void {
  const revisions = exactObject(
    value,
    'Workshop session state.revisions',
    ['excerpt', 'replacementCount', 'context'],
    [
      'pendingExcerpt',
      // Legacy, retired by ADR 2026-07-25. Still accepted so pre-lock
      // checkpoints parse; discarded on hydrate, never written again.
      'pendingExcerptChange',
      'pendingExcerptWithdrawal',
      'pendingContext'
    ]
  );
  numberAt(revisions.excerpt, 'Workshop session state.revisions.excerpt');
  numberAt(revisions.replacementCount, 'Workshop session state.revisions.replacementCount');
  numberAt(revisions.context, 'Workshop session state.revisions.context');
  optionalNumberAt(revisions.pendingExcerpt, 'Workshop session state.revisions.pendingExcerpt');
  if (revisions.pendingExcerptChange !== undefined) {
    enumAt(
      revisions.pendingExcerptChange,
      'Workshop session state.revisions.pendingExcerptChange',
      ['revised', 'added', 'repinned']
    );
  }
  if (
    revisions.pendingExcerptWithdrawal !== undefined &&
    revisions.pendingExcerptWithdrawal !== true
  ) {
    shapeError('Workshop session state.revisions.pendingExcerptWithdrawal', 'true when present');
  }
  optionalNumberAt(revisions.pendingContext, 'Workshop session state.revisions.pendingContext');
}

function assertCounters(value: unknown): void {
  const counters = exactObject(
    value,
    'Workshop session state.counters',
    ['attachment', 'threadArtifact', 'turn', 'todo'],
    // Optional since ADR 2026-07-22: pre-widget checkpoints have none.
    ['widgetConfig', 'standingDirective']
  );
  numberAt(counters.attachment, 'Workshop session state.counters.attachment');
  numberAt(counters.threadArtifact, 'Workshop session state.counters.threadArtifact');
  numberAt(counters.turn, 'Workshop session state.counters.turn');
  numberAt(counters.todo, 'Workshop session state.counters.todo');
  optionalNumberAt(counters.widgetConfig, 'Workshop session state.counters.widgetConfig');
  optionalNumberAt(
    counters.standingDirective,
    'Workshop session state.counters.standingDirective'
  );
}

function assertWidgetConfig(value: unknown, path: string, checkpoint: boolean): void {
  const config = exactObject(
    value,
    path,
    ['id', 'widgetId', 'revision', 'draft', 'createdAt'],
    ['clonedFromConfigId', 'committedTurnId', 'artifactId', 'directiveId']
  );
  stringAt(config.id, `${path}.id`);
  if (!isWorkshopWidgetId(config.widgetId)) {
    shapeError(`${path}.widgetId`, 'known Conversation Widget id');
  }
  numberAt(config.revision, `${path}.revision`);
  numberAt(config.createdAt, `${path}.createdAt`);
  optionalStringAt(config.clonedFromConfigId, `${path}.clonedFromConfigId`);
  optionalStringAt(config.committedTurnId, `${path}.committedTurnId`);
  optionalStringAt(config.artifactId, `${path}.artifactId`);
  optionalStringAt(config.directiveId, `${path}.directiveId`);
  if (!isPersistedWorkshopWidgetId(config.widgetId)) {
    shapeError(`${path}.widgetId`, 'a widget with a persisted config codec');
  }
  if (checkpoint) {
    assertWorkshopWidgetCheckpointDraftShape(config.widgetId, config.draft, `${path}.draft`);
  } else {
    assertWorkshopWidgetCurrentDraftShape(config.widgetId, config.draft, `${path}.draft`);
  }
}

function assertStandingDirective(value: unknown, path: string): void {
  const directive = exactObject(
    value,
    path,
    ['id', 'family', 'widgetId', 'widgetConfigId', 'revision', 'updatedAt']
  );
  stringAt(directive.id, `${path}.id`);
  enumAt(directive.family, `${path}.family`, ['lexical-gravity', 'prose-controller']);
  enumAt(directive.widgetId, `${path}.widgetId`, ['lexical-gravity', 'prose-controller']);
  stringAt(directive.widgetConfigId, `${path}.widgetConfigId`);
  numberAt(directive.revision, `${path}.revision`);
  numberAt(directive.updatedAt, `${path}.updatedAt`);
}

function assertWriterSources(value: unknown): void {
  const sources = exactObject(
    value,
    'Workshop session state.writerSources',
    ['host', 'tools', 'guests']
  );
  arrayOf(sources.host, 'Workshop session state.writerSources.host', assertContextSource);
  const tools = objectAt(sources.tools, 'Workshop session state.writerSources.tools');
  for (const [toolId, entries] of Object.entries(tools)) {
    if (!isWorkshopToolId(toolId)) {
      shapeError(`Workshop session state.writerSources.tools.${toolId}`, 'known Workshop tool id');
    }
    arrayOf(
      entries,
      `Workshop session state.writerSources.tools.${toolId}`,
      assertContextSource
    );
  }
  arrayOf(
    sources.guests,
    'Workshop session state.writerSources.guests',
    (guestValue, guestPath) => {
      const guest = exactObject(guestValue, guestPath, ['personaId', 'sources']);
      if (!isWorkshopPersonaId(guest.personaId)) {
        shapeError(`${guestPath}.personaId`, 'known Workshop persona id');
      }
      arrayOf(guest.sources, `${guestPath}.sources`, assertContextSource);
    }
  );
}

function assertContextSource(value: unknown, path: string): void {
  const source = exactObject(
    value,
    path,
    ['kind', 'origin', 'label', 'sizeChars', 'isEstimate', 'deliveredAt'],
    [
      'configuredResource',
      'promptTokensDelta',
      'excerptVersion',
      'stale',
      'artifactId',
      // Read-in provenance (ADR 2026-11-03 D4; additive, D9). A writer row
      // never carries the host-private `sourceFingerprint`: only a fetched
      // row in a conversation archive does, so the key is unknown here and
      // refused (PR #187 F-02).
      'turnId',
      'lineRange'
    ]
  );
  enumAt(source.kind, `${path}.kind`, CONTEXT_SOURCE_KINDS);
  enumAt(source.origin, `${path}.origin`, ['writer', 'host', 'tool']);
  stringAt(source.label, `${path}.label`);
  numberAt(source.sizeChars, `${path}.sizeChars`);
  booleanAt(source.isEstimate, `${path}.isEstimate`);
  numberAt(source.deliveredAt, `${path}.deliveredAt`);
  assertOptionalConfiguredResource(source.configuredResource, `${path}.configuredResource`);
  optionalNumberAt(source.promptTokensDelta, `${path}.promptTokensDelta`);
  optionalNumberAt(source.excerptVersion, `${path}.excerptVersion`);
  optionalBooleanAt(source.stale, `${path}.stale`);
  optionalStringAt(source.artifactId, `${path}.artifactId`);
  const fault = contextSourceProvenanceFault(source);
  if (fault) {
    shapeError(`${path}.${fault}`, CONTEXT_SOURCE_PROVENANCE_EXPECTED[fault]);
  }
}

const CONTEXT_SOURCE_PROVENANCE_EXPECTED = {
  turnId: 'a non-empty string',
  lineRange: 'positive integer lines { start, end } with start <= end',
  // Unreachable while the key is refused above; kept so the record stays total.
  sourceFingerprint: 'absent on a writer-source row'
} as const;

function assertTurn(value: unknown, path: string, checkpoint: boolean): void {
  const turn = exactObject(
    value,
    path,
    ['id', 'role', 'kind', 'participant', 'artifact', 'excerptVersion', 'content', 'timestamp'],
    [
      'toolId',
      'toolLabel',
      'personaId',
      'personaLabel',
      'reportTurnId',
      'capability',
      'analysisInputs',
      'actionableFindings',
      'messageAttachments',
      'usage',
      'serviceTiers',
      'inferenceCalls',
      'replyPartStarts',
      'citations',
      'truncated',
      // Model stamps (ADR 2026-11-03 D7; additive, D9).
      'model',
      'behavior',
      'behaviorTransition',
      // Conversation Widgets (ADR 2026-07-22).
      'widgetCommit',
      'widgetRecommendation',
      'standingDirectiveChange',
      // Project memory (ADR 2026-11-04 D6, D7; additive, no version bump).
      'memoryProposals',
      // A development checkpoint's single card (Slice 6b): checked, then normalized; refused in the current shape.
      'memoryProposal',
      // Persona file edits (ADR 2026-11-05 D8; additive, no version bump in this slice).
      'fileEditProposals',
      // A reply's edit offers (ADR 2026-11-10 D8; additive, no version bump in this slice).
      'editOffers',
      // A press and its answer (ADR 2026-11-10 D3; additive).
      'editOfferRequest',
      'editOfferAnswer',
      'projectMemoryReceipt',
      // Project memory's delivery record (ADR 2026-11-04 D14; additive).
      'projectMemoryDelivery',
      // Reactions' delivery record (ADR 2026-11-07 D6; additive).
      'reactionDelivery',
      // What became of a reply's trailers (ADR 2026-11-17 D13; additive, host-only).
      'trailerOutcomes',
      // The writer dismissed its warning (ADR 2026-12-04 D2; additive).
      'trailerWarningDismissed',
      // A retry's kept frames, its ask and its answer (ADR 2026-12-04 D4, D5; additive).
      'droppedTrailerFrames', 'trailerRetryRequest', 'trailerRetryAnswer',
      // A persona's to-do receipt (ADR 2026-11-19 D8; additive).
      'todoStatusChanges',
      // A persona's context-paths card (ADR 2026-11-19 D27; additive).
      'locationsProposal',
      'highlights', 'goToTurn',
      // A saved session's link (ADR 2026-12-04 D12; additive).
      'goToSavedSession',
      // An unsaved open tab's link (ADR 2026-10-05, amendment 2026-12-29 T6; additive).
      'goToOpenTab',
      // A persona's suggested next message (ADR 2026-12-04, addendum 2026-12-09, N4; additive).
      'nextPrompt',
      // Why a tool report has no saved copy (ADR 2026-12-15 D4b; additive).
      'reportNotSaved',
      // A persona's passage-search card, a delivery's request turn and its receipt (ADR 2026-11-20 D17–D19a; additive).
      'categorySearchRequest', 'categorySearchResults', 'categorySearchDelivery',
      'draftEditRun',
      'reportBatch',
      'readAloudRequest', 'readAloudAudio',
      'passageSearchRequest',
      'passageSearchResults',
      'passageSearchDelivery',
      // A reaction-only reply (ADR 2026-11-07 R1; additive), and one whose reaction was dropped (PR #247 M1).
      'reactionOnly',
      'noMessage'
    ]
  );
  stringAt(turn.id, `${path}.id`);
  enumAt(turn.role, `${path}.role`, ['user', 'assistant', 'system']);
  enumAt(turn.kind, `${path}.kind`, ['tool_run', 'message', 'divider']);
  enumAt(turn.participant, `${path}.participant`, ['writer', 'host', 'guest', 'tool', 'session']);
  enumAt(turn.artifact, `${path}.artifact`, WORKSHOP_TURN_ARTIFACTS);
  numberAt(turn.excerptVersion, `${path}.excerptVersion`);
  stringAt(turn.content, `${path}.content`);
  numberAt(turn.timestamp, `${path}.timestamp`);
  if (turn.toolId !== undefined && !isWorkshopToolId(turn.toolId)) {
    shapeError(`${path}.toolId`, 'known Workshop tool id');
  }
  optionalStringAt(turn.toolLabel, `${path}.toolLabel`);
  if (turn.personaId !== undefined && !isWorkshopPersonaId(turn.personaId)) {
    shapeError(`${path}.personaId`, 'known Workshop persona id');
  }
  optionalStringAt(turn.personaLabel, `${path}.personaLabel`);
  optionalStringAt(turn.reportTurnId, `${path}.reportTurnId`);
  if (turn.capability !== undefined) {
    assertCapability(turn.capability, `${path}.capability`);
  }
  if (turn.analysisInputs !== undefined) {
    const inputs = exactObject(
      turn.analysisInputs,
      `${path}.analysisInputs`,
      ['excerpt', 'context']
    );
    assertAnalysisInputProvenance(inputs.excerpt, `${path}.analysisInputs.excerpt`);
    assertAnalysisInputProvenance(inputs.context, `${path}.analysisInputs.context`);
  }
  if (turn.actionableFindings !== undefined) {
    arrayOf(turn.actionableFindings, `${path}.actionableFindings`, assertFinding);
  }
  if (turn.messageAttachments !== undefined) {
    arrayOf(
      turn.messageAttachments,
      `${path}.messageAttachments`,
      assertMessageAttachmentSnapshot
    );
  }
  if (turn.replyPartStarts !== undefined && (turn.role !== 'assistant'
    || (turn.participant !== 'host' && turn.participant !== 'guest')
    || (turn.artifact !== 'persona_message' && turn.artifact !== 'persona_synthesis')
    || turn.reactionOnly === true || turn.noMessage === true || turn.editOfferAnswer !== undefined
    || typeof turn.content !== 'string' || !isWorkshopReplyPartStarts(turn.content, turn.replyPartStarts)
    || parseWorkshopReplyParts(turn.content).content !== turn.content)) {
    shapeError(`${path}.replyPartStarts`, 'bounded part starts on a persona reply');
  }
  if (turn.inferenceCalls !== undefined) {
    const key = `${path}.inferenceCalls`;
    if (turn.role !== 'assistant') shapeError(key, 'billing evidence on an assistant turn');
    assertWorkshopInferenceCalls(turn.inferenceCalls, key);
  }
  if (turn.serviceTiers !== undefined) {
    const key = `${path}.serviceTiers`;
    if (turn.role !== 'assistant') shapeError(key, 'a service tier record on an assistant turn');
    const tiers = exactObject(turn.serviceTiers, key, ['served'], ['requested', 'unreported', 'standardFallback']);
    if (tiers.requested !== undefined) enumAt(tiers.requested, `${key}.requested`, MODEL_SERVICE_TIERS);
    if (tiers.unreported !== undefined && tiers.unreported !== true) shapeError(`${key}.unreported`, 'true');
    arrayOf(tiers.served, `${key}.served`, (tier, label) => enumAt(tier, label, MODEL_SERVICE_TIERS));
    if (!Array.isArray(tiers.served) || (tiers.served.length === 0 && tiers.unreported !== true) || new Set(tiers.served).size !== tiers.served.length) {
      shapeError(`${key}.served`, 'one entry per served tier');
    }
    if (tiers.standardFallback !== undefined) {
      enumAt(tiers.standardFallback, `${key}.standardFallback`, ['capacity', 'unsupported']);
    }
  }
  if (turn.usage !== undefined) {
    assertTokenUsage(turn.usage, `${path}.usage`);
  }
  if (turn.citations !== undefined) {
    arrayOf(turn.citations, `${path}.citations`, assertCitation);
  }
  optionalBooleanAt(turn.truncated, `${path}.truncated`);
  if (turn.model !== undefined) {
    if (turn.role !== 'assistant') {
      shapeError(`${path}.model`, 'a stamp on an assistant turn');
    }
    assertWorkshopTurnModel(turn.model, `${path}.model`);
  }
  if (turn.behavior !== undefined) {
    assertBehavior(turn.behavior, `${path}.behavior`);
  }
  if (turn.behaviorTransition !== undefined) {
    assertBehaviorTransition(turn.behaviorTransition, `${path}.behaviorTransition`);
  }
  if (turn.widgetCommit !== undefined) {
    assertTurnWidgetCommit(turn.widgetCommit, `${path}.widgetCommit`);
  }
  if (turn.widgetRecommendation !== undefined) {
    if (!checkpoint && turn.participant !== 'host' && turn.participant !== 'guest') {
      shapeError(`${path}.widgetRecommendation`, 'a host or guest persona recommendation');
    }
    assertTurnWidgetRecommendation(turn.widgetRecommendation, `${path}.widgetRecommendation`);
  }
  if (turn.projectMemoryDelivery !== undefined) {
    assertWorkshopProjectMemoryDeliveryShape(turn.projectMemoryDelivery, `${path}.projectMemoryDelivery`, turn);
  }
  if (turn.reactionDelivery !== undefined) {
    assertWorkshopReactionDeliveryShape(turn.reactionDelivery, `${path}.reactionDelivery`, turn);
  }
  if (turn.trailerOutcomes !== undefined) {
    assertWorkshopTrailerOutcomesShape(turn.trailerOutcomes, `${path}.trailerOutcomes`, turn);
  }
  if (turn.trailerWarningDismissed !== undefined) {
    assertWorkshopTrailerWarningDismissedShape(turn.trailerWarningDismissed, `${path}.trailerWarningDismissed`, turn);
  }
  if (turn.droppedTrailerFrames !== undefined) {
    assertWorkshopDroppedTrailerFramesShape(turn.droppedTrailerFrames, `${path}.droppedTrailerFrames`, turn);
  }
  if (turn.trailerRetryRequest !== undefined) {
    assertWorkshopTrailerRetryRequestShape(turn.trailerRetryRequest, `${path}.trailerRetryRequest`, turn);
  }
  if (turn.trailerRetryAnswer !== undefined) {
    assertWorkshopTrailerRetryAnswerShape(turn.trailerRetryAnswer, `${path}.trailerRetryAnswer`, turn);
  }
  if (turn.locationsProposal !== undefined) {
    assertWorkshopLocationsProposalShape(turn.locationsProposal, `${path}.locationsProposal`, turn);
  }
  if (turn.goToTurn !== undefined) {
    const at = `${path}.goToTurn`;
    const target = exactObject(turn.goToTurn, at, ['ref']);
    if (turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest')
      || typeof target.ref !== 'string' || !parseWorkshopCurrentTurnRef(target.ref)) {
      shapeError(at, 'a canonical current-room search ref on a persona reply');
    }
  }
  // A saved session's link and an unsaved open tab's have one shape: ids, on a persona reply.
  for (const field of ['goToSavedSession', 'goToOpenTab'] as const) {
    if (turn[field] === undefined) { continue; }
    const at = `${path}.${field}`;
    const target = exactObject(turn[field], at, ['sessionId'], ['turnId']);
    const ref = typeof target.sessionId === 'string' && (target.turnId === undefined || typeof target.turnId === 'string')
      ? parseWorkshopSavedTurnRef(target.turnId === undefined ? target.sessionId : `${target.sessionId}/${target.turnId}`)
      : undefined;
    if (turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest') || !ref
      || ref.sessionId !== target.sessionId || ref.turnId !== target.turnId) {
      shapeError(at, 'a session id, and a turn id when present, on a persona reply');
    }
  }
  // One link a reply. Only pairs with the new field are refused: no released session can hold one.
  if (turn.goToOpenTab !== undefined && (turn.goToTurn !== undefined || turn.goToSavedSession !== undefined)) {
    shapeError(`${path}.goToOpenTab`, 'the only link on its reply');
  }
  if (turn.reportNotSaved !== undefined
    && (turn.artifact !== 'tool_report' || turn.role !== 'assistant' || !isReportNotSavedReason(turn.reportNotSaved))) {
    shapeError(`${path}.reportNotSaved`, 'a known reason, on a tool report');
  }
  if (turn.nextPrompt !== undefined) {
    const at = `${path}.nextPrompt`;
    const suggestion = exactObject(turn.nextPrompt, at, ['text']);
    if (turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest')
      || typeof suggestion.text !== 'string' || suggestion.text !== decodeWorkshopNextPrompt(suggestion.text)
      || !isWorkshopNextPromptWithinBounds(suggestion.text)) {
      shapeError(at, 'a trimmed suggestion within its bounds, on a persona reply');
    }
  }
  if (turn.highlights !== undefined) {
    assertWorkshopHighlightRecord(turn, path);
  }
  assertWorkshopPassageSearchShapes(turn, path);
  assertWorkshopCategorySearchShapes(turn, path);
  assertWorkshopDraftEditShape(turn, path);
  assertReportBatchShape(turn, path);
  assertWorkshopReadAloudShapes(turn, path);
  if (turn.todoStatusChanges !== undefined) {
    assertWorkshopTodoStatusChangesShape(turn.todoStatusChanges, `${path}.todoStatusChanges`, turn);
  }
  if (turn.reactionOnly !== undefined) {
    assertWorkshopReactionOnlyShape(turn.reactionOnly, `${path}.reactionOnly`, turn);
  }
  if (turn.noMessage !== undefined) {
    assertWorkshopNoMessageShape(turn.noMessage, `${path}.noMessage`, turn);
  }
  if (turn.standingDirectiveChange !== undefined) {
    assertStandingDirectiveChange(
      turn.standingDirectiveChange,
      `${path}.standingDirectiveChange`
    );
  }
  assertWorkshopMemoryProposalShape(turn, path, checkpoint);
  assertWorkshopFileEditProposalShape(turn, path, checkpoint);
  assertWorkshopEditOfferShape(turn, path, checkpoint);
  assertWorkshopEditOfferPressShape(turn, path, checkpoint);
  assertWorkshopMemoryReceiptShape(turn, path);
}

function assertTurnWidgetCommit(value: unknown, path: string): void {
  const raw = objectAt(value, path);
  if (raw.rail === 'thread-artifact') {
    const commit = exactObject(
      raw,
      path,
      ['widgetId', 'widgetConfigId', 'rail', 'artifactId', 'selectionCount']
    );
    if (!isWorkshopWidgetId(commit.widgetId)) {
      shapeError(`${path}.widgetId`, 'known Conversation Widget id');
    }
    stringAt(commit.widgetConfigId, `${path}.widgetConfigId`);
    stringAt(commit.artifactId, `${path}.artifactId`);
    numberAt(commit.selectionCount, `${path}.selectionCount`);
    return;
  }
  const commit = exactObject(
    raw,
    path,
    ['widgetId', 'widgetConfigId', 'rail', 'directiveId', 'revision']
  );
  enumAt(commit.rail, `${path}.rail`, ['standing']);
  enumAt(commit.widgetId, `${path}.widgetId`, ['lexical-gravity', 'prose-controller']);
  stringAt(commit.widgetConfigId, `${path}.widgetConfigId`);
  stringAt(commit.directiveId, `${path}.directiveId`);
  numberAt(commit.revision, `${path}.revision`);
}

function assertStandingDirectiveChange(value: unknown, path: string): void {
  const change = exactObject(
    value,
    path,
    ['action', 'family', 'widgetId', 'directiveId', 'widgetConfigId', 'revision']
  );
  enumAt(change.action, `${path}.action`, ['installed', 'shifted', 'removed']);
  enumAt(change.family, `${path}.family`, ['lexical-gravity', 'prose-controller']);
  enumAt(change.widgetId, `${path}.widgetId`, ['lexical-gravity', 'prose-controller']);
  stringAt(change.directiveId, `${path}.directiveId`);
  stringAt(change.widgetConfigId, `${path}.widgetConfigId`);
  numberAt(change.revision, `${path}.revision`);
}

function assertTurnWidgetRecommendation(value: unknown, path: string): void {
  const recommendation = exactObject(value, path, ['widgetId'], ['seed']);
  // Persisted recommendations are deliberately catalog-bound, not route-policy-bound:
  // a staged build must not write a session that the shipped codec cannot reopen.
  if (!isLiveWorkshopWidgetId(recommendation.widgetId)) {
    shapeError(`${path}.widgetId`, 'live Conversation Widget id');
  }
  if (recommendation.widgetId === 'show-vs-tell') {
    // Unlike the older arms, this recommendation is meaningless without its
    // seed: the beat and the declared "same" are the whole payload.
    assertShowVsTellRecommendationSeedShape(recommendation.seed, `${path}.seed`);
    return;
  }
  if (recommendation.seed === undefined) return;
  if (recommendation.widgetId === 'gesture-playground') {
    assertGesturePlaygroundRecommendationSeedShape(recommendation.seed, `${path}.seed`);
    return;
  }
  if (recommendation.widgetId === 'lexical-gravity') {
    assertLexicalGravityRecommendationSeedShape(recommendation.seed, `${path}.seed`);
    return;
  }
  if (recommendation.widgetId === 'creative-variations') {
    assertCreativeVariationsRecommendationSeedShape(recommendation.seed, `${path}.seed`);
    return;
  }
  shapeError(`${path}.widgetId`, 'a widget with a recommendation codec');
}

function assertCitation(value: unknown, path: string): void {
  const citation = exactObject(value, path, ['url'], ['title', 'startIndex', 'endIndex']);
  stringAt(citation.url, `${path}.url`);
  if (!isHttpUrl(citation.url)) {
    throw new Error(`${path}.url must be a complete HTTP(S) URL`);
  }
  optionalStringAt(citation.title, `${path}.title`);
  optionalNumberAt(citation.startIndex, `${path}.startIndex`);
  optionalNumberAt(citation.endIndex, `${path}.endIndex`);
}

function assertAnalysisInputProvenance(value: unknown, path: string): void {
  const input = exactObject(
    value,
    path,
    ['mode', 'material', 'chosenBy', 'words'],
    ['truncation']
  );
  enumAt(input.mode, `${path}.mode`, ['inherit', 'prepend', 'replace', 'omit']);
  stringAt(input.material, `${path}.material`);
  stringAt(input.chosenBy, `${path}.chosenBy`);
  numberAt(input.words, `${path}.words`);
  optionalStringAt(input.truncation, `${path}.truncation`);
}

function assertCapability(value: unknown, path: string): void {
  // `invokedBy` is optional at the SHAPE layer only: checkpoints written
  // before Sprint 13C lack it, and hydration migration stamps the host
  // principal (the sole possible invoker back then). Current code always
  // writes it.
  const capability = exactObject(
    value,
    path,
    ['operation', 'status', 'requestSummary', 'requestedByPersonaId'],
    ['metadata', 'invokedBy', 'publishedWithTurnId']
  );
  enumAt(capability.operation, `${path}.operation`, WORKSHOP_CAPABILITY_OPERATIONS);
  enumAt(
    capability.status,
    `${path}.status`,
    ['success', 'partial', 'failed', 'cancelled', 'rejected']
  );
  stringAt(capability.requestSummary, `${path}.requestSummary`);
  if (!isWorkshopPersonaId(capability.requestedByPersonaId)) {
    shapeError(`${path}.requestedByPersonaId`, 'known Workshop persona id');
  }
  if (capability.invokedBy !== undefined) {
    assertCapabilityPrincipal(capability.invokedBy, `${path}.invokedBy`);
  }
  optionalStringAt(capability.publishedWithTurnId, `${path}.publishedWithTurnId`);
  if (capability.metadata !== undefined) {
    jsonObjectAt(capability.metadata, `${path}.metadata`);
  }
}

function assertCapabilityPrincipal(value: unknown, path: string): void {
  const principal = exactObject(value, path, ['kind'], ['personaId']);
  enumAt(principal.kind, `${path}.kind`, ['host', 'personaGuest']);
  if (principal.kind === 'personaGuest') {
    if (!isWorkshopPersonaId(principal.personaId)) {
      shapeError(`${path}.personaId`, 'known Workshop persona id');
    }
  } else if (principal.personaId !== undefined) {
    shapeError(`${path}.personaId`, 'absent for a host principal');
  }
}

function assertFinding(value: unknown, path: string): void {
  const finding = exactObject(value, path, ['key', 'text', 'ordinal'], ['priority']);
  stringAt(finding.key, `${path}.key`);
  stringAt(finding.text, `${path}.text`);
  numberAt(finding.ordinal, `${path}.ordinal`);
  if (finding.priority !== undefined) {
    enumAt(finding.priority, `${path}.priority`, ['high', 'medium', 'low']);
  }
}

function assertMessageAttachmentSnapshot(value: unknown, path: string): void {
  const attachment = exactObject(
    value,
    path,
    ['id', 'label', 'words'],
    ['relativePath', 'configuredResource', 'truncation', 'lightboxTile', 'selectedText', 'pastedText', 'image']
  );
  stringAt(attachment.id, `${path}.id`);
  stringAt(attachment.label, `${path}.label`);
  numberAt(attachment.words, `${path}.words`);
  optionalStringAt(attachment.relativePath, `${path}.relativePath`);
  assertOptionalConfiguredResource(attachment.configuredResource, `${path}.configuredResource`);
  if (attachment.truncation !== undefined) {
    assertKeptWordTruncation(attachment.truncation, `${path}.truncation`);
  }
  assertOptionalLightboxTileMeta(attachment.lightboxTile, `${path}.lightboxTile`);
  assertWorkshopPastedTextRecord(attachment, path);
  assertWorkshopImageRecord(attachment, path);
  assertOptionalWorkshopSelectedTextMeta(attachment.selectedText, `${path}.selectedText`);
}

function assertTokenUsage(value: unknown, path: string): void {
  const usage = exactObject(
    value,
    path,
    ['promptTokens', 'completionTokens', 'totalTokens'],
    ['requestCount', 'costUsd', 'isEstimate', 'cachedTokens', 'cacheWriteTokens']
  );
  numberAt(usage.promptTokens, `${path}.promptTokens`);
  numberAt(usage.completionTokens, `${path}.completionTokens`);
  numberAt(usage.totalTokens, `${path}.totalTokens`);
  optionalNumberAt(usage.requestCount, `${path}.requestCount`);
  optionalNumberAt(usage.costUsd, `${path}.costUsd`);
  optionalBooleanAt(usage.isEstimate, `${path}.isEstimate`);
  for (const field of ['cachedTokens', 'cacheWriteTokens'] as const) {
    const tokens = usage[field];
    if (tokens !== undefined && (
      typeof tokens !== 'number' || !Number.isSafeInteger(tokens) || tokens < 0
    )) {
      shapeError(`${path}.${field}`, 'non-negative safe integer');
    }
  }
}

function assertBehavior(value: unknown, path: string): void {
  const behavior = exactObject(
    value,
    path,
    [
      'interactionMode',
      'expressionLevel',
      'relationalDepth',
      'carryCuesThroughSession'
    ],
    // Development-checkpoint compatibility: 02B-A added this behavior stamp.
    ['proactiveAssistance']
  );
  if (!isWorkshopInteractionMode(behavior.interactionMode)) {
    shapeError(`${path}.interactionMode`, 'valid Workshop interaction mode');
  }
  if (!isWorkshopPersonaExpressionLevel(behavior.expressionLevel)) {
    shapeError(`${path}.expressionLevel`, 'valid Workshop expression level');
  }
  if (!isWorkshopRelationalDepth(behavior.relationalDepth)) {
    shapeError(`${path}.relationalDepth`, 'valid Workshop relational depth');
  }
  booleanAt(behavior.carryCuesThroughSession, `${path}.carryCuesThroughSession`);
  optionalBooleanAt(behavior.proactiveAssistance, `${path}.proactiveAssistance`);
}

function assertLastCommittedBehavior(value: unknown, path: string): void {
  const behavior = exactObject(
    value,
    path,
    ['interactionMode', 'expressionLevel', 'relationalDepth']
  );
  if (!isWorkshopInteractionMode(behavior.interactionMode)) {
    shapeError(`${path}.interactionMode`, 'valid Workshop interaction mode');
  }
  if (!isWorkshopPersonaExpressionLevel(behavior.expressionLevel)) {
    shapeError(`${path}.expressionLevel`, 'valid Workshop expression level');
  }
  if (!isWorkshopRelationalDepth(behavior.relationalDepth)) {
    shapeError(`${path}.relationalDepth`, 'valid Workshop relational depth');
  }
}

function assertBehaviorTransition(value: unknown, path: string): void {
  const transition = exactObject(value, path, ['from', 'to', 'reason']);
  assertLastCommittedBehavior(transition.from, `${path}.from`);
  assertLastCommittedBehavior(transition.to, `${path}.to`);
  if (transition.reason !== 'writer-selected') {
    shapeError(`${path}.reason`, 'writer-selected');
  }
}

function assertParticipants(value: unknown): void {
  const participants = exactObject(
    value,
    'Workshop session state.participants',
    ['host', 'toolSidecars', 'personaGuests', 'chatTarget']
  );
  const host = exactObject(
    participants.host,
    'Workshop session state.participants.host',
    ['personaId'],
    ['conversationKey', 'lastSeenRoomTurnId']
  );
  if (!isWorkshopPersonaId(host.personaId)) {
    shapeError('Workshop session state.participants.host.personaId', 'known Workshop persona id');
  }
  if (host.conversationKey !== undefined && host.conversationKey !== 'host') {
    shapeError('Workshop session state.participants.host.conversationKey', 'host');
  }
  optionalStringAt(
    host.lastSeenRoomTurnId,
    'Workshop session state.participants.host.lastSeenRoomTurnId'
  );
  arrayOf(
    participants.toolSidecars,
    'Workshop session state.participants.toolSidecars',
    (sidecarValue, sidecarPath) => {
      const sidecar = exactObject(
        sidecarValue,
        sidecarPath,
        ['toolId', 'conversationKey', 'latestReportTurnId'],
        ['deliveredToHostThroughTurnId']
      );
      if (!isWorkshopToolId(sidecar.toolId)) {
        shapeError(`${sidecarPath}.toolId`, 'known Workshop tool id');
      }
      stringAt(sidecar.conversationKey, `${sidecarPath}.conversationKey`);
      stringAt(sidecar.latestReportTurnId, `${sidecarPath}.latestReportTurnId`);
      optionalStringAt(
        sidecar.deliveredToHostThroughTurnId,
        `${sidecarPath}.deliveredToHostThroughTurnId`
      );
    }
  );
  arrayOf(
    participants.personaGuests,
    'Workshop session state.participants.personaGuests',
    (guestValue, guestPath) => {
      const guest = exactObject(
        guestValue,
        guestPath,
        ['personaId', 'liveness'],
        [
          'conversationKey',
          'lastSeenRoomTurnId',
          'lastSeenHostTurnId',
          'deliveredToHostThroughTurnId'
        ]
      );
      if (!isWorkshopPersonaId(guest.personaId)) {
        shapeError(`${guestPath}.personaId`, 'known Workshop persona id');
      }
      enumAt(guest.liveness, `${guestPath}.liveness`, ['live', 'disposed']);
      optionalStringAt(guest.conversationKey, `${guestPath}.conversationKey`);
      optionalStringAt(guest.lastSeenRoomTurnId, `${guestPath}.lastSeenRoomTurnId`);
      optionalStringAt(guest.lastSeenHostTurnId, `${guestPath}.lastSeenHostTurnId`);
      optionalStringAt(
        guest.deliveredToHostThroughTurnId,
        `${guestPath}.deliveredToHostThroughTurnId`
      );
    }
  );
  assertChatTarget(participants.chatTarget, 'Workshop session state.participants.chatTarget');
}

function assertChatTarget(value: unknown, path: string): void {
  const target = objectAt(value, path);
  if (target.kind === 'host') {
    exactKeys(target, path, ['kind']);
    return;
  }
  if (target.kind === 'tool') {
    exactKeys(target, path, ['kind', 'toolId']);
    if (!isWorkshopToolId(target.toolId)) {
      shapeError(`${path}.toolId`, 'known Workshop tool id');
    }
    return;
  }
  if (target.kind === 'personaGuest') {
    exactKeys(target, path, ['kind', 'personaId']);
    if (!isWorkshopPersonaId(target.personaId)) {
      shapeError(`${path}.personaId`, 'known Workshop persona id');
    }
    return;
  }
  shapeError(`${path}.kind`, 'host, tool, or personaGuest');
}

function assertStoredTodo(value: unknown, path: string): void {
  const todo = exactObject(
    value,
    path,
    ['id', 'text', 'status', 'source', 'createdAt'],
    ['priority', 'writerEdit', 'closedBy']
  );
  stringAt(todo.id, `${path}.id`);
  stringAt(todo.text, `${path}.text`);
  enumAt(todo.status, `${path}.status`, ['open', 'completed', 'dismissed']);
  if (todo.priority !== undefined) {
    enumAt(todo.priority, `${path}.priority`, ['high', 'medium', 'low']);
  }
  assertTodoSource(todo.source, `${path}.source`);
  numberAt(todo.createdAt, `${path}.createdAt`);
  if (todo.writerEdit !== undefined) {
    const writerEdit = exactObject(
      todo.writerEdit,
      `${path}.writerEdit`,
      ['originalText', 'editedAt']
    );
    stringAt(writerEdit.originalText, `${path}.writerEdit.originalText`);
    numberAt(writerEdit.editedAt, `${path}.writerEdit.editedAt`);
  }
  if (todo.closedBy !== undefined) {
    assertWorkshopTodoClosedByShape(todo.closedBy, `${path}.closedBy`);
  }
}

function assertTodoSource(value: unknown, path: string): void {
  const source = objectAt(value, path);
  const baseRequired = [
    'kind',
    'turnId',
    'participantLabel',
    'findingKey',
    'findingText',
    'excerptVersion'
  ];
  if (source.kind === 'tool_report') {
    exactKeys(source, path, [...baseRequired, 'toolId']);
    if (!isWorkshopToolId(source.toolId)) {
      shapeError(`${path}.toolId`, 'known Workshop tool id');
    }
  } else if (source.kind === 'host_turn') {
    exactKeys(source, path, [...baseRequired, 'personaId'], ['upstreamReportTurnId']);
    if (!isWorkshopPersonaId(source.personaId)) {
      shapeError(`${path}.personaId`, 'known Workshop persona id');
    }
    optionalStringAt(source.upstreamReportTurnId, `${path}.upstreamReportTurnId`);
  } else if (source.kind === 'guest_turn') {
    exactKeys(source, path, [...baseRequired, 'personaId']);
    if (!isWorkshopPersonaId(source.personaId)) {
      shapeError(`${path}.personaId`, 'known Workshop persona id');
    }
  } else {
    shapeError(`${path}.kind`, 'tool_report, host_turn, or guest_turn');
  }
  stringAt(source.turnId, `${path}.turnId`);
  stringAt(source.participantLabel, `${path}.participantLabel`);
  stringAt(source.findingKey, `${path}.findingKey`);
  stringAt(source.findingText, `${path}.findingText`);
  numberAt(source.excerptVersion, `${path}.excerptVersion`);
}
