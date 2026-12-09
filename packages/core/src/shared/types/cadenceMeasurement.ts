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
