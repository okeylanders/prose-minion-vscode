/** Read the last focused editor and show a sentence from that same live document. */
export type CadenceSourceChoice = 'selection' | 'activeFile';

export interface CadenceEditorCapture {
  readonly text: string;
  readonly uriString: string;
  readonly version: number;
  /** Opaque identity of this live document at its current version. Reopening gets a fresh identity. */
  readonly fileRevision: string;
  readonly fileName: string;
  /** Original UTF-16 extent in the document. Sentence offsets passed to reveal are relative to text. */
  readonly startUtf16: number;
  readonly endUtf16: number;
  /** One-based inclusive lines for the source label. */
  readonly startLine: number;
  readonly endLine: number;
  reveal(start: number, end: number): Promise<boolean>;
  dispose(): void;
}

export interface CadenceEditor {
  /** Metadata of the last focused live document, without reading its buffer. */
  cadenceFileMetadata(): Pick<CadenceEditorCapture, 'fileName' | 'fileRevision'> | undefined;
  /** Undefined when no live editor is available. A collapsed selection has empty text. */
  captureCadenceSource(source: CadenceSourceChoice): CadenceEditorCapture | undefined;
}
