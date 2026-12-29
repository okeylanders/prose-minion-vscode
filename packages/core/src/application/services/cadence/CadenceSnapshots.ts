import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import type { CadenceEditor, CadenceEditorCapture, CadenceSourceChoice } from '@/platform/CadenceEditor';
import type { CadenceBasis, CadenceService } from '@services/measurement/CadenceService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { normalizeCadenceWord } from '@/tools/measure/cadence/cadencePronunciations';
import type { CadenceWord } from '@/tools/measure/cadence/cadenceWordProsody';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';
import { cadenceListenSentence } from './cadenceListenSentence';
import { countWords } from '@/utils/textUtils';

export interface CadenceSourcePreview {
  readonly choice: CadenceSourceChoice;
  readonly fileName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly words: number;
  readonly bytes: number;
  readonly label: string;
  readonly fileRevision?: string;
}

export interface CadenceDrawingWord extends CadenceWord {
  readonly spelling: string;
}

export interface CadenceDrawingSentence extends CadenceSentence {
  readonly text: string;
  readonly words: readonly CadenceDrawingWord[];
}

export interface CadenceDrawing {
  readonly id: string;
  /** Window-local text equality, independent of location, snapshot ID and settings. */
  readonly textIdentity: string;
  /** Window-local equality of the passage and the sentence evidence available to Listen. */
  readonly measurementIdentity: string;
  readonly source: CadenceSourcePreview;
  readonly sentences: readonly CadenceDrawingSentence[];
}

/** For host consumers that format a copy or prepare a priced reading. */
export interface CadenceSnapshotRecord extends CadenceDrawing {
  readonly text: string;
  readonly pronunciationRevision: string;
}

export type CadenceSuggestedLine = Pick<CadenceDrawingSentence, 'text' | 'words' | 'stress' | 'syllables' | 'terminal'>;

interface Held {
  readonly drawing: CadenceDrawing;
  readonly record: CadenceSnapshotRecord;
  readonly basis: CadenceBasis;
  readonly capture: CadenceEditorCapture;
}

const messages = {
  noEditor: 'No file is open. Open a file, then Measure.',
  emptySelection: 'Nothing is selected. Select a passage in the editor, then Measure.',
  noSentences: 'There is nothing to measure here: no sentences were found.',
  unavailable: "Cadence couldn't load its pronunciation table. Try Measure again.",
  expired: 'This measurement is unavailable. Measure again.',
  changed: 'The file has changed since this was measured.'
} as const;

export interface CadenceRefusal {
  readonly status: 'refused';
  readonly reason: keyof typeof messages | 'tooLong';
  readonly message: string;
  readonly source?: CadenceSourcePreview;
}

export type CadenceMeasurement =
  | { readonly status: 'measured'; readonly snapshot: CadenceDrawing }
  | CadenceRefusal
  | { readonly status: 'superseded' };

const bounds = PROMPT_BUDGETS.workshopMeasure;
const format = new Intl.NumberFormat('en-US');
const refused = (reason: keyof typeof messages, source?: CadenceSourcePreview): CadenceRefusal =>
  ({ status: 'refused', reason, message: messages[reason], source });

function filePreview({ fileName, fileRevision }: Pick<CadenceEditorCapture, 'fileName' | 'fileRevision'>) {
  return { choice: 'activeFile' as const, fileName, label: `${fileName} · the whole file`, fileRevision };
}

function describe(choice: CadenceSourceChoice, capture: CadenceEditorCapture): CadenceSourcePreview {
  const { fileName, startLine, endLine, text } = capture;
  const words = countWords(text);
  const counts = { startLine, endLine, words, bytes: Buffer.byteLength(text, 'utf8') };
  if (choice === 'activeFile') { return Object.freeze({ ...filePreview(capture), ...counts }); }
  const lines = startLine === endLine ? `line ${startLine}` : `lines ${startLine}–${endLine}`;
  const selected = fileName === 'Untitled' ? '' : ` · ${format.format(words)} ${words === 1 ? 'word' : 'words'} selected`;
  return Object.freeze({ choice, fileName, ...counts, label: `${fileName} · ${lines}${selected}` });
}

function overLimit(source: CadenceSourcePreview): CadenceRefusal {
  const what = source.choice === 'selection' ? 'selection' : 'file';
  // The design's word equivalent is approximate. Admission uses the exact UTF-8 byte count.
  const approximateWords = Math.round(bounds.cadenceBytes / 6 / 1000) * 1000;
  return {
    status: 'refused', reason: 'tooLong', source,
    message: `This ${what} is too long to measure at once: about ${format.format(source.words)} words. ` +
      `Cadence reads up to about ${format.format(approximateWords)} words (${bounds.cadenceBytes / 1024} KiB) at a time. ` +
      'Select one chapter or one passage, then Measure.'
  };
}

/** Engine rows contain only plain records, arrays and scalar values. */
function freezeRows<T extends object>(rows: T): T {
  for (const value of Object.values(rows)) {
    if (value && typeof value === 'object') { freezeRows(value); }
  }
  return Object.freeze(rows);
}

function drawingWords(text: string, words: readonly CadenceWord[]): CadenceDrawingWord[] {
  return words.map(word => ({ ...word, spelling: text.slice(word.start, word.end) }));
}

type Scanner = Pick<CadenceService, 'captureBasis' | 'currentRevision' | 'scanWithBasis' | 'measureSuggestedLine'>;

/** Owns the original occurrences for one window. A remeasurement shares its original editor capture. */
export class CadenceSnapshots {
  private readonly held = new Map<string, Held>();
  private readonly identityKey = randomBytes(32);
  private generation = 0;
  private pending?: CadenceEditorCapture;
  private disposed = false;

  constructor(private readonly editor: CadenceEditor, private readonly cadence: Scanner) {}

  sourcePreview(choice: CadenceSourceChoice) {
    if (this.disposed) { return undefined; }
    if (choice === 'activeFile') {
      const file = this.editor.cadenceFileMetadata();
      return file && filePreview(file);
    }
    const capture = this.editor.captureCadenceSource(choice);
    if (!capture) { return undefined; }
    try {
      return describe(choice, capture);
    } finally {
      capture.dispose();
    }
  }

  async measure(choice: CadenceSourceChoice): Promise<CadenceMeasurement> {
    const generation = this.begin();
    if (this.disposed) { return refused('expired'); }
    const capture = this.editor.captureCadenceSource(choice);
    if (!capture) { return refused('noEditor'); }
    return this.scan(generation, capture, describe(choice, capture));
  }

  async remeasure(id: string): Promise<CadenceMeasurement> {
    const generation = this.begin();
    const held = this.held.get(id);
    if (!held) { return refused('expired'); }
    return this.scan(generation, held.capture, held.record.source);
  }

  lookup(id: string): CadenceSnapshotRecord | undefined {
    return this.held.get(id)?.record;
  }

  /** Host-only locator of the original occurrence. Keep the URI and offsets out of the drawing and prompt. */
  reportSource(id: string) {
    const held = this.held.get(id);
    if (!held) { return undefined; }
    const { uriString, startLine, endLine, startUtf16, endUtf16 } = held.capture;
    return { uri: uriString, startLine, endLine, startUtf16, endUtf16, choice: held.record.source.choice };
  }

  /** The sentences of a passage that isn't the editor's. Nothing of it is held. */
  async measureText(text: string): Promise<readonly CadenceDrawingSentence[]> {
    const scanned = await this.cadence.scanWithBasis(text, this.cadence.captureBasis());
    return scanned.map(sentence => ({ ...sentence, text: text.slice(sentence.start, sentence.end), words: drawingWords(text, sentence.words) }));
  }

  isCurrentPronunciation(id: string): boolean {
    const held = this.held.get(id);
    if (!held) { return false; }
    try {
      return held.basis.revision === this.cadence.currentRevision();
    } catch {
      return false;
    }
  }

  /** A word ordinal is one-based within the held engine sentence. */
  word(id: string, sentenceId: string, ordinal: number):
    (CadenceDrawingWord & { readonly editWord: string; readonly editStress: string }) | undefined {
    const held = this.held.get(id);
    if (!held || !Number.isSafeInteger(ordinal) || ordinal < 1) { return undefined; }
    const word = held.drawing.sentences.find(s => s.id === sentenceId)?.words[ordinal - 1];
    if (!word) { return undefined; }
    const whole = normalizeCadenceWord(word.spelling);
    // A project-origin compound can inherit just one component. Only an actual base entry
    // supplies its base stress when a pronounced sibilant suffix adds a beat.
    const hasBase = held.basis.overrides.has(whole.slice(0, -2));
    const useBase = whole.endsWith("'s") && !held.basis.overrides.has(whole) && (word.origin === 'fallback' || (word.origin === 'project' && hasBase));
    const editWord = useBase ? word.spelling.slice(0, -2) : word.spelling;
    const editStress = held.basis.overrides.get(normalizeCadenceWord(editWord))?.stress ?? word.stress;
    return Object.freeze({ ...word, editWord, editStress });
  }

  async reveal(id: string, sentenceId: string): Promise<{ status: 'revealed' } | CadenceRefusal> {
    const held = this.held.get(id);
    const sentence = held?.drawing.sentences.find(s => s.id === sentenceId);
    if (!held || !sentence) { return refused('expired'); }
    try {
      return await held.capture.reveal(sentence.start, sentence.end) ? { status: 'revealed' } : refused('changed');
    } catch {
      return refused('changed');
    }
  }

  async measureSuggestedLine(id: string, text: string): Promise<CadenceSuggestedLine | undefined> {
    const held = this.held.get(id);
    if (!held) { return undefined; }
    try {
      const sentence = await this.cadence.measureSuggestedLine(text, held.basis);
      if (!sentence || !this.held.has(id)) { return undefined; }
      const { stress, syllables, terminal } = sentence;
      return freezeRows({ text, words: drawingWords(text, sentence.words), stress, syllables, terminal });
    } catch {
      return undefined;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.begin();
    const captures = new Set([...this.held.values()].map(s => s.capture));
    this.held.clear();
    for (const capture of captures) { capture.dispose(); }
  }

  private begin(): number {
    const superseded = this.pending;
    this.pending = undefined;
    if (superseded) { this.releaseIfUnused(superseded); }
    return ++this.generation;
  }

  private releaseIfUnused(capture: CadenceEditorCapture): void {
    if (capture !== this.pending && ![...this.held.values()].some(s => s.capture === capture)) {
      capture.dispose();
    }
  }

  private async scan(generation: number, capture: CadenceEditorCapture, source: CadenceSourcePreview): Promise<CadenceMeasurement> {
    this.pending = capture;
    try {
      if (!capture.text && source.choice === 'selection') { return refused('emptySelection', source); }
      if (source.bytes > bounds.cadenceBytes) { return overLimit(source); }
      if (!source.words) { return refused('noSentences', source); }
      const basis = this.cadence.captureBasis();
      const scanned = await this.cadence.scanWithBasis(capture.text, basis);
      if (generation !== this.generation) { return { status: 'superseded' }; }
      if (!scanned.some(sentence => sentence.words.length > 0)) { return refused('noSentences', source); }

      const text = capture.text;
      const id = randomUUID();
      const textIdentity = createHmac('sha256', this.identityKey).update(text, 'utf16le').digest('hex');
      const sentences = freezeRows(scanned.map(sentence => ({
        ...sentence, text: text.slice(sentence.start, sentence.end), words: drawingWords(text, sentence.words)
      })));
      const evidence = createHmac('sha256', this.identityKey).update(textIdentity);
      for (const sentence of sentences) {
        evidence.update(JSON.stringify(cadenceListenSentence(sentence)));
      }
      const drawing = Object.freeze({ id, textIdentity, measurementIdentity: evidence.digest('hex'), source, sentences });
      const record = Object.freeze({ ...drawing, text, pronunciationRevision: basis.revision });
      this.held.set(id, { drawing, record, basis, capture });
      if (this.held.size > PROMPT_BUDGETS.cadence.snapshots) {
        const oldest: Held = this.held.values().next().value!;
        this.held.delete(oldest.drawing.id);
        this.releaseIfUnused(oldest.capture);
      }
      return { status: 'measured', snapshot: drawing };
    } catch {
      return generation === this.generation ? refused('unavailable', source) : { status: 'superseded' };
    } finally {
      if (generation === this.generation) {
        this.pending = undefined;
        this.releaseIfUnused(capture);
      }
    }
  }
}
