import type { CadenceSentenceView } from './cadenceMeasurement';

/** The order in which a checked passage reading presents its sections on any surface. */
export const CADENCE_LISTEN_SECTION_KINDS = ['verdict', 'movement', 'weight', 'voice', 'experiment'] as const;
export type CadenceListenSectionKind = typeof CADENCE_LISTEN_SECTION_KINDS[number];

export type CadenceListenSectionOmissionReason =
  | 'unknownKind' | 'duplicateKind' | 'malformed' | 'missingEvidence' | 'invalidSentence'
  | 'invalidFinding' | 'rejectedFinding' | 'unreadableQuote' | 'unmatchedQuote' | 'quantitativeProse';

/** Closed, host-produced diagnostics. Unknown model labels and source text never leave the decoder. */
export interface CadenceListenSectionOmission {
  readonly kind: CadenceListenSectionKind | null;
  readonly reason: CadenceListenSectionOmissionReason;
}

export interface CadenceListenSection {
  readonly kind: CadenceListenSectionKind;
  readonly text: string;
  /** Direct citations into the frozen measurement, in passage order. */
  readonly sentences?: readonly string[];
  /** One-based ordinals into the checked reading's displayed claims. */
  readonly claims: readonly number[];
}

export type CadenceListenMeasure = 'syllables' | 'stress' | 'twin' | 'sags' | 'terminal' | 'breaths' | 'pileups';
export type CadenceListenStance = 'serves' | 'works-against';
export type CadenceListenLine = Pick<CadenceSentenceView, 'text' | 'words' | 'stress' | 'syllables' | 'terminal'>;

export interface CadenceListenClaim {
  readonly sentences: readonly string[];
  readonly measure: CadenceListenMeasure;
  readonly stance: CadenceListenStance;
  readonly moment: string;
  readonly who: string;
  readonly reading: string;
  /** Displayed figures and optional replacement scansion come from the frozen host scan. */
  readonly evidence: string;
  readonly suggestion: string | null;
  readonly line: CadenceListenLine | null;
}

export interface CadenceListenReading {
  readonly textIdentity: string;
  /** Window-local equality of the passage and the sentence evidence available to Listen. */
  readonly measurementIdentity: string;
  readonly model: string;
  readonly claims: readonly CadenceListenClaim[];
  readonly sections?: readonly CadenceListenSection[];
  readonly dropped: number;
  /** Complete report entries omitted during checking. */
  readonly droppedSections?: number;
  readonly sectionOmissions?: readonly CadenceListenSectionOmission[];
  readonly ignoredFields: number;
  readonly completeClaims: number;
  readonly cutoff: boolean;
}
