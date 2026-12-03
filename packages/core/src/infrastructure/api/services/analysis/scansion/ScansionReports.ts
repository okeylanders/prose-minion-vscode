import type { LogSink } from '@/platform';
import type { CadenceService } from '@services/measurement/CadenceService';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { countWords } from '@/utils/textUtils';
import {
  scansionCounts, scansionMeasuredSection, scansionRequestSupplement, scansionRows, scansionTable
} from './scansionRows';
import { scansionFencedBlocks, scansionStatedMeasureLines, scansionStatedMeasureNote } from './scansionReportCheck';

const bounds = PROMPT_BUDGETS.cadence.scansion;
const format = new Intl.NumberFormat('en-US');

export const SCANSION_REFUSALS = {
  tooLong: (words: number) =>
    `**Scansion didn't run.** This passage is about ${format.format(words)} words, and a Scansion report reads up to ` +
    `${format.format(bounds.passageWords)} at a time. Select one scene or a shorter passage and run it again. Nothing was sent to a model.`,
  noSentences: '**Scansion didn\'t run.** There is nothing to scan here: no sentences were found. Nothing was sent to a model.',
  unavailable: '**Scansion didn\'t run.** The pronunciation table couldn\'t be loaded, so the passage wasn\'t measured. ' +
    'A Scansion report is never written without its measurements. Try again. Nothing was sent to a model.'
} as const;

export type ScansionPreparation =
  | {
      readonly status: 'measured';
      /** The host-written section that opens the report. */
      readonly section: string;
      /** The rows as the request carries them. */
      readonly supplement: string;
    }
  | { readonly status: 'refused'; readonly reason: keyof typeof SCANSION_REFUSALS; readonly message: string };

export const SCANSION_REVISIONS_HEADING = '## 📏 Measured revisions';

/**
 * The Scansion writing tool's host side (the Scansion addendum, SR4–SR8):
 * the passage is measured before any model call, the host writes every
 * figure the report shows, and each fenced revision the model wrote is
 * measured after. Built once, in `extension.ts`.
 */
export class ScansionReports {
  constructor(private readonly cadence: Pick<CadenceService, 'scan'>, private readonly log?: Pick<LogSink, 'appendLine'>) {}

  async prepare(text: string, signal?: AbortSignal): Promise<ScansionPreparation> {
    const words = countWords(text);
    if (words > bounds.passageWords || Buffer.byteLength(text, 'utf8') > PROMPT_BUDGETS.workshopMeasure.cadenceBytes) {
      return this.refuse('tooLong', SCANSION_REFUSALS.tooLong(words));
    }
    const rows = await this.measure(text, signal);
    if (!rows) { return this.refuse('unavailable', SCANSION_REFUSALS.unavailable); }
    if (!rows.some(row => row.words.length > 0)) { return this.refuse('noSentences', SCANSION_REFUSALS.noSentences); }
    const counts = scansionCounts(rows);
    this.log?.appendLine(
      `[ScansionReports] Measured: sentences=${counts.sentences} words=${counts.words} syllables=${counts.syllables} unknownWords=${counts.unknownWords}`
    );
    return { status: 'measured', section: scansionMeasuredSection(rows), supplement: scansionRequestSupplement(rows) };
  }

  /** What the host adds after the model's reply: each fenced revision's figures, then the light check's note. */
  async finish(reply: string, signal?: AbortSignal): Promise<string> {
    // A revision keeps the number of its place in the report, measured or not.
    const blocks = scansionFencedBlocks(reply).blocks.filter(block => block.trim());
    const entries: string[] = [];
    let measured = 0;
    let attempted = 0;
    for (const [index, block] of blocks.entries()) {
      const name = `**Revision ${index + 1}**`;
      if (signal?.aborted || attempted >= bounds.revisions) { break; }
      if (countWords(block) > bounds.revisionWords) {
        entries.push(`${name}\n\n*Not measured: it is over ${format.format(bounds.revisionWords)} words.*`);
        continue;
      }
      attempted++;
      const rows = await this.measure(block, signal);
      if (rows?.some(row => row.words.length > 0)) {
        measured++;
        entries.push(`${name}\n\n${scansionTable(rows)}`);
      } else {
        entries.push(`${name}\n\n*Not measured: ${rows ? 'no sentences were found in it' : 'it could not be measured'}.*`);
      }
    }
    const reached = entries.length;
    if (reached < blocks.length && measured > 0) {
      const left = blocks.length - reached;
      entries.push(`*Revision${left === 1 ? ` ${reached + 1} was` : `s ${reached + 1}–${blocks.length} were`} not measured: a report's first ${bounds.revisions} revisions are.*`);
    }
    const flagged = scansionStatedMeasureLines(reply);
    this.log?.appendLine(
      `[ScansionReports] Finished: fencedBlocks=${blocks.length} revisionsMeasured=${measured} revisionsSkipped=${blocks.length - measured} statedMeasureLines=${flagged}`
    );
    const sections: string[] = [];
    if (measured > 0) {
      sections.push([
        SCANSION_REVISIONS_HEADING,
        '',
        '*Each fenced passage in the report above, numbered by its place in the report and measured by Prose Minion the same way as the original. Compare with **Measured** to see what a revision changes aloud.*',
        '',
        entries.join('\n\n')
      ].join('\n'));
    }
    const note = scansionStatedMeasureNote(flagged);
    if (note) { sections.push(note); }
    return sections.join('\n\n');
  }

  private async measure(text: string, signal?: AbortSignal) {
    try {
      const [sentences] = await this.cadence.scan([{ text }], signal);
      return scansionRows(text, sentences);
    } catch {
      // The engine's errors are already host words; nothing of the passage is logged.
      return undefined;
    }
  }

  private refuse(reason: keyof typeof SCANSION_REFUSALS, message: string): ScansionPreparation {
    this.log?.appendLine(`[ScansionReports] Refused: ${reason}`);
    return { status: 'refused', reason, message };
  }
}
