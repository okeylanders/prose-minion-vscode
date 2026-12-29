/**
 * Analysis domain messages
 * Dialogue, prose, and writing tools analysis contracts
 */

import type { ReportNotSavedReason } from '@shared/constants/reportNotSavedWords';
import type { AssistantExcerptSource } from './context';
import { MessageEnvelope, MessageType } from './base';

/**
 * Focus modes for dialogue/microbeat analysis
 * - dialogue: Dialogue line refinement focus (word choice, subtext, character voice)
 * - microbeats: Action beats and physical grounding focus
 * - both: Balanced 50/50 coverage (default)
 */
export type DialogueFocus = 'dialogue' | 'microbeats' | 'both';

/**
 * Focus modes for writing tools analysis
 * - cliche: Identify overused phrases, dead metaphors, stock expressions
 * - continuity: Catch logical inconsistencies, choreography issues, object tracking
 * - style: Detect stylistic drift (tense shifts, POV breaks, register drift)
 * - editor: Traditional copyediting (grammar, spelling, punctuation, mechanics)
 * - fresh: Engagement check (flat characters, pacing issues, compelling plot)
 * - repetition: Detect repeated metaphors, descriptors, action beats, sentence structures
 * - decision-points: Semantic gradient commitment (middle-gradient defaults, semantic airlocks)
 * - show-and-tell: Dramatization balance (under-showing vs over-showing, scene vs summary)
 * - gestures: Choreographic event generation (converting static states into live events with consequences)
 * - choreography: Scene-wide movement pattern analysis and variation (physical action flow, zone diversity)
 * - stock-and-signature: Cognitive economy analysis (functional stock vs decorated stock vs signature beats, originality audit)
 * - craft-steering: Sound, rhythm, sentence movement, and narrative control inspired by Steering the Craft
 * - scansion: A read-aloud report on host-measured syllables, stress, twins, sags, breaths and pileups
 * - restraint-and-resonance: What could go quiet so the strongest lines are heard, and what to preserve
 * - verbs-and-vitality: Where each sentence's energy sits (verb, agency, nominalization, transitivity), and which stillness to preserve
 * - placeholders: Bidirectional precision analysis (sharpen vague placeholders, soften over-precise background language)
 */
export type WritingToolsFocus = 'cliche' | 'continuity' | 'style' | 'editor' | 'fresh' | 'repetition' | 'decision-points' | 'show-and-tell' | 'gestures' | 'choreography' | 'stock-and-signature' | 'craft-steering' | 'placeholders' | 'scansion' | 'restraint-and-resonance' | 'verbs-and-vitality';

/**
 * Union of all assistant focus modes (for backward compatibility)
 */
export type AssistantFocus = DialogueFocus | WritingToolsFocus;

// ─────────────────────────────────────────────────────────────────────────────
// Dialogue Analysis (dialogue tags, microbeats, action beats)
// ─────────────────────────────────────────────────────────────────────────────

export interface AnalyzeDialoguePayload {
  text: string;
  contextText?: string;
  excerptSource?: AssistantExcerptSource;
  focus?: DialogueFocus;
}

export interface AnalyzeDialogueMessage extends MessageEnvelope<AnalyzeDialoguePayload> {
  type: MessageType.ANALYZE_DIALOGUE;
}

// ─────────────────────────────────────────────────────────────────────────────
// Prose Analysis (general prose quality)
// ─────────────────────────────────────────────────────────────────────────────

export interface AnalyzeProsePayload {
  text: string;
  contextText?: string;
  excerptSource?: AssistantExcerptSource;
}

export interface AnalyzeProseMessage extends MessageEnvelope<AnalyzeProsePayload> {
  type: MessageType.ANALYZE_PROSE;
}

// ─────────────────────────────────────────────────────────────────────────────
// Writing Tools Analysis (cliche, continuity, style, editor)
// ─────────────────────────────────────────────────────────────────────────────

export interface AnalyzeWritingToolsPayload {
  text: string;
  contextText?: string;
  excerptSource?: AssistantExcerptSource;
  focus: WritingToolsFocus;
}

export interface AnalyzeWritingToolsMessage extends MessageEnvelope<AnalyzeWritingToolsPayload> {
  type: MessageType.ANALYZE_WRITING_TOOLS;
}

/**
 * The Cadence tab's Scansion Report: the same writing tool, run on the
 * passage a measurement froze. The webview names the measurement by id and
 * never sends its text.
 */
export interface CadenceScansionReportPayload {
  snapshotId: string;
  contextText?: string;
}

export interface CadenceScansionReportMessage extends MessageEnvelope<CadenceScansionReportPayload> {
  type: MessageType.CADENCE_SCANSION_REPORT;
}

/**
 * Sent as a Cadence-tab Scansion Report starts: the passage exactly as it
 * was measured and the measurement's own source label, so Copy and Save
 * record what was read and never the editor's current selection.
 */
export interface CadenceScansionStartedPayload {
  snapshotId: string;
  excerpt: string;
  /** The frozen source as the Cadence tab names it, e.g. "tea-party.md · lines 2–3". Absent for a document with no file. */
  sourceLabel?: string;
}

export interface CadenceScansionStartedMessage extends MessageEnvelope<CadenceScansionStartedPayload> {
  type: MessageType.CADENCE_SCANSION_STARTED;
}

export interface AnalysisResultPayload {
  result: string;
  toolName: string;
  usedGuides?: string[];  // Array of guide paths that were used in the analysis
}

export interface AnalysisResultMessage extends MessageEnvelope<AnalysisResultPayload> {
  type: MessageType.ANALYSIS_RESULT;
}

/** The finished run named has no saved report (ADR 2026-12-15 D4b). Sent after its result; nothing is sent for a saved one. */
export interface AnalysisReportNotSavedMessage extends MessageEnvelope<{ requestId: string; reason: ReportNotSavedReason }> {
  type: MessageType.ANALYSIS_REPORT_NOT_SAVED;
}
