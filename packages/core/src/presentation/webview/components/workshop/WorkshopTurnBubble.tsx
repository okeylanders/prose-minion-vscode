/**
 * WorkshopTurnBubble — one completed entry in the Workshop thread
 * (PR #67 review #6: extracted from WorkshopApp's renderTurn).
 *
 * Tool-run user turns render as a compact request chip; free-text user turns
 * (Sprint 3) as a plain-text message bubble — the user's own words, shown
 * verbatim rather than markdown-rendered. Assistant turns are a card with
 * the tool (or "Follow-up") eyebrow, usage footer, optional truncation
 * notice, and the markdown body. Memoized: turns are immutable once
 * appended, so a bubble never needs to re-render after it first paints —
 * only the live streaming bubble rides the token clock.
 */

import { reportNotSavedLine } from '@shared/constants/reportNotSavedWords';
import { WorkshopDraftEditCard } from './draftEdit/WorkshopDraftEditCard';
import { WorkshopReadAloudCard } from './readAloud/WorkshopReadAloudCard';
import { WorkshopReportBatchCard } from './reportBatch/WorkshopReportBatchCard';
import type { WorkshopDraftEditControls } from '@hooks/domain/workshop/useWorkshopDraftEdit';
import type { WorkshopReadAloudControls } from '@hooks/domain/workshop/useWorkshopReadAloud';
import type { WorkshopReportBatchControls } from '@hooks/domain/workshop/useWorkshopReportBatch';
import { WorkshopTurnImages, type WorkshopTurnImageControls } from '@components/workshop/WorkshopTurnImages';
import { WorkshopRoomSearchResults, type WorkshopRoomSearchNavigation } from './WorkshopRoomSearchResults';
import { modelTierFallbackNotice } from '@shared/utils/modelTierFallback';
import { WorkshopTurnUsage } from './WorkshopTurnUsage';
import { WorkshopTurnTime } from './WorkshopTurnTime';
import { WorkshopReplyGroup } from './WorkshopReplyGroup';
import { workshopReplyParts } from '@/utils/workshopReplyParts';
import type { WorkshopMessageAttachmentSnapshot } from '@messages';
import type { WorkshopHighlightAction } from '@hooks/domain/workshop/useWorkshopHighlightAction';
import * as React from 'react';
import { Icon, type IconName } from '@components/shared/Icon';
import { WorkshopTrailerWarning, type WorkshopTrailerWarningControls } from './trailerWarning/WorkshopTrailerWarning';
import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { WORKSHOP_REPLY_FENCED_BLOCKS } from './drawings/workshopReplyFencedBlocks';
import {
  WorkshopPersonaId,
  WorkshopThreadArtifactWidgetCommit,
  WorkshopToolId,
  WorkshopTurn,
  WorkshopTurnRewindability,
  WorkshopWidgetConfigSummary,
  citationDisplayLabel
} from '@messages';
import { WorkshopQuickActionBar } from './WorkshopQuickActionBar';
import { WorkshopBookmarkToggle } from './WorkshopBookmarkToggle';
import { type WorkshopReactionControls, WorkshopTurnReactionCorner } from './reactions/WorkshopTurnReactions';
import { WorkshopReactionOnlyLine } from './reactions/WorkshopReactionOnlyLine';
import { WorkshopWriterMessage } from './reactions/WorkshopWriterMessage';
import { WorkshopMemoryReceiptLine, WorkshopTurnMemoryCards, workshopSaveToMemoryAction, type WorkshopTurnMemoryControls } from './memory/WorkshopTurnMemory';
import { WorkshopTurnFileEdits } from './fileEdits/WorkshopTurnFileEdits';
import { WorkshopTodoReceipt, type WorkshopTodoReceiptControls } from './todos/WorkshopTodoReceipt';
import { WorkshopLocationsProposalCard, type WorkshopLocationsProposalControls } from './locations/WorkshopLocationsProposalCard';
import { WorkshopPaidSearchCard, WorkshopPassageSearchResultsLine, type WorkshopPassageSearchControls } from './passageSearch/WorkshopPassageSearchCard';
import { WorkshopTurnFoot } from './editOffers/WorkshopTurnFoot';
import type { WorkshopSavedSessionOpenControls } from './editOffers/WorkshopSavedSessionChip';
import type { WorkshopEditOfferControls } from './editOffers/WorkshopEditOfferChip';
import { WorkshopEditOfferAnswerLine, WorkshopEditOfferRequestLine } from './editOffers/WorkshopEditOfferLines';
import type { WorkshopFileEditControls } from './fileEdits/WorkshopFileEditCard';
import { isWorkshopBookmarkableTurn } from '@shared/constants/workshopBookmarks';
import { workshopToolIcon } from './workshopToolIcons';
import { WORKSHOP_WIDGET_ICONS } from './workshopWidgetIcons';
import { workshopPersonaLabel } from '@shared/constants/workshopPersonas';
import { workshopAttachmentSize, workshopAttachmentTitle } from '@components/workshop/workshopAttachmentPills';
import {
  workshopWidgetLabel,
  workshopWidgetSelectionUnitLabel
} from '@shared/constants/workshopWidgets';
import { workshopRewindUnavailableReason } from '@shared/constants/workshopRewind';
import { workshopRawModelId, workshopTurnModelTitle } from '@utils/workshop/workshopTurnModelNote';
import { workshopTurnModelLabel } from '@shared/workshop/workshopTurnModelLabel';
import { workshopCapabilityArtifactLabel } from '@shared/constants/workshopCapabilityLabels';
import {
  workshopCapabilityFamily,
  type WorkshopCapabilityOperation
} from '@shared/types/workshopCapabilities';

interface WorkshopTurnBubbleProps {
  turn: WorkshopTurn;
  writerName?: string;
  quickActionToolId: WorkshopToolId | null;
  quickActionsDisabled?: boolean;
  canTalkDirectly?: boolean;
  promotedFindingKeys?: ReadonlySet<string>;
  findingsStale?: boolean;
  onQuickAction: (toolId: WorkshopToolId, reportTurnId: string, label: string) => void;
  onTalkDirectly: (toolId: WorkshopToolId) => void;
  onAddTodo?: (sourceTurnId: string, findingKey: string) => void;
  onCopy: (content: string, turn: WorkshopTurn) => void;
  onSave: (content: string, turn: WorkshopTurn) => void;
  /**
   * Chip click on a committed widget turn (ADR 2026-07-22): re-opens the
   * exact Draft for clone-and-recommit. Presentation-only — the model never
   * sees the chip.
   */
  onOpenWidgetConfig?: (widgetConfigId: string) => void;
  /**
   * The bounded identity of this turn's committed config, when the visible
   * window carries one. A chip reads display counts from it; the persisted
   * turn stays exactly as it was.
   */
  widgetConfigSummary?: WorkshopWidgetConfigSummary;
  /** Persona recommend chip: opens the widget seeded from the parsed prefill. */
  onOpenWidgetRecommendation?: (
    recommendation: NonNullable<WorkshopTurn['widgetRecommendation']>,
    personaLabel?: string,
    personaId?: WorkshopPersonaId
  ) => void;
  /**
   * The host's verdict for this bubble's Rewind action (ADR 2026-09-30 §4);
   * absent when the bubble offers none. Rendered, never re-derived.
   */
  rewindability?: WorkshopTurnRewindability;
  /** Why rewinding is paused for the whole room right now, if it is. */
  rewindPausedReason?: string;
  onRewind?: (turn: WorkshopTurn) => void;
  /**
   * The host's verdict for this bubble's Branch action: the same cut policy
   * as Rewind's, but offered on the latest reply too (ADR 2026-09-30 §7).
   */
  branchability?: WorkshopTurnRewindability;
  /** Why branching is paused for the whole room right now, if it is. */
  branchPausedReason?: string;
  onBranch?: (turn: WorkshopTurn) => void;
  /** Whether this turn carries a bookmark (ADR 2026-11-03 D5). */
  bookmarked?: boolean;
  /** True while the room's mutation lock is held. */
  bookmarkDisabled?: boolean;
  /** Offered only on turns the host would accept. */
  onToggleBookmark?: (turnId: string, bookmarked: boolean) => void;
  /** A model's display name for the served-by note (ADR 2026-11-03 D8); the raw id when absent. */
  modelLabel?: (modelId: string) => string;
  /** Project memory's card, receipts and Save to memory… (ADR 2026-11-04 D6, D7). */
  memory?: WorkshopTurnMemoryControls;
  /** A persona's suggested file edits (ADR 2026-11-05 D9). */
  fileEdits?: WorkshopFileEditControls;
  /** A persona's to-do receipt and its Undo (ADR 2026-11-19 D8). */
  todoReceipt?: WorkshopTodoReceiptControls;
  /** A persona's context-paths card and its Apply (ADR 2026-11-19 D27). */
  locationsProposal?: WorkshopLocationsProposalControls;
  /** A priced flag request in this room (ADR 2026-11-19 D29). */
  draftEdit?: WorkshopDraftEditControls;
  reportBatch?: WorkshopReportBatchControls;
  readAloud?: WorkshopReadAloudControls;
  /** A persona's passage-search card: its price, Run and results (ADR 2026-11-20 D19). */
  passageSearch?: WorkshopPassageSearchControls;
  onOpenSentAttachment?: (turnId: string, attachment: WorkshopMessageAttachmentSnapshot) => void;
  /** A sent message's images: thumbnails above the bubble, each opening the viewer (ADR 2026-12-09 D11). */
  turnImages?: WorkshopTurnImageControls;
  onHighlightAction?: WorkshopHighlightAction;
  roomSearchNavigation?: WorkshopRoomSearchNavigation;
  /** A persona's saved-session link (ADR 2026-12-04 D13). */
  savedSessionOpen?: WorkshopSavedSessionOpenControls;
  /** The reaction corner: its cluster and the "Add reaction" palette (ADR 2026-11-07 D8). */
  reactions?: WorkshopReactionControls;
  /** The footer's edit-offer chips, and the press's and answer's lines (ADR 2026-11-10 U1–U4). */
  editOffers?: WorkshopEditOfferControls;
  /** The warning under a reply whose trailers were dropped, and its Dismiss (ADR 2026-12-04 D1, D2). */
  trailerWarning?: WorkshopTrailerWarningControls;
  /** Trailer-only Try again answers drawn in this bubble, oldest first (ADR 2026-12-04 D6). */
  mergedRetries?: readonly WorkshopTurn[];
}

/**
 * The bubble's Rewind action. A writer message rewinds as an edit: its text
 * returns to the composer, or a widget commit's widget reopens on its draft.
 * A disabled action carries the reason instead of vanishing.
 */
const WorkshopRewindAction: React.FC<{
  turn: WorkshopTurn;
  rewindability: WorkshopTurnRewindability;
  pausedReason?: string;
  onRewind: (turn: WorkshopTurn) => void;
}> = ({ turn, rewindability, pausedReason, onRewind }) => {
  const edit = turn.role === 'user';
  const unavailable = rewindability.available
    ? pausedReason
    : workshopRewindUnavailableReason(rewindability.reason);
  const hint = !edit
    ? 'Keep this reply and remove everything after it'
    : turn.widgetCommit
      ? 'Remove this message and everything after it; its widget reopens so you can send it again'
      : 'Remove this message and everything after it; its text returns to the composer';
  return (
    <button
      type="button"
      className="pm-ws-rewind-action"
      disabled={unavailable !== undefined}
      title={unavailable ?? hint}
      onClick={() => onRewind(turn)}
    >
      <Icon name="history" size={13} /> {edit ? 'Edit from here' : 'Rewind to here'}
    </button>
  );
};

/**
 * The bubble's Branch action (ADR 2026-09-30 §7): an unsaved tab from
 * this point, leaving this one as it is. A writer message's branch is an edit
 * there, as its rewind is here. A disabled action carries the reason.
 */
const WorkshopBranchAction: React.FC<{
  turn: WorkshopTurn;
  branchability: WorkshopTurnRewindability;
  pausedReason?: string;
  onBranch: (turn: WorkshopTurn) => void;
}> = ({ turn, branchability, pausedReason, onBranch }) => {
  const unavailable = branchability.available
    ? pausedReason
    : workshopRewindUnavailableReason(branchability.reason, 'branch');
  const hint = turn.role !== 'user'
    ? 'Open an unsaved tab ending with this reply'
    : turn.widgetCommit
      ? 'Open an unsaved tab before this message and edit its widget there'
      : 'Open an unsaved tab before this message and edit its text there';
  return (
    <button
      type="button"
      className="pm-ws-branch-action"
      disabled={unavailable !== undefined}
      title={unavailable ?? hint}
      onClick={() => onBranch(turn)}
    >
      <Icon name="branch" size={13} /> Branch from here
    </button>
  );
};

interface ParsedVariation {
  number: string;
  label: string;
  content: string;
}

interface ParsedVariations {
  intro: string;
  variations: ParsedVariation[];
}

const VARIATION_HEADING = /^#{2,4}\s*Variation\s+(\d+)(?:\s*[-:]\s*(.+))?\s*$/gim;
export const WORKSHOP_TURN_ID_ATTRIBUTE = 'data-turn-id';

function widgetRecommendationMeta(
  recommendation: NonNullable<WorkshopTurn['widgetRecommendation']>
): string {
  switch (recommendation.widgetId) {
    case 'gesture-playground':
      return recommendation.seed?.targetPhrase
        ? `prefilled · “${recommendation.seed.targetPhrase}”`
        : 'recommended';
    case 'lexical-gravity':
      return recommendation.seed?.lensSlug
        ? `prefilled · ${recommendation.seed.lensSlug}`
        : 'recommended';
    case 'creative-variations':
      return recommendation.seed?.subjectText
        ? 'prefilled · passage ready'
        : 'recommended';
    case 'show-vs-tell':
      // The subject is a persona-written display label; it is chip-only.
      return recommendation.seed.subject
        ? `prefilled · ${recommendation.seed.subject}`
        : 'prefilled';
  }
}

interface WidgetCommitChipFace {
  icon: IconName;
  name: string;
  meta: string;
}

/**
 * What a committed-widget chip reads. Presentation-only: the model never sees
 * the chip. Show vs. Tell names its kept variants and how many ride as
 * direction (the clause is omitted at zero); every other widget keeps the
 * shared `{n} {unit}` wording.
 */
function widgetCommitChipFace(
  commit: WorkshopThreadArtifactWidgetCommit,
  summary: WorkshopWidgetConfigSummary | undefined
): WidgetCommitChipFace {
  if (commit.widgetId === 'show-vs-tell') {
    const directionCount = summary?.widgetId === 'show-vs-tell' ? summary.directionCount : 0;
    return {
      icon: WORKSHOP_WIDGET_ICONS['show-vs-tell'],
      name: 'Show vs. Tell',
      meta: `${commit.selectionCount} kept${
        directionCount > 0 ? ` · ${directionCount} as direction` : ''
      } · re-open`
    };
  }
  return {
    icon: 'hand',
    name: workshopWidgetLabel(commit.widgetId),
    meta: `${commit.selectionCount} ${
      workshopWidgetSelectionUnitLabel(commit.widgetId, commit.selectionCount)
    } · re-open`
  };
}

export const parseVariations = (content: string): ParsedVariations | null => {
  const matches = [...content.matchAll(VARIATION_HEADING)];
  if (matches.length < 2) {
    return null;
  }

  const variations = matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? content.length;
    return {
      number: match[1],
      label: match[2]?.trim() || `Option ${match[1]}`,
      content: content.slice(start, end).trim()
    };
  }).filter((variation) => variation.content.length > 0);

  if (variations.length < 2) {
    return null;
  }

  return {
    intro: content.slice(0, matches[0].index ?? 0).trim(),
    variations
  };
};

/** Each family names what cut its result short. */
const capabilityTruncationNote = (operation: WorkshopCapabilityOperation | undefined): string => {
  if (!operation) {
    return 'Result reached its response-token limit';
  }
  switch (workshopCapabilityFamily(operation)) {
    case 'resource':
      return 'Result was bounded by the project-resource limits';
    case 'transcript':
      return 'Result was bounded by the session-recall limits';
    case 'memory':
      return 'Result was bounded by the project-memory limits';
    case 'saved':
      return 'This read returned only the saved items that fit in the conversation';
    case 'lens':
      return 'Result was bounded by the lens-library limits';
    case 'help':
      return 'Result was bounded by the help-reference limits';
    case 'history':
      return 'Result was bounded by the file-history limits';
    case 'locations':
      return 'Result was bounded by the context-path limits';
    case 'measure':
      return 'The measurement had more rows than this result could show';
    case 'problems':
      return 'The file had more problems than this read could show';
    case 'dictionary':
    case 'analysis':
      return 'Result reached its response-token limit';
  }
};

const capabilityMetadataRows = (turn: WorkshopTurn): string[] => {
  const metadata = turn.capability?.metadata;
  const rows: string[] = [];
  if (typeof metadata?.successCount === 'number' && typeof metadata.totalBlocks === 'number') {
    rows.push(`${metadata.successCount}/${metadata.totalBlocks} dictionary sections completed`);
  }
  if (typeof metadata?.totalDuration === 'number') {
    rows.push(`Completed in ${(metadata.totalDuration / 1000).toFixed(1)}s`);
  }
  if (Array.isArray(metadata?.partialFailures) && metadata.partialFailures.length > 0) {
    rows.push(`Partial failures: ${metadata.partialFailures.join(', ')}`);
  }
  if (metadata?.truncated === true) {
    rows.push(capabilityTruncationNote(turn.capability?.operation));
  }
  const analysisInputs = metadata?.analysisInputs ?? turn.analysisInputs;
  if (analysisInputs && typeof analysisInputs === 'object') {
    for (const [label, value] of Object.entries(analysisInputs)) {
      if (!value || typeof value !== 'object') continue;
      const input = value as Record<string, unknown>;
      if (
        typeof input.mode !== 'string' ||
        typeof input.material !== 'string' ||
        typeof input.chosenBy !== 'string' ||
        typeof input.words !== 'number'
      ) {
        continue;
      }
      rows.push(
        `${label === 'excerpt' ? 'Excerpt' : 'Context'} · ${input.mode} · ` +
        `${input.material} · ${input.words.toLocaleString()} words · chosen by ${input.chosenBy}` +
        (typeof input.truncation === 'string' ? ` · truncation: ${input.truncation}` : '')
      );
    }
  }
  if (typeof metadata?.fileCount === 'number') {
    rows.push(`${metadata.fileCount} configured ${metadata.fileCount === 1 ? 'file' : 'files'} listed`);
  }
  if (metadata?.searchMode === 'catalog' && typeof metadata.catalogEntriesScanned === 'number') {
    rows.push(`${metadata.catalogEntriesScanned} configured ${metadata.catalogEntriesScanned === 1 ? 'path' : 'paths'} searched`);
  }
  if (typeof metadata?.filesScanned === 'number' && metadata.filesScanned > 0) {
    rows.push(`${metadata.filesScanned} configured ${metadata.filesScanned === 1 ? 'file' : 'files'} searched`);
  }
  if (typeof metadata?.matchCount === 'number') {
    rows.push(`${metadata.matchCount} ${metadata.matchCount === 1 ? 'match' : 'matches'} found`);
  }
  if (
    typeof metadata?.startLine === 'number' &&
    typeof metadata.endLine === 'number' &&
    typeof metadata.totalLines === 'number'
  ) {
    rows.push(`lines ${metadata.startLine}–${metadata.endLine} of ${metadata.totalLines}`);
  }
  if (turn.capability?.operation === 'resource.read' && metadata?.lineNumbers === true) {
    rows.push(typeof metadata.bytes === 'number' ? `${metadata.bytes.toLocaleString()} bytes delivered with line numbers` : 'Line numbers requested');
  } else if (typeof metadata?.bytes === 'number' && typeof metadata.totalBytes === 'number') {
    rows.push(`${metadata.bytes.toLocaleString()} of ${metadata.totalBytes.toLocaleString()} bytes read`);
  } else if (typeof metadata?.bytesScanned === 'number' && metadata.bytesScanned > 0) {
    rows.push(`${metadata.bytesScanned.toLocaleString()} bytes searched`);
  }
  return rows;
};

/** Who heard a private exchange, as the bubble and the turn preview both say it. */
export const workshopPrivateThreadLabel = (instrument: string): string => `Private · you + ${instrument}`;

export const WorkshopTurnBubble: React.FC<WorkshopTurnBubbleProps> = React.memo(({
  turn,
  roomSearchNavigation,
  savedSessionOpen,
  writerName,
  quickActionToolId,
  quickActionsDisabled = false,
  canTalkDirectly = false,
  promotedFindingKeys = new Set(),
  findingsStale = false,
  onQuickAction,
  onTalkDirectly,
  onAddTodo = () => undefined,
  onCopy,
  onSave,
  onOpenWidgetConfig,
  widgetConfigSummary,
  onOpenWidgetRecommendation,
  rewindability,
  rewindPausedReason,
  onRewind,
  branchability,
  branchPausedReason,
  onBranch,
  bookmarked = false,
  bookmarkDisabled = false,
  onToggleBookmark,
  modelLabel = workshopRawModelId,
  memory,
  fileEdits, todoReceipt, locationsProposal, draftEdit, reportBatch, readAloud, passageSearch, onOpenSentAttachment, turnImages, onHighlightAction,
  reactions,
  editOffers,
  trailerWarning,
  mergedRetries
}) => {
  const memoryAction = workshopSaveToMemoryAction(turn, memory);
  const modelText = workshopTurnModelLabel(turn.model, modelLabel);
  const bookmarkAction = onToggleBookmark && isWorkshopBookmarkableTurn(turn)
    ? (
        <WorkshopBookmarkToggle
          turnId={turn.id}
          bookmarked={bookmarked}
          disabled={bookmarkDisabled}
          onToggle={onToggleBookmark}
        />
      )
    : null;
  const rewindAction = rewindability && onRewind
    ? (
        <WorkshopRewindAction
          turn={turn}
          rewindability={rewindability}
          pausedReason={rewindPausedReason}
          onRewind={onRewind}
        />
      )
    : null;
  const branchAction = branchability && onBranch
    ? (
        <WorkshopBranchAction
          turn={turn}
          branchability={branchability}
          pausedReason={branchPausedReason}
          onBranch={onBranch}
        />
      )
    : null;
  // Persona replies are editorial conversation, not a tool artifact. Never
  // reinterpret their headings as tool variations with copy/save provenance.
  const parsedVariations = React.useMemo(
    () => turn.personaId || turn.capability ? null : parseVariations(turn.content),
    [turn.capability, turn.content, turn.personaId]
  );

  const capabilityLabel = turn.capability
    ? workshopCapabilityArtifactLabel(turn.capability, turn.toolLabel)
    : undefined;
  const capabilityMetadata = capabilityMetadataRows(turn);
  const citations = React.useMemo(() => {
    const seen = new Set<string>();
    return (turn.citations ?? []).filter((citation) => {
      if (seen.has(citation.url)) return false;
      seen.add(citation.url);
      return true;
    });
  }, [turn.citations]);
  const turnIdentity = { [WORKSHOP_TURN_ID_ATTRIBUTE]: turn.id };
  const isPrivateInstrumentTurn =
    turn.artifact === 'direct_tool_message' || turn.artifact === 'direct_tool_response';
  const privateInstrumentLabel = workshopPrivateThreadLabel(turn.toolLabel ?? 'instrument');
  const analysisInputs = turn.capability?.metadata?.analysisInputs;
  const analysisExcerpt = analysisInputs && typeof analysisInputs === 'object'
    ? (analysisInputs as Record<string, unknown>).excerpt
    : undefined;
  const personaRunDivider = turn.capability?.operation === 'analysis.run'
    ? (() => {
        if (turn.capability?.status === 'rejected') {
          return `Analysis · via ${workshopPersonaLabel(turn.capability.requestedByPersonaId)} · request rejected`;
        }
        const excerpt = analysisExcerpt && typeof analysisExcerpt === 'object'
          ? analysisExcerpt as Record<string, unknown>
          : undefined;
        const mode = excerpt?.mode;
        const words = excerpt?.words;
        const material = excerpt?.material;
        const subject = mode === 'replace' && typeof words === 'number'
          ? `persona-supplied passage, ${words.toLocaleString()} words`
          : mode === 'omit'
            ? 'excerpt omitted'
            : typeof material === 'string'
              ? material
              : 'persona-chosen inputs';
        return `${turn.toolLabel ?? 'Analysis'} · via ${workshopPersonaLabel(turn.capability!.requestedByPersonaId)} · ${subject}`;
      })()
    : undefined;

  // Legacy scope-transition dividers (retired by ADR 2026-07-25). No new ones
  // are minted, but transcripts written before the scope lock hold them and
  // they stay on the accent treatment they were written with — rewriting how
  // past history looks would be its own small dishonesty.
  if (turn.artifact === 'scope_change') {
    return (
      <div className="pm-ws-revision-divider pm-ws-scope-divider" role="separator">
        <span>{turn.content}</span>
      </div>
    );
  }

  if (turn.artifact === 'standing_directive_change' && turn.standingDirectiveChange) {
    const action = turn.standingDirectiveChange.action;
    return (
      <button
        type="button"
        className={`pm-ws-standing-marker pm-ws-standing-marker-${action}`}
        title="Re-open this standing directive configuration"
        disabled={!onOpenWidgetConfig}
        onClick={() => onOpenWidgetConfig?.(turn.standingDirectiveChange!.widgetConfigId)}
      >
        <span aria-hidden="true" />
        {turn.content}
      </button>
    );
  }

  if (turn.projectMemoryReceipt) {
    return <WorkshopMemoryReceiptLine turn={turn} controls={memory} />;
  }

  if (turn.reactionOnly) {
    const actions = bookmarkAction || rewindAction || branchAction
      ? <>{bookmarkAction}{rewindAction}{branchAction}</>
      : null;
    return <WorkshopReactionOnlyLine turn={turn} reaction={turn.reactionOnly} identity={turnIdentity} actions={actions} />;
  }

  if (
    turn.participant === 'session' ||
    turn.artifact === 'session_start' ||
    turn.artifact === 'session_resume'
  ) {
    return (
      <div className="pm-ws-revision-divider pm-ws-session-divider" role="separator">
        <span>{turn.content}</span>
      </div>
    );
  }

  if (turn.artifact === 'excerpt_revision') {
    return (
      <div className="pm-ws-revision-divider" role="separator">
        <span>{turn.content}</span>
      </div>
    );
  }

  const tierNotice = modelTierFallbackNotice(turn.serviceTiers);
  if (turn.role === 'user') {
    if (turn.editOfferRequest) {
      return <WorkshopEditOfferRequestLine turn={turn} request={turn.editOfferRequest} identity={turnIdentity} onGoToTurn={editOffers?.onGoToTurn} />;
    }
    if (turn.trailerRetryRequest) {
      // A Try again whose answer has prose (ADR 2026-12-04 D6): the design's request line, "That reply ↑".
      return <WorkshopEditOfferRequestLine turn={turn} request={turn.trailerRetryRequest} identity={turnIdentity} onGoToTurn={editOffers?.onGoToTurn} />;
    }
    if (turn.passageSearchResults || turn.categorySearchResults) {
      return <WorkshopPassageSearchResultsLine turn={turn} identity={turnIdentity} />;
    }
    if (turn.kind === 'message') {
      const widgetCommit = turn.widgetCommit?.rail === 'thread-artifact'
        ? turn.widgetCommit
        : undefined;
      return (
        <div
          className={`pm-ws-turn pm-ws-turn-user${
            isPrivateInstrumentTurn ? ' pm-ws-turn-private' : ''
          }`}
          {...turnIdentity}
          tabIndex={-1}
        >
          {turnImages && turn.messageAttachments?.some((attachment) => attachment.image) && (
            <WorkshopTurnImages turnId={turn.id} attachments={turn.messageAttachments} controls={turnImages} />
          )}
          {turn.messageAttachments && turn.messageAttachments.some((attachment) => !turnImages || !attachment.image) && (
            <div className="pm-ws-turn-attachments" aria-label="Message attachments">
              {turn.messageAttachments.filter((attachment) => !turnImages || !attachment.image).map((attachment) => (
                <button key={attachment.id} type="button" className="pm-ws-turn-attachment" disabled={turn.sentAttachmentsPending}
                  title={workshopAttachmentTitle(attachment)}
                  aria-label={turn.sentAttachmentsPending ? `${attachment.label} · Available after the reply` : `Show the ${attachment.label} that was sent`}
                  onClick={() => onOpenSentAttachment?.(turn.id, attachment)}>
                  <Icon name={attachment.lightboxTile ? 'pin' : 'doc'} size={11} /> {attachment.label} ·{' '}
                  {workshopAttachmentSize(attachment, 'turn')}
                </button>
              ))}
              {turn.sentAttachmentsPending && <span className="pm-ws-comp-attachment-hint">Available after the reply</span>}
            </div>
          )}
          {isPrivateInstrumentTurn && (
            <span className="pm-ws-private-thread-label">
              <Icon name="info" size={11} /> {privateInstrumentLabel}
            </span>
          )}
          <WorkshopWriterMessage turn={turn} writerName={writerName} reactions={reactions} />
          {widgetCommit && onOpenWidgetConfig && (() => {
            const face = widgetCommitChipFace(widgetCommit, widgetConfigSummary);
            return (
              <div className="pm-ws-widget-chipwrap">
                <button
                  type="button"
                  className="pm-ws-widget-chip"
                  title="Presentation-only — the model never sees this chip"
                  onClick={() => onOpenWidgetConfig(widgetCommit.widgetConfigId)}
                >
                  <Icon name={face.icon} size={13} /> {face.name}{' '}
                  <span className="pm-ws-widget-chip-meta">{face.meta}</span>
                </button>
              </div>
            );
          })()}
          {(bookmarkAction || memoryAction || rewindAction || branchAction) && (
            <div className="pm-ws-turn-actions pm-ws-turn-actions-writer">
              {bookmarkAction}
              {memoryAction}
              {rewindAction}
              {branchAction}
            </div>
          )}
        </div>
      );
    }
    return (
      <div className="pm-ws-revision-divider pm-ws-tool-run-divider" role="separator">
        <span>
          {turn.toolLabel} · direct run · excerpt v{turn.excerptVersion}
        </span>
      </div>
    );
  }

  const speaker = turn.personaLabel ?? turn.toolLabel ?? 'Follow-up';
  const parts = workshopReplyParts(turn.content, turn.replyPartStarts);
  const split = parts.length > 1;
  const privateClass = isPrivateInstrumentTurn ? 'pm-ws-turn-private' : undefined;
  const replyHead = (
    <>
      <div className="pm-ws-turn-head">
        <span className="pm-ws-eyebrow" title={workshopTurnModelTitle(turn.model)}>
          <Icon name={turn.personaId ? 'person' : 'sparkle'} size={12} />{' '}
          {speaker}
          {modelText && <>{' '}<span className="pm-ws-turn-model">· {modelText}</span></>}
          <WorkshopTurnTime timestamp={turn.timestamp} separated />
        </span>
        {isPrivateInstrumentTurn && (
          <span className="pm-ws-private-thread-label">
            <Icon name="info" size={11} /> {privateInstrumentLabel}
          </span>
        )}
        <WorkshopTurnUsage turn={turn} />
      </div>
      {tierNotice && <p className="pm-ws-turn-fallback"><Icon name="info" size={12} /> {tierNotice}</p>}
      {turn.truncated && !turn.noMessage && (
        <p className="pm-ws-turn-truncated">Response hit the max-token limit and was truncated.</p>
      )}
      {turn.reportNotSaved && (
        <p className="pm-ws-turn-fallback"><Icon name="info" size={12} /> {reportNotSavedLine(turn.reportNotSaved)}</p>
      )}
      {!turn.capability && turn.analysisInputs && capabilityMetadata.length > 0 && (
        <div className="pm-ws-capability-artifact pm-ws-analysis-provenance">
          <div className="pm-ws-eyebrow">Analysis run provenance</div>
          <ul className="pm-ws-capability-metadata" aria-label="Analysis input provenance">
            {capabilityMetadata.map((row) => <li key={row}>{row}</li>)}
          </ul>
        </div>
      )}
    </>
  );
  const replyBody = (
    <>
      {turn.capability ? (
        <details className="pm-ws-capability-artifact">
          <summary>
            <span>{capabilityLabel}</span>
            <span className={`pm-ws-capability-status pm-ws-capability-status-${turn.capability.status}`}>
              {turn.capability.status}
            </span>
          </summary>
          {capabilityMetadata.length > 0 && (
            <ul className="pm-ws-capability-metadata" aria-label="Capability metadata">
              {capabilityMetadata.map((row) => <li key={row}>{row}</li>)}
            </ul>
          )}
          {turn.capability.operation === 'transcript.search'
            ? <WorkshopRoomSearchResults turn={turn} navigation={roomSearchNavigation} />
            : <MarkdownRenderer content={turn.content} className="pm-ws-turn-body" />}
        </details>
      ) : parsedVariations ? (
        <div className="pm-ws-turn-body">
          {parsedVariations.intro && (
            <MarkdownRenderer content={parsedVariations.intro} className="pm-ws-turn-body" />
          )}
          <div className="pm-ws-var-stack">
            {parsedVariations.variations.map((variation, index) => (
              <div className="pm-ws-var-card" key={`${turn.id}-${index}`}>
                <div className="pm-ws-var-head">
                  <span className="pm-ws-var-number">Variation {index + 1}</span>
                  <span className="pm-ws-pill">{variation.label}</span>
                </div>
                <MarkdownRenderer content={variation.content} className="pm-ws-var-text" />
                <div className="pm-ws-var-actions">
                  <button
                    className="pm-ws-var-action"
                    type="button"
                    onClick={() => onCopy(variation.content, turn)}
                  >
                    <Icon name="copy" size={13} /> Copy
                  </button>
                  <button
                    className="pm-ws-var-action"
                    type="button"
                    onClick={() => onSave(variation.content, turn)}
                  >
                    <Icon name="save" size={13} /> Save to notes
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : turn.editOfferAnswer ? (
        <WorkshopEditOfferAnswerLine turn={turn} answer={turn.editOfferAnswer} onGoToTurn={editOffers?.onGoToTurn} />
      ) : (
        <MarkdownRenderer content={turn.content} className="pm-ws-turn-body pm-ws-find-markdown"
          fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
      )}
    </>
  );
  const replyFoot = (
    <>
      {turn.actionableFindings && (
        <div className="pm-ws-findings" aria-label="Actionable findings">
          <div className="pm-ws-findings-head">
            <div className="pm-ws-findings-title">Add a next step</div>
            {turn.actionableFindings.some((finding) => !promotedFindingKeys.has(finding.key)) && (
              <button
                className="pm-ws-findings-add-all"
                type="button"
                disabled={findingsStale}
                title={findingsStale ? 'These findings belong to a superseded excerpt.' : undefined}
                onClick={() => turn.actionableFindings?.forEach((finding) => {
                  if (!promotedFindingKeys.has(finding.key)) {
                    onAddTodo(turn.id, finding.key);
                  }
                })}
              >
                Add all
              </button>
            )}
          </div>
          {turn.actionableFindings.map((finding) => {
            const promoted = promotedFindingKeys.has(finding.key);
            const disabled = promoted || findingsStale;
            return (
              <div className="pm-ws-finding" key={finding.key}>
                <span>
                  {finding.priority && (
                    <span className={`pm-ws-priority pm-ws-priority-${finding.priority}`}>
                      {finding.priority}
                    </span>
                  )}
                  {finding.text}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  title={findingsStale ? 'This finding belongs to a superseded excerpt.' : undefined}
                  onClick={() => onAddTodo(turn.id, finding.key)}
                >
                  <Icon name={promoted ? 'check' : 'plus'} size={12} />
                  {promoted ? 'Added' : findingsStale ? 'Stale' : 'Add'}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {citations.length > 0 && (
        <div className="pm-ws-turn-citations" aria-label="Web sources">
          <div className="pm-ws-eyebrow">Web sources</div>
          <div className="pm-ws-turn-citation-pills">
            {citations.map((citation, index) => (
              <a
                key={citation.url}
                className="pm-ws-ctx-pill pm-ws-turn-citation-pill"
                href={citation.url}
                target="_blank"
                rel="noreferrer"
                title={citation.url}
                aria-label={`Open web source ${index + 1}: ${citationDisplayLabel(citation)}`}
              >
                <Icon name="link" size={12} />
                <span className="pm-ws-turn-citation-number">{index + 1}</span>
                <span className="pm-ws-ctx-pill-label">{citationDisplayLabel(citation)}</span>
              </a>
            ))}
          </div>
        </div>
      )}
      {memory && <WorkshopTurnMemoryCards turn={turn} controls={memory} />}
      {fileEdits && <WorkshopTurnFileEdits turn={turn} controls={fileEdits} onCopy={onCopy} />}
      {todoReceipt && <WorkshopTodoReceipt turn={turn} controls={todoReceipt} />}
      {locationsProposal && turn.locationsProposal && <WorkshopLocationsProposalCard turn={turn} controls={locationsProposal} />}
      {draftEdit && turn.draftEditRun && <WorkshopDraftEditCard turn={turn} controls={draftEdit} />}
      {readAloud && turn.readAloudCard && <WorkshopReadAloudCard turn={turn} controls={readAloud} />}
      {reportBatch && turn.reportBatch && <WorkshopReportBatchCard turn={turn} controls={reportBatch} />}
      {passageSearch && (turn.passageSearchRequest || turn.categorySearchRequest) && <WorkshopPaidSearchCard turn={turn} controls={passageSearch} />}
      {/* A trailer-only Try again's cards land in the reply that asked for them (ADR 2026-12-04 D6); each stays its own turn's. */}
      {mergedRetries?.map((answer) => (
        // Focus lands here, on the cards, not their Run (the design's frame 4).
        <div key={answer.id} className="pm-ws-retry-answer" data-pm-retry-answer={answer.id} tabIndex={-1}>
          {memory && <WorkshopTurnMemoryCards turn={answer} controls={memory} />}
          {fileEdits && <WorkshopTurnFileEdits turn={answer} controls={fileEdits} onCopy={onCopy} />}
          {todoReceipt && <WorkshopTodoReceipt turn={answer} controls={todoReceipt} />}
          {locationsProposal && answer.locationsProposal && <WorkshopLocationsProposalCard turn={answer} controls={locationsProposal} />}
          {draftEdit && answer.draftEditRun && <WorkshopDraftEditCard turn={answer} controls={draftEdit} />}
          {readAloud && answer.readAloudCard && <WorkshopReadAloudCard turn={answer} controls={readAloud} />}
          {reportBatch && answer.reportBatch && <WorkshopReportBatchCard turn={answer} controls={reportBatch} />}
          {passageSearch && (answer.passageSearchRequest || answer.categorySearchRequest) && <WorkshopPaidSearchCard turn={answer} controls={passageSearch} />}
        </div>
      ))}
      <div className="pm-ws-turn-actions">
        <button type="button" aria-label={split ? 'Copy whole reply' : undefined} onClick={() => onCopy(turn.content, turn)}>
          <Icon name="copy" size={13} /> Copy
        </button>
        <button type="button" aria-label={split ? 'Save whole reply to notes' : undefined} onClick={() => onSave(turn.content, turn)}>
          <Icon name="save" size={13} /> Save to notes
        </button>
        {bookmarkAction}
        {memoryAction}
        {canTalkDirectly && turn.toolId && (
          <button type="button" onClick={() => onTalkDirectly(turn.toolId!)}>
            <Icon name="dialogue" size={13} /> Talk directly to {turn.toolLabel}
          </button>
        )}
        {rewindAction}
        {branchAction}
      </div>
      <WorkshopTurnFoot
        roomSearchNavigation={roomSearchNavigation}
        savedSessionOpen={savedSessionOpen}
        onHighlightAction={onHighlightAction}
        turn={turn}
        offers={editOffers}
        reactions={reactions}
        wholeReplyReactionsOnly={split}
        widgetChip={turn.widgetRecommendation && onOpenWidgetRecommendation && (
          <button
            type="button"
            className="pm-ws-widget-reco"
            title={`Opens ${workshopWidgetLabel(turn.widgetRecommendation.widgetId)} prefilled — everything stays editable, nothing runs until you say so`}
            onClick={() => onOpenWidgetRecommendation(
              turn.widgetRecommendation!,
              turn.personaLabel,
              turn.personaId
            )}
          >
            <Icon name={WORKSHOP_WIDGET_ICONS[turn.widgetRecommendation.widgetId]} size={13} />{' '}
            {workshopWidgetLabel(turn.widgetRecommendation.widgetId)}{' '}
            <span className="pm-ws-widget-chip-meta">
              {widgetRecommendationMeta(turn.widgetRecommendation)}
            </span>
          </button>
        )}
      />
    </>
  );

  return (
    <>
      {personaRunDivider && (
        <div className="pm-ws-revision-divider pm-ws-tool-run-divider" role="separator">
          <span>{personaRunDivider}</span>
        </div>
      )}
      {split ? (
        <WorkshopReplyGroup parts={parts} speaker={speaker} turnIdentity={turnIdentity} partClassName={privateClass}
          renderPart={(content, index) => (
            <>
              {index === 0 && replyHead}
              <MarkdownRenderer content={content} className="pm-ws-turn-body pm-ws-find-markdown"
                fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
              {reactions && <WorkshopTurnReactionCorner turn={turn} controls={reactions} part={index} />}
              {index === parts.length - 1 && replyFoot}
            </>
          )}
        />
      ) : (
        <div className={`pm-ws-turn pm-ws-turn-assistant${privateClass ? ` ${privateClass}` : ''}`}
          {...turnIdentity} tabIndex={-1}>
          {replyHead}
          {replyBody}
          {replyFoot}
        </div>
      )}
      {turn.trailerWarning && <WorkshopTrailerWarning turn={turn} view={turn.trailerWarning} controls={trailerWarning} warnedTurnId={mergedRetries?.at(-1)?.id} />}
      {quickActionToolId && (
        <WorkshopQuickActionBar
          toolId={quickActionToolId}
          disabled={quickActionsDisabled}
          onAction={(toolId, label) => onQuickAction(toolId, turn.reportTurnId!, label)}
        />
      )}
    </>
  );
});

WorkshopTurnBubble.displayName = 'WorkshopTurnBubble';
