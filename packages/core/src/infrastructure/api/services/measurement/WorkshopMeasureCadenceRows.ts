import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { measureField } from '@/tools/measure/measureField';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';

const limit = PROMPT_BUDGETS.workshopMeasure.textCharacters;

/** Chunk the measured beats themselves. A long pattern must survive across fitted pages, including unknown stress. */
function appendStress(rows: string[], prefix: string, stress: string): void {
  if (!stress.length) {
    rows.push(`${prefix}: none`);
  }
  for (let at = 0; at < stress.length; at += limit) {
    const end = Math.min(at + limit, stress.length);
    rows.push(`${prefix} ${at + 1}–${end}: ${stress.slice(at, end)}`);
  }
}

function appendWord(rows: string[], text: string, sentenceId: string, ordinal: number, word: CadenceSentence['words'][number]): void {
  const name = `${sentenceId} · word ${ordinal}`;
  const header = `${name} [${word.start},${word.end}) · ${word.origin} · syllables ${word.stress.length}`;
  const spelling = text.slice(word.start, word.end);
  if (spelling.length <= limit && word.stress.length <= limit) {
    rows.push(`${header} · text: ${measureField(spelling)} · stress: ${word.stress || 'none'}`);
    return;
  }
  rows.push(header);
  // Preserve the entire token even when its spelling and stress map span different numbers of rows.
  let start = word.start;
  let chunk = '';
  let characters = 0;
  for (const character of spelling) {
    if (characters === limit) {
      rows.push(`${name} text [${start},${start + chunk.length}): ${measureField(chunk)}`);
      start += chunk.length;
      chunk = '';
      characters = 0;
    }
    chunk += character;
    characters++;
  }
  if (chunk) {
    rows.push(`${name} text [${start},${word.end}): ${measureField(chunk)}`);
  }
  appendStress(rows, `${name} stress`, word.stress);
}

/** Project B1's source-local UTF-16 offsets, beat positions and counts into whole, independently citable rows. */
export function workshopCadenceRows(text: string, sentences: readonly CadenceSentence[]): string[] {
  const rows: string[] = [];
  for (const sentence of sentences) {
    const { id, start, end, syllables, terminal, twin, words, sags, breaths, pileups } = sentence;
    rows.push(`${id} · syllables ${syllables} · terminal ${terminal} · twin ${twin ?? 'none'} · span [${start},${end})`);
    rows.push(`${id} · excerpt: ${measureField(text.slice(start, end).trim())}`);
    const unknowns = words.filter(word => word.origin === 'fallback');
    const unknownBeats = unknowns.reduce((sum, word) => sum + word.stress.length, 0);
    rows.push(`${id} · words ${words.length} · unknown-stress words ${unknowns.length} · unknown syllable beats ${unknownBeats} · sags ${sags.length} · breaths ${breaths.length} · pileups ${pileups.length}`);
    appendStress(rows, `${id} · stress`, sentence.stress);
    words.forEach((word, index) => appendWord(rows, text, id, index + 1, word));
    sags.forEach((sag, index) => rows.push(`${id} · sag ${index + 1} · from beat ${sag.start} · length ${sag.length}`));
    breaths.forEach((breath, index) => rows.push(`${id} · breath ${index + 1} [${breath.start},${breath.end}) · syllables ${breath.syllables}`));
    pileups.forEach((pileup, index) => rows.push(`${id} · pileup ${index + 1} [${pileup.leftStart},${pileup.leftEnd}) + [${pileup.rightStart},${pileup.rightEnd}) · consonants ${pileup.consonants}`));
  }
  return rows;
}
