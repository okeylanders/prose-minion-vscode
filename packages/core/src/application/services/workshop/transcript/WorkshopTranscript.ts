import { reportBatchEvent } from '../reportBatch/WorkshopReportBatchRecords';
import { readAloudEvent } from '../readAloud/WorkshopReadAloudRecords';
import { draftEditEvent } from '@/application/services/workshop/draftEdit/WorkshopDraftEditReport';
/**
 * The Workshop transcript: what a reader sees in the thread, as data.
 *
 * Every reader of a past thread renders THIS projection — the export formats
 * (Markdown, JSON, styled HTML) today, session recall next — so "what a reader
 * may see" is decided exactly once. The rule mirrors the thread
 * bubble (WorkshopTurnBubble) minus its chrome:
 *
 * - Writer messages export their visible text. Attached files, Lightbox
 *   tiles (Lightbox Slice 4: the pill's label, its kind and title) and
 *   widget commits export as labels only; their bodies (a tile's claim,
 *   points and quotes) are host-private thread-artifacts and never leave
 *   the session.
 * - Participant replies export their display content, attribution, truncation
 *   notice, and web sources.
 * - Dividers (session start/resume, excerpt revisions, direct tool runs,
 *   standing-directive markers) export as events.
 * - Persona-requested capability artifacts (dictionary lookups, resource
 *   reads, persona-run analyses) are collapsed in the thread; they export as a
 *   one-line event naming the request, never the evidence body.
 * - Context-change dividers are context details and stay out entirely, as do
 *   token usage, per-call billing evidence, action buttons, actionable-finding
 *   chips, and widget recommendation chips. A fallback notice remains part of the reply.
 * - A turn the writer bookmarked carries `bookmarked: true` when the caller
 *   names its bookmarks (export does; ADR 2026-11-03 D10). The mark is the
 *   only bookmark fact a transcript holds: never an id or a label.
 * - Model slices (ADR 2026-11-03 D8) come from `deriveWorkshopModelSlices`,
 *   the thread's own derivation, run over every turn. A slice is printed
 *   before the first entry at or after the turn it belongs before, so a turn
 *   the transcript omits never drops one. A stamped reply or capability
 *   card carries its `model` (D10).
 * - A persona reply's file-edit cards (ADR 2026-11-05 D10) carry each card's
 *   display path, its `why` and its state: never an operation's text (a
 *   quote, a replacement, a passage) and never the host's `documentUri`.
 * - A persona reply's edit offers (ADR 2026-11-10 D8) are omitted, by
 *   decision: they are controls, not content, as recommendation chips are.
 *   No entry carries `editOffers`, a kind, a count or an offer's file.
 * - A press on an offer (ADR 2026-11-10 D8; epic Slice 2):
 *   - its writer turn (`editOfferRequest`) is included as an event holding
 *     its host sentence: the writer pressed and wrote nothing, so it is
 *     never a writer entry;
 *   - its answer (`editOfferAnswer`) is included as the persona's reply: the
 *     host's line, which names the source reply's time, and its cards as any
 *     reply's cards are shown. The keys themselves are not carried.
 * - A persona reply's context-paths card (ADR 2026-11-19 D27) is included
 *   as one event line counting its groups, never a pattern or a path.
 * - A persona's passage search (ADR 2026-11-20 D21):
 *   - its card (`passageSearchRequest`) is included as one event line that
 *     counts its scopes, never the question, a group or a path;
 *   - the results turn (`passageSearchResults`) is included as an event
 *     holding the host's line of counts: the writer wrote nothing, so it is
 *     never a writer entry;
 *   - the receipt (`passageSearchDelivery`) is omitted, by decision: host
 *     bookkeeping. No entry carries an instance, a label or the analysis.
 * - A Try again (ADR 2026-12-04 D6): its writer turn (`trailerRetryRequest`)
 *   is included as one event line holding its host sentence; its answer is
 *   the reply it is. The dismissal, the kept frames and the retry keys
 *   themselves are never carried.
 * - A turn whose words the host wrote (`noMessage`; ADR 2026-07-10, addendum
 *   2026-12-22b T9) is included as one event line holding them, after the
 *   participant's name: it is never that participant's reply.
 * - A persona reply's `trailerOutcomes` (ADR 2026-11-17 D13) are omitted, by
 *   decision: host bookkeeping for the persona's next message, never thread
 *   content. No entry carries the record, a count or a reason; a test pins it.
 * - A persona reply's suggested next message (`nextPrompt`; ADR 2026-12-04,
 *   addendum 2026-12-09, N11) is omitted, by decision: a composer aid, not
 *   part of the conversation. No entry carries its text; a test pins it.
 * - A tool report's `reportNotSaved` (ADR 2026-12-15 D4b) is omitted, by
 *   decision: it's about a file on this computer, never thread content.
 * - Neither slices, `model` nor `fileEdits` come from
 *   `projectWorkshopTranscriptTurn`, so session recall and the turn
 *   preview, which read turns only through it, never see them.
 *
 * Pure and deterministic: the caller supplies the turns and the clock.
 */

import { workshopImageFormatAndSize } from '@shared/constants/workshopThreadArtifactKinds';
import { modelTierFallbackNotice } from '@shared/utils/modelTierFallback';
import { workshopTodoReceiptHeading } from '@shared/constants/workshopTodoStatusWords';
import { workshopPassageSearchCardTranscriptLine } from '@shared/constants/workshopPassageSearchWords';
import {
  citationDisplayLabel,
  type ModelScope,
  type WorkshopFileEditState,
  type WorkshopCreationState,
  workshopFileEditDisplayPath,
  type WorkshopTurn,
  type WorkshopTurnModel
} from '@messages';
import {
  deriveWorkshopModelSlices,
  workshopModelSliceText,
  type WorkshopModelSlice
} from '@shared/workshop/workshopModelSlices';
import { workshopCapabilityArtifactLabel } from '@shared/constants/workshopCapabilityLabels';
import {
  workshopWidgetLabel,
  workshopWidgetSelectionUnitLabel
} from '@shared/constants/workshopWidgets';

/** The writer's own words, as sent. */
export interface WorkshopTranscriptWriterEntry {
  kind: 'writer';
  turnId: string;
  timestamp: number;
  content: string;
  /** The instrument this message went to privately, when it bypassed the room. */
  privateWith?: string;
  /** Files and Lightbox tiles attached to this message, by label. Their text is never exported. */
  attachmentLabels: string[];
  /** The widget that composed this message. Its committed payload is never exported. */
  widget?: { label: string; detail: string };
  bookmarked?: true;
}

/** One participant reply: host persona, guest persona, or analysis tool. */
export interface WorkshopTranscriptReplyEntry {
  kind: 'reply';
  turnId: string;
  timestamp: number;
  speaker: string;
  participant: 'host' | 'guest' | 'tool';
  content: string;
  /** The instrument this reply came from privately, when it bypassed the room. */
  privateWith?: string;
  /** The reply stopped at the max-token limit. */
  truncated: boolean;
  tierNotice?: string;
  /** Provider-returned web sources, de-duplicated by URL. */
  sources: WorkshopTranscriptSource[];
  bookmarked?: true;
  /** The model stamp, set by `projectWorkshopTranscript` only (ADR 2026-11-03 D10). */
  model?: WorkshopTurnModel;
  /** The reply's file-edit cards, set by `projectWorkshopTranscript` only (ADR 2026-11-05 D8). */
  fileEdits?: WorkshopTranscriptFileEdit[];
}

/** One file-edit card as a transcript shows it: its display path, why, and what became of it. Never its text or URI. */
export interface WorkshopTranscriptFileEdit {
  path: string;
  why: string;
  state: WorkshopFileEditState | WorkshopCreationState | 'removing' | 'removed';
}

/** A card's file in words: its display path. */
export function workshopTranscriptFileEditLabel(edit: Pick<WorkshopTranscriptFileEdit, 'path'>): string {
  return edit.path;
}

export interface WorkshopTranscriptSource {
  url: string;
  /** Display label: the citation title, or the host name for a bare footnote. */
  label: string;
}

/** A divider or one-line notice in the thread. */
export interface WorkshopTranscriptEventEntry {
  kind: 'event';
  turnId: string;
  timestamp: number;
  text: string;
  bookmarked?: true;
  /** A capability card's model stamp, set by `projectWorkshopTranscript` only. */
  model?: WorkshopTurnModel;
}

/** One turn's entry: what `projectWorkshopTranscriptTurn` returns. */
export type WorkshopTranscriptEntry =
  | WorkshopTranscriptWriterEntry
  | WorkshopTranscriptReplyEntry
  | WorkshopTranscriptEventEntry;

/** Where the room's model changed (ADR 2026-11-03 D8). It belongs to no turn. */
export interface WorkshopTranscriptModelSliceEntry {
  kind: 'model-slice';
  scope: ModelScope;
  fromModelId: string;
  toModelId: string;
  /** The divider's copy, with display names resolved at projection. */
  text: string;
}

/** A line of the whole transcript: a turn's entry or a model slice. */
export type WorkshopTranscriptLine = WorkshopTranscriptEntry | WorkshopTranscriptModelSliceEntry;

export interface WorkshopTranscript {
  title: string;
  exportedAt: number;
  /** Reply speakers in order of first appearance. */
  participants: string[];
  entries: WorkshopTranscriptLine[];
}

export interface WorkshopTranscriptMeta {
  title: string;
  exportedAt: number;
  /** The writer's bookmarked turns; their entries carry `bookmarked: true`. */
  bookmarkedTurnIds?: ReadonlySet<string>;
  /** A model's display name for slices; the raw id when it names none. */
  modelLabel?: (modelId: string) => string | undefined;
}

export const WORKSHOP_TRANSCRIPT_WRITER_LABEL = 'Writer';

export function projectWorkshopTranscript(
  turns: readonly WorkshopTurn[],
  meta: WorkshopTranscriptMeta
): WorkshopTranscript {
  const slices = slicesByTurn(deriveWorkshopModelSlices(turns), meta);
  const pending: WorkshopTranscriptModelSliceEntry[] = [];
  const entries = turns.flatMap((turn): WorkshopTranscriptLine[] => {
    pending.push(...(slices.get(turn.id) ?? []));
    const entry = projectWorkshopTranscriptTurn(turn);
    if (!entry) {
      return [];
    }
    const marked = meta.bookmarkedTurnIds?.has(turn.id) ? { ...entry, bookmarked: true as const } : entry;
    return [...pending.splice(0), withFileEdits(withModel(marked, turn), turn), ...todoReceipt(entry, turn), ...locationsCard(entry, turn),
      ...paidSearchCard(entry, turn), ...highlightSet(entry, turn),
      ...(entry.kind === 'reply' && turn.reportBatch
        ? [{ kind: 'event' as const, turnId: turn.id, timestamp: turn.timestamp, text: reportBatchEvent(turn.reportBatch) }]
        : []),
      ...(entry.kind === 'reply' && turn.readAloudRequest
        ? [{ kind: 'event' as const, turnId: turn.id, timestamp: turn.timestamp, text: readAloudEvent(turn.readAloudRequest, turn.readAloudAudio) }]
        : []),
      ...(entry.kind === 'reply' && turn.draftEditRun
        ? [{ kind: 'event' as const, turnId: turn.id, timestamp: turn.timestamp, text: draftEditEvent(turn.draftEditRun) }]
        : [])];
  });
  // A slice whose turns all print nothing still closes the transcript.
  entries.push(...pending);
  const participants: string[] = [];
  for (const entry of entries) {
    if (entry.kind === 'reply' && !participants.includes(entry.speaker)) {
      participants.push(entry.speaker);
    }
  }
  return {
    title: meta.title,
    exportedAt: meta.exportedAt,
    participants,
    entries
  };
}

/** Writer messages and replies: the count a reader would call "messages". */
export function countWorkshopTranscriptMessages(transcript: WorkshopTranscript): number {
  return transcript.entries.filter((entry) => entry.kind === 'writer' || entry.kind === 'reply').length;
}

function slicesByTurn(
  slices: readonly WorkshopModelSlice[],
  meta: WorkshopTranscriptMeta
): ReadonlyMap<string, WorkshopTranscriptModelSliceEntry[]> {
  const label = (modelId: string) => meta.modelLabel?.(modelId) ?? modelId;
  const byTurn = new Map<string, WorkshopTranscriptModelSliceEntry[]>();
  for (const slice of slices) {
    byTurn.set(slice.beforeTurnId, [...(byTurn.get(slice.beforeTurnId) ?? []), {
      kind: 'model-slice',
      scope: slice.scope,
      fromModelId: slice.fromModelId,
      toModelId: slice.toModelId,
      text: workshopModelSliceText(slice.scope, label(slice.fromModelId), label(slice.toModelId))
    }]);
  }
  return byTurn;
}

/** A stamped reply's or capability card's entry, carrying its model (D10). */
function withModel(entry: WorkshopTranscriptEntry, turn: WorkshopTurn): WorkshopTranscriptEntry {
  if (entry.kind === 'writer' || turn.role !== 'assistant' || !turn.model) {
    return entry;
  }
  return {
    ...entry,
    model: {
      scope: turn.model.scope,
      requestedModelId: turn.model.requestedModelId,
      servedModelIds: [...turn.model.servedModelIds]
    }
  };
}

/** A reply's file-edit cards: display path, why and state, never the operations or the URI (D10). */
function withFileEdits(entry: WorkshopTranscriptEntry, turn: WorkshopTurn): WorkshopTranscriptEntry {
  if (entry.kind !== 'reply' || !turn.fileEditProposals?.length) {
    return entry;
  }
  return {
    ...entry,
    fileEdits: turn.fileEditProposals.map((proposal) => ({
      path: workshopFileEditDisplayPath(proposal),
      why: proposal.why,
      state: proposal.creation?.removal ?? proposal.state
    }))
  };
}

/** A reply's to-do receipt as one event line of counts, never a to-do's text or a session's title (ADR 2026-11-19 D8). */
function todoReceipt(entry: WorkshopTranscriptEntry, turn: WorkshopTurn): WorkshopTranscriptEventEntry[] {
  return entry.kind === 'reply' && turn.todoStatusChanges?.length
    ? [{ kind: 'event', turnId: turn.id, timestamp: turn.timestamp, text: workshopTodoReceiptHeading(turn.todoStatusChanges) }]
    : [];
}

/**
 * A reply's context-paths card as one event line that counts its groups
 * (ADR 2026-11-19 D27): never a pattern, a path or a file name.
 */
function locationsCard(entry: WorkshopTranscriptEntry, turn: WorkshopTurn): WorkshopTranscriptEventEntry[] {
  const groups = turn.locationsProposal?.view.groups.filter((group) => group.proposed).length ?? 0;
  return entry.kind === 'reply' && turn.locationsProposal
    ? [{ kind: 'event', turnId: turn.id, timestamp: turn.timestamp, text: workshopLocationsTranscriptLine(groups) }]
    : [];
}

function highlightSet(entry: WorkshopTranscriptEntry, turn: WorkshopTurn): WorkshopTranscriptEventEntry[] {
  const count = turn.highlights?.set.places.length;
  return entry.kind === 'reply' && count
    ? [{ kind: 'event', turnId: turn.id, timestamp: turn.timestamp, text: `Kept ${count} ${count === 1 ? 'highlight' : 'highlights'}.` }]
    : [];
}

/** A reply's passage-search card as one event line that counts its scopes (ADR 2026-11-20 D21): never the question or a path. */
function paidSearchCard(entry: WorkshopTranscriptEntry, turn: WorkshopTurn): WorkshopTranscriptEventEntry[] {
  if (entry.kind === 'reply' && turn.categorySearchRequest) {
    const scopes = turn.categorySearchRequest.scopes.length;
    return [{ kind: 'event', turnId: turn.id, timestamp: turn.timestamp, text: `Asked for a category search of ${scopes} ${scopes === 1 ? 'scope' : 'scopes'}.` }];
  }
  return entry.kind === 'reply' && turn.passageSearchRequest
    ? [{ kind: 'event', turnId: turn.id, timestamp: turn.timestamp, text: workshopPassageSearchCardTranscriptLine(turn.passageSearchRequest.scopes.length) }]
    : [];
}

/** "Proposed context paths for 3 groups." */
export function workshopLocationsTranscriptLine(groups: number): string {
  return `Proposed context paths for ${groups} ${groups === 1 ? 'group' : 'groups'}.`;
}

/**
 * One turn's visible entry, or undefined when the thread shows nothing for it.
 * Exposed so a reader that keeps its own position bookkeeping (session recall
 * numbers turns by ledger position) applies exactly the same rule.
 */
export function projectWorkshopTranscriptTurn(
  turn: WorkshopTurn
): WorkshopTranscriptEntry | undefined {
  if (turn.artifact === 'context_change') {
    return undefined;
  }
  if (
    turn.artifact === 'scope_change' ||
    turn.artifact === 'standing_directive_change' ||
    turn.artifact === 'session_start' ||
    turn.artifact === 'session_resume' ||
    turn.artifact === 'excerpt_revision' ||
    turn.participant === 'session'
  ) {
    return event(turn, turn.content);
  }
  if (turn.editOfferRequest || turn.passageSearchResults || turn.categorySearchResults || turn.trailerRetryRequest) {
    // A press, a search's results delivered, or a Try again: the writer wrote nothing, so the host's sentence is
    // an event (ADR 2026-11-10 D8; ADR 2026-11-20 D21; ADR 2026-12-04 D6).
    return event(turn, turn.content);
  }
  if (turn.role === 'user') {
    return turn.kind === 'message'
      ? writerEntry(turn)
      : event(turn, `${turn.toolLabel ?? 'Tool'} · direct run · excerpt v${turn.excerptVersion}`);
  }
  if (turn.capability) {
    return event(
      turn,
      `${workshopCapabilityArtifactLabel(turn.capability, turn.toolLabel)} · ${turn.capability.status}`
    );
  }
  if (turn.noMessage) {
    // The participant sent nothing, so the host's line is an event, never their reply (ADR 2026-07-10, addendum 2026-12-22b T9).
    return event(turn, `${turn.toolLabel ?? turn.personaLabel ?? 'Reply'} · ${turn.content}`);
  }
  return replyEntry(turn);
}

function event(turn: WorkshopTurn, text: string): WorkshopTranscriptEventEntry | undefined {
  const trimmed = text.trim();
  return trimmed
    ? { kind: 'event', turnId: turn.id, timestamp: turn.timestamp, text: trimmed }
    : undefined;
}

function writerEntry(turn: WorkshopTurn): WorkshopTranscriptWriterEntry | undefined {
  const widgetCommit = turn.widgetCommit?.rail === 'thread-artifact' ? turn.widgetCommit : undefined;
  if (!turn.content.trim() && !widgetCommit && !turn.messageAttachments?.length) {
    return undefined;
  }
  return {
    kind: 'writer',
    turnId: turn.id,
    timestamp: turn.timestamp,
    content: turn.content,
    ...privateWith(turn),
    // An image is its label and what the session knows of it, "Image: PNG, 1200×800" (ADR 2026-12-09 D12, I8): never a picture.
    attachmentLabels: (turn.messageAttachments ?? []).map((attachment) =>
      attachment.image ? `${attachment.label}: ${workshopImageFormatAndSize(attachment.image)}` : attachment.label),
    ...(widgetCommit
      ? {
          widget: {
            label: workshopWidgetLabel(widgetCommit.widgetId),
            detail: `${widgetCommit.selectionCount} ${workshopWidgetSelectionUnitLabel(
              widgetCommit.widgetId,
              widgetCommit.selectionCount
            )}`
          }
        }
      : {})
  };
}

function replyEntry(turn: WorkshopTurn): WorkshopTranscriptReplyEntry | undefined {
  if (!turn.content.trim()) {
    return undefined;
  }
  const seen = new Set<string>();
  const sources = (turn.citations ?? []).flatMap((citation) => {
    if (seen.has(citation.url)) {
      return [];
    }
    seen.add(citation.url);
    return [{ url: citation.url, label: citationDisplayLabel(citation) }];
  });
  return {
    kind: 'reply',
    turnId: turn.id,
    timestamp: turn.timestamp,
    speaker: turn.personaLabel ?? turn.toolLabel ?? 'Follow-up',
    participant: turn.participant === 'guest' || turn.participant === 'tool'
      ? turn.participant
      : 'host',
    content: turn.content,
    ...privateWith(turn),
    truncated: turn.truncated === true,
    tierNotice: modelTierFallbackNotice(turn.serviceTiers),
    sources
  };
}

function privateWith(turn: WorkshopTurn): { privateWith?: string } {
  return turn.artifact === 'direct_tool_message' || turn.artifact === 'direct_tool_response'
    ? { privateWith: turn.toolLabel ?? 'instrument' }
    : {};
}
