import type { CadenceSentenceView } from '@messages/cadence';

export const shortId = (id: string): string => id.replace(/^F\d+:/, '');
export const stressName = (beat: string): string => {
  switch (beat) {
    case '0': return 'weak';
    case '1': return 'stressed';
    case '2': return 'lighter stress';
    default: return 'not known';
  }
};

export function syllables(count: number): string {
  return `${count} syllable${count === 1 ? '' : 's'}`;
}

/** All offsets are source-local UTF-16; all incoming beat ordinals start at one. */
export function sentenceFacts(sentence: CadenceSentenceView, nextTwin?: string) {
  const { words, start, text } = sentence;
  const slice = (from: number, to: number) => text.slice(from - start, to - start);
  const wordAtBeat: number[] = [];
  const beatStarts = words.map((word, index) => {
    const first = wordAtBeat.length + 1;
    for (let i = 0; i < word.stress.length; i++) { wordAtBeat.push(index); }
    return first;
  });
  const sagBeats = new Set<number>();
  const details: string[] = [];
  if (sentence.twin) { details.push(`Twin of ${shortId(sentence.twin)}.`); }
  if (nextTwin) { details.push(`Twin with ${shortId(nextTwin)}.`); }
  for (const sag of sentence.sags) {
    for (let i = sag.start; i < sag.start + sag.length; i++) { sagBeats.add(i); }
    const first = words[wordAtBeat[sag.start - 1]];
    const last = words[wordAtBeat[sag.start + sag.length - 2]];
    details.push(`Sag: ${sag.length} weak beats, over “${slice(first.start, last.end)}”.`);
  }
  const pileups = new Map(sentence.pileups.map(p => [p.leftEnd, p.consonants]));
  for (const pileup of sentence.pileups) {
    details.push(`Pileup: ${slice(pileup.leftStart, pileup.leftEnd)} + ${slice(pileup.rightStart, pileup.rightEnd)}, ${pileup.consonants} consonants.`);
  }
  const breathEnds = new Set<number>();
  let wordIndex = 0;
  for (const [index, breath] of sentence.breaths.entries()) {
    while (wordIndex < words.length && words[wordIndex].end <= breath.end) { wordIndex++; }
    if (index < sentence.breaths.length - 1 && wordIndex && words[wordIndex - 1].start >= breath.start) {
      breathEnds.add(words[wordIndex - 1].end);
    }
    details.push(`Breath: ${syllables(breath.syllables)}.`);
  }
  const wordReadings = words.map(word => {
    if (word.origin === 'fallback') { return `${word.spelling}, ${syllables(word.stress.length)}, stress not known.`; }
    const pattern = [...word.stress].map(stressName).join(', ') || 'no syllables';
    const origin = word.origin === 'project' ? ', from your pronunciation list' : '';
    return `${word.spelling}, ${pattern}${origin}.`;
  });

  const gaps = cadenceWordGaps(text, start, sentence.end, words);
  return { beatStarts, sagBeats, details, pileups, breathEnds, wordReadings, gaps };
}

export function cadenceWordGaps(text: string, start: number, end: number, words: CadenceSentenceView['words']) {
  // Keep literal spaces between words. Bind a leading quotation to the next word
  // and a following comma or closing quotation to the previous one when it wraps.
  return [...words.map(word => word.start), end].map((nextStart, i) => {
    const gap = text.slice((i ? words[i - 1].end : start) - start, nextStart - start);
    const white = /\s[\s\S]*\s|\s/u.exec(gap);
    if (white) {
      return { trailing: gap.slice(0, white.index), space: white[0], leading: gap.slice(white.index + white[0].length) };
    }
    return i ? { trailing: gap, space: '', leading: '' } : { trailing: '', space: '', leading: gap };
  });
}
