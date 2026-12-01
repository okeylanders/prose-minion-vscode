/** A scope resolved by the host: a file as read, a selection, or a text given by value. */
export interface ProjectScopeFile {
  /** The host's identity for de-duplication (D3a): an absolute path, or a scope's own identity. */
  readonly identity: string;
  /** What a result shows for it: a workspace-relative path, or a text scope's label. */
  readonly displayPath: string;
  /** Where to open it; absent for a text with nothing to open. */
  readonly absolutePath?: string;
  readonly text: string;
  /** Lines of the document before the text's first line: a selection's start, else 0. */
  readonly lineOffset: number;
  /** Whether a reported line is the document's, or counted within the text alone (D3). */
  readonly lines: 'document' | 'text';
}
