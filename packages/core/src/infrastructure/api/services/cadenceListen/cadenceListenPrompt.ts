import type { CadenceDrawingSentence, CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { PromptLoader } from '@/tools/shared/prompts';

const asks = ['claimSentences', 'momentWords', 'whoWords', 'readingWords', 'suggestionWords', 'lineWords'] as const;

export async function loadCadenceListenPrompt(loader: Pick<PromptLoader, 'loadPrompts'>): Promise<string> {
  let system = await loader.loadPrompts(['cadence-listen/00-cadence-listen.md', 'cadence-listen/10-example.md']);
  for (const name of asks) {
    system = system.split('{{cadence.listen.' + name + '}}').join(String(PROMPT_BUDGETS.cadence.listen[name]));
  }
  if (system.includes('{{')) { throw new Error('Unresolved Cadence prompt placeholder'); }
  return system;
}

/** Translate one-based beat ordinals and passage-local UTF-16 offsets into the words they describe. */
export function cadenceListenSentence(sentence: CadenceDrawingSentence) {
  const { id, text, start, words, syllables, stress, twin, terminal } = sentence;
  const atBeat: number[] = [];
  words.forEach((word, index) => {
    for (let beat = 0; beat < word.stress.length; beat++) { atBeat.push(index); }
  });
  const spelling = (from: number, to: number) => text.slice(from - start, to - start);
  return {
    id, text: text.trim(), syllables, stress,
    words: words.map(word => [word.spelling, word.stress] as const),
    twin,
    sags: sentence.sags.map(sag => {
      const first = atBeat[sag.start - 1];
      const last = atBeat[sag.start + sag.length - 2];
      return { ...sag, over: words.slice(first, last + 1).map(word => word.spelling).join(' ') };
    }),
    terminal, breaths: sentence.breaths.map(group => group.syllables),
    pileups: sentence.pileups.map(pileup => ({
      left: spelling(pileup.leftStart, pileup.leftEnd), right: spelling(pileup.rightStart, pileup.rightEnd),
      consonants: pileup.consonants
    }))
  };
}

export function buildCadenceListenRequest(record: Pick<CadenceSnapshotRecord, 'text' | 'sentences'>): string {
  const header = '{"task":"cadence-listen","passage":' + JSON.stringify(record.text) + ',"sentences":[';
  return [header, record.sentences.map(sentence => JSON.stringify(cadenceListenSentence(sentence))).join(',\n'), ']}'].join('\n');
}
