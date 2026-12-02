import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { measureField } from '@/tools/measure/measureField';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';

const limit = PROMPT_BUDGETS.workshopMeasure.textCharacters;

/** Chunk the measured beats themselves. A long pattern must survive across fitted pages, including unknown stress. */
function appendStress(rows: string[], prefix: string, stress: string, firstPrefix = prefix): void {
  if (!stress.length) {
    rows.push(`${firstPrefix}: none`);
  }
  for (let at = 0; at < stress.length; at += limit) {
    const end = Math.min(at + limit, stress.length);
    rows.push(`${at === 0 ? firstPrefix : prefix} ${at + 1}–${end}: ${stress.slice(at, end)}`);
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

/** One row per sentence for ordinary maps. Longer maps retain every beat in numbered continuations. */
export function workshopCadenceSentenceRows(sentences: readonly CadenceSentence[]): string[] {
  const rows: string[] = [];
  for (const { id, syllables, terminal, twin, sags, breaths, pileups, stress } of sentences) {
    const header = `${id} · syllables ${syllables} · terminal ${terminal} · twin ${twin ?? 'none'}` +
      ` · sags ${sags.length} · breaths ${breaths.length} · pileups ${pileups.length}`;
    if (stress.length <= limit) {
      rows.push(`${header} · stress: ${stress || 'none'}`);
    } else {
      appendStress(rows, `${id} · stress`, stress, `${header} · stress`);
    }
  }
  return rows;
}

/** Report every source's distribution before its individual twin, sag and pileup evidence. */
export function workshopCadenceSummaryRows(scans: readonly (readonly CadenceSentence[])[]): string[] {
  const totals: string[] = [];
  const outliers: string[] = [];
  const threshold = PROMPT_BUDGETS.workshopMeasure.summaryPileupConsonants;
  scans.forEach((sentences, sourceIndex) => {
    const endings = { stressed: 0, weak: 0, unknown: 0, none: 0 };
    const breathLengths: number[] = [];
    let syllables = 0;
    let twins = 0;
    let sags = 0;
    let pileups = 0;
    let heavyPileups = 0;
    for (const sentence of sentences) {
      syllables += sentence.syllables;
      twins += sentence.twin === null ? 0 : 1;
      sags += sentence.sags.length;
      pileups += sentence.pileups.length;
      const heavy = sentence.pileups.reduce((count, pileup) => count + Number(pileup.consonants >= threshold), 0);
      heavyPileups += heavy;
      endings[sentence.terminal]++;
      for (const breath of sentence.breaths) {
        breathLengths.push(breath.syllables);
      }
      if (sentence.twin !== null || sentence.sags.length || heavy) {
        outliers.push(`${sentence.id} · twin ${sentence.twin ?? 'none'} · sags ${sentence.sags.length} · ${threshold}+ consonant pileups ${heavy}`);
      }
    }
    breathLengths.sort((a, b) => a - b);
    const count = breathLengths.length;
    let median = 'none';
    let longest = 'none';
    if (count > 0) {
      const lower = breathLengths[Math.floor((count - 1) / 2)];
      const upper = breathLengths[Math.floor(count / 2)];
      median = `${(lower + upper) / 2} syllables`;
      longest = `${breathLengths[count - 1]} syllables`;
    }
    totals.push(`F${sourceIndex + 1} · sentences ${sentences.length} · syllables ${syllables} · twins ${twins} · sags ${sags}` +
      ` · terminal stressed ${endings.stressed}, weak ${endings.weak}, unknown ${endings.unknown}, none ${endings.none}` +
      ` · breaths ${count} · median breath ${median} · longest breath ${longest} · pileups ${pileups} (${threshold}+ consonants: ${heavyPileups})`);
  });
  return [...totals, ...outliers];
}
