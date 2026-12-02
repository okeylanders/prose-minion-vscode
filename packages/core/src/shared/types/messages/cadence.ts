import type { MessageEnvelope, MessageType } from './base';

/** The sidebar's source chooser. The capture in a drawing uses the engine's activeFile label. */
export type CadenceSourceMode = 'selection' | 'file';

export interface CadenceSourceView {
  readonly choice: 'selection' | 'activeFile';
  readonly fileName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly words: number;
  readonly bytes: number;
  readonly label: string;
  /** Window-local revision of the previewed or measured active file. */
  readonly fileRevision?: string;
}

/** Half-open UTF-16 offsets are relative to the measured passage. */
export interface CadenceWordView {
  readonly start: number;
  readonly end: number;
  readonly spelling: string;
  readonly stress: string;
  readonly origin: 'dictionary' | 'project' | 'fallback';
}

export interface CadenceSentenceView {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly syllables: number;
  readonly stress: string;
  readonly words: readonly CadenceWordView[];
  readonly twin: string | null;
  /** A sag starts at a one-based beat within its sentence. */
  readonly sags: readonly { start: number; length: number }[];
  readonly terminal: 'stressed' | 'weak' | 'unknown' | 'none';
  readonly breaths: readonly { start: number; end: number; syllables: number }[];
  readonly pileups: readonly { leftStart: number; leftEnd: number; rightStart: number; rightEnd: number; consonants: number }[];
}

export interface CadenceDrawingView {
  readonly id: string;
  readonly textIdentity: string;
  /** Window-local equality of the passage and the sentence evidence available to Listen. */
  readonly measurementIdentity: string;
  readonly source: CadenceSourceView;
  readonly sentences: readonly CadenceSentenceView[];
}

export interface CadenceProjectEntryView {
  /** Opaque host reference to this listed entry. Its display name is not an editing credential. */
  readonly entryId: string;
  readonly word: string;
  readonly stress: string;
}

export interface CadenceProjectView {
  readonly available: boolean;
  /** Includes raw workspace entries the parser skipped. */
  readonly storedCount: number;
  readonly entries: readonly CadenceProjectEntryView[];
}

export type CadencePronunciationTarget =
  /** Ordinals start at one within the captured sentence. */
  | { readonly kind: 'word'; readonly sentenceId: string; readonly wordOrdinal: number }
  | { readonly kind: 'entry'; readonly entryId: string };

export interface CadencePronunciationSheetView {
  /** Names the opening revision and target in the host's edit session. */
  readonly editId: string;
  readonly target: CadencePronunciationTarget;
  readonly word: string;
  /** Original measured spelling, when different from the entry being edited. */
  readonly spelling?: string;
  readonly stress: string;
  readonly available: boolean;
  readonly canRemove: boolean;
  /** True for project entries whose ARPABET sounds are retained when only their stress changes. */
  readonly hasPhonemes?: boolean;
}

type Request = { requestId: string };
type SnapshotRequest = Request & { snapshotId: string };
type DrawingResult = { snapshot: CadenceDrawingView; project: CadenceProjectView };
type SourceIssue = 'noEditor' | 'emptySelection' | 'unavailable';
export type CadenceMeasureRefusalReason = SourceIssue | 'noSentences' | 'expired' | 'changed' | 'tooLong';
export type CadenceActionRefusalReason = CadenceMeasureRefusalReason | 'copyFailed' | 'noWorkspace' | 'malformed'
  | 'invalidWord' | 'invalidPattern' | 'full' | 'conflict' | 'writeFailed' | 'listenRunning';

type SourceChoice = Request & { source: CadenceSourceMode };
/** Release an existing preview subscription by echoing its requestId and source. */
export type CadenceSourceRequestPayload = SourceChoice & { watch?: false };
export type CadenceMeasurePayload = SourceChoice;
export type CadenceCopyPayload = SnapshotRequest;
export type CadenceShowSentencePayload = SnapshotRequest & { sentenceId: string };
export type CadenceEditPronunciationPayload = SnapshotRequest & (
  | { intent: 'open'; target: CadencePronunciationTarget }
  | { intent: 'save'; editId: string; pattern: string }
  | { intent: 'remove'; editId: string }
);

type LiveSourcePreview = CadenceSourceView | {
  readonly choice: 'activeFile'; readonly fileName: string; readonly label: string; readonly fileRevision: string;
};
export type CadenceSourcePayload = SourceChoice & (
  | { status: 'ready'; preview: LiveSourcePreview }
  | { status: 'refused'; reason: SourceIssue; message: string; preview?: LiveSourcePreview }
);
export type CadenceMeasureResultPayload = Request & (
  | ({ status: 'measured' } & DrawingResult)
  | { status: 'refused'; reason: CadenceMeasureRefusalReason; message: string; source?: CadenceSourceView }
  | { status: 'superseded' }
);
export type CadenceActionResultPayload = Request & (
  | { status: 'copied' | 'revealed' }
  | { status: 'editing'; sheet: CadencePronunciationSheetView }
  | ({ status: 'saved' | 'removed'; target: CadencePronunciationTarget } & DrawingResult)
  | { status: 'refreshRequired'; outcome: 'saved' | 'removed'; snapshotId: string }
  | { status: 'refused'; reason: CadenceActionRefusalReason; message: string }
  | { status: 'superseded' }
);

type Envelope<T extends MessageType, P> = MessageEnvelope<P> & { type: T };

export type CadenceSourceRequestMessage = Envelope<MessageType.CADENCE_SOURCE_REQUEST, CadenceSourceRequestPayload>;
export type CadenceMeasureMessage = Envelope<MessageType.CADENCE_MEASURE, CadenceMeasurePayload>;
export type CadenceCopyMessage = Envelope<MessageType.CADENCE_COPY, CadenceCopyPayload>;
export type CadenceShowSentenceMessage = Envelope<MessageType.CADENCE_SHOW_SENTENCE, CadenceShowSentencePayload>;
export type CadenceEditPronunciationMessage = Envelope<MessageType.CADENCE_EDIT_PRONUNCIATION, CadenceEditPronunciationPayload>;
export type CadenceSourceMessage = Envelope<MessageType.CADENCE_SOURCE, CadenceSourcePayload>;
export type CadenceMeasureResultMessage = Envelope<MessageType.CADENCE_MEASURE_RESULT, CadenceMeasureResultPayload>;
export type CadenceActionResultMessage = Envelope<MessageType.CADENCE_ACTION_RESULT, CadenceActionResultPayload>;

export type CadenceWebviewToExtensionMessage = CadenceSourceRequestMessage | CadenceMeasureMessage | CadenceCopyMessage
  | CadenceShowSentenceMessage | CadenceEditPronunciationMessage;
export type CadenceExtensionToWebviewMessage = CadenceSourceMessage | CadenceMeasureResultMessage | CadenceActionResultMessage;
