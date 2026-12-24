import type { InferenceCharges } from '@messages';
/**
 * Draft Edit — the engine that turns intent into anchored, reviewable edits
 * on the writer's document (ADR 2026-10-21).
 *
 * Behaviors are passes, and passes are policies (D1): a new pass adds a
 * union member, a row in `DRAFT_EDIT_PASS_POLICIES`, and a producer, never
 * a branch in the code that places or applies edits. Only a pass may call a
 * model; target resolution and edit placement are deterministic.
 *
 * The Proofread pass flags (Slice 1) or fixes (Slice 2). Fix writes only
 * through `DraftEditApplier`, the one door to the writer's document (D4).
 * The Craft Flags pass (Slice 3c) only flags, through a run of its own that
 * takes no applier (`CraftFlagsUseCase`).
 */

import type { ModelScope, TokenUsage } from '@messages';
import type { ProofreadIssueCategory } from '@/domain/models/ProofreadIssue';
import type { CraftFlagsPass } from '@/domain/models/CraftFlag';
import { DEFAULT_CRAFT_FLAGS_REASONING, type ReasoningLevel } from '@/domain/models/ReasoningLevel';

/** How a fix reaches the document: through the writer's review, or at once. */
export type DraftEditReview = 'preview' | 'direct';

/**
 * The spelling a Proofread run holds the text to (Slice 3). A run naming
 * none leaves the writer's choice open: a spelling correct in any of these
 * is not an error unless the text mixes them.
 */
export const PROOFREAD_SPELLING_CONVENTIONS = ['american', 'british', 'canadian', 'australian'] as const;

export type ProofreadSpellingConvention = typeof PROOFREAD_SPELLING_CONVENTIONS[number];

export function isProofreadSpellingConvention(value: unknown): value is ProofreadSpellingConvention {
  return typeof value === 'string' && (PROOFREAD_SPELLING_CONVENTIONS as readonly string[]).includes(value);
}

/**
 * The writer's settings a Proofread run reads at the gesture: the spelling
 * convention (Slice 3) and the word list (Slice 3b), each absent when none
 * is named, and the reasoning level (2026-10-27), absent meaning the pass's
 * default.
 */
export interface ProofreadSettings {
  readonly spelling?: ProofreadSpellingConvention;
  /** Names and invented words the writer accepts, normalized (`proofreadWordList`); never empty. */
  readonly wordList?: readonly string[];
  readonly reasoning?: ReasoningLevel;
}

/**
 * What a Proofread run produces: flags only, or the safe fixes applied and
 * the rest flagged; held to the writer's settings.
 */
export type ProofreadPass =
  | ({ readonly kind: 'proofread'; readonly output: 'flag' } & ProofreadSettings)
  | ({ readonly kind: 'proofread'; readonly output: 'fix'; readonly review: DraftEditReview } & ProofreadSettings);

/** Every pass: Proofread, and Craft Flags (Slice 3c), which only flags. */
export type DraftEditPass = ProofreadPass | CraftFlagsPass;

export type DraftEditPassKind = DraftEditPass['kind'];

/** What every pass shares, looked up by kind. */
export interface DraftEditPassPolicy {
  /** The engine the pass's model calls run on. */
  readonly modelScope: ModelScope;
  /** Whether a fix may add, remove or move a line break (Proofread: never, D6). */
  readonly allowsNewlineChanges: boolean;
  /** How fixes may change the document's Markdown structure (Proofread: never, `strict`, PR #172 F-03). */
  readonly structure: DraftEditStructureMode;
  /** The reasoning level a run sends when the writer names none (the writer's choice, 2026-10-27). */
  readonly reasoning: ReasoningLevel;
}

/**
 * What an apply may do to a Markdown document's structure (ADR 2026-11-05
 * D5): `strict` keeps every block and inline construct as it was;
 * `prose-paragraphs` lets plain paragraphs split, merge, appear or go, and
 * keeps everything else as `strict` does; `free` compares nothing (notes).
 * Protected regions hold in every mode.
 */
export type DraftEditStructureMode = 'strict' | 'prose-paragraphs' | 'free';

export const DRAFT_EDIT_PASS_POLICIES: Readonly<Record<DraftEditPassKind, DraftEditPassPolicy>> = {
  proofread: { modelScope: 'proofread', allowsNewlineChanges: false, structure: 'strict', reasoning: 'light' },
  // Craft Flags never writes: nothing reads its fix rules, which take the strictest values should that change.
  craft: { modelScope: 'craft', allowsNewlineChanges: false, structure: 'strict', reasoning: DEFAULT_CRAFT_FLAGS_REASONING }
};

/** A half-open span of UTF-16 code units: `start` included, `end` excluded. */
export interface TextRange {
  readonly start: number;
  readonly end: number;
}

/**
 * Where a pass means an edit to land: the exact text, with optional context
 * either side to choose among repeats. A model never reports offsets; the
 * host finds the quote (D2).
 */
export interface DraftEditAnchor {
  readonly quote: string;
  readonly before?: string;
  readonly after?: string;
}

/**
 * The document a run reads, captured at the writer's gesture (D5): the live
 * buffer's text and version, and the selection when there is one.
 */
export interface DraftEditTarget {
  readonly uri: string;
  readonly version: number;
  readonly text: string;
  readonly languageId: string;
  readonly relativePath?: string;
  /** The selection, in `text` offsets; absent when the whole document is the target. */
  readonly range?: TextRange;
}

/** Why findings were not shown, each counted, never guessed (D2, D4). */
export interface DraftEditDropCounts {
  /** The quote was not found, or was found more than once. */
  readonly unanchored: number;
  /** The quote touched front matter, code, a link target, or markup, as sent or as the live text now stands. */
  readonly protected: number;
  /** The quote overlapped one already placed. */
  readonly overlapping: number;
  /** The writer edited the quoted text while the run was in flight. */
  readonly stale: number;
  /** The reply's issue was malformed: a missing field or an unknown category. */
  readonly malformed: number;
  /** A `spelling` or `wrong-word` finding on a word the writer's list accepts (Slice 3b). Not a failure. */
  readonly accepted: number;
}

/** Chunks whose reply could not be read: those whose capture for recovery was saved, and those whose save failed (PR #171 F-06). */
export interface DraftEditRejectedChunks {
  readonly saved: number;
  readonly unsaved: number;
}

/**
 * What became of a Fix run's fixes. The fixes it did not apply (unticked,
 * discarded, refused) are flagged instead, and counted in `flagged` too.
 */
export interface DraftEditFixReport {
  readonly review: DraftEditReview;
  /** What the editor answered; `none` when there was no fix to offer. */
  readonly answer: 'submitted' | 'declined' | 'stale' | 'failed' | 'none';
  readonly applied: number;
  /** Fixes still standing as they were, now flagged. */
  readonly notApplied: number;
  /** Fixes whose text the writer changed during review: left as they wrote it. */
  readonly unknown: number;
  /** The editor's reason, when it refused the change. */
  readonly failure?: string;
}

/** What a run did, for the host to present (the adapter's summary, a Workshop result). */
export type DraftEditOutcome =
  | { readonly kind: 'empty' }
  | { readonly kind: 'unconfigured' }
  /** The reasoning level was `off`, and the model catalog marks the run's model as always reasoning, so nothing was sent (PR #181 F-01). */
  | { readonly kind: 'reasoning-required'; readonly model: string }
  | { readonly kind: 'busy' }
  /** The document was no longer open at the version the gesture read, so nothing was sent. */
  | { readonly kind: 'changed' }
  | { readonly kind: 'cancelled'; readonly usage?: TokenUsage; readonly charges?: InferenceCharges }
  /** The document closed while the model worked, so nothing was shown (PR #171 F-04). */
  | { readonly kind: 'closed'; readonly rejectedChunks: DraftEditRejectedChunks; readonly usage?: TokenUsage; readonly charges?: InferenceCharges }
  | {
      readonly kind: 'completed';
      /** Issues shown. */
      readonly flagged: number;
      /** The card's counts for this pass, excluding earlier flags the selection kept. */
      readonly byCategory?: Partial<Record<ProofreadIssueCategory, number>>;
      /** Of those, the flag-only ones Fix never makes (tense, agreement, person; wrong, missing and extra words). */
      readonly judgmentCalls: number;
      readonly dropped: DraftEditDropCounts;
      readonly rejectedChunks: DraftEditRejectedChunks;
      /** Chunks requested, and chunks answered (read or rejected). */
      readonly chunks: { readonly total: number; readonly completed: number };
      /** A selection run's earlier flags outside the selection, still shown; absent when none were kept. */
      readonly kept?: number;
      /** Why later chunks were never sent: the API key changed mid-run, or the provider refused. */
      readonly interrupted?: { readonly cause: 'key-changed' | 'provider'; readonly message: string };
      /** A Fix run's fixes; absent for Flag. */
      readonly fix?: DraftEditFixReport;
      readonly usage?: TokenUsage;
      /** Who billed the run's calls, from their evidence (#88). */
      readonly charges?: InferenceCharges;
    };

/** The languages Draft Edit reads (and the editor menus offer it for). */
export const DRAFT_EDIT_LANGUAGE_IDS: readonly string[] = ['markdown', 'plaintext'];
