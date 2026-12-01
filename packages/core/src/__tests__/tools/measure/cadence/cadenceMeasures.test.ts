import { buildCadenceTestAsset } from './cadenceTestAsset';
import { createCadenceDictionaryLoader, type CadenceDictionary } from '@/tools/measure/cadence/CadenceDictionary';
import { parseCadenceOverrides } from '@/tools/measure/cadence/cadencePronunciations';
import { scanCadenceSource } from '@/tools/measure/cadence/scanCadenceSource';
import { measureSentences } from '@/tools/measure/measureSentences';

let dictionary: CadenceDictionary;
beforeAll(async () => {
  dictionary = await createCadenceDictionaryLoader(buildCadenceTestAsset)();
}, 30000);

function scan(text: string, source = 1, overrides: unknown = {}) {
  return scanCadenceSource(text, source, dictionary, parseCadenceOverrides(overrides));
}

it('measures the Alice lines before and after “straight”, including a contraction at its source offsets', () => {
  const text = 'The Hare didn’t answer. His eyes went to Alice. A nod.';
  const first = scan(text);
  expect(first.map(({ id, syllables, stress }) => [id, syllables, stress])).toEqual([
    ['F1:S1', 6, '010010'], ['F1:S2', 6, '011010'], ['F1:S3', 2, '01']
  ]);
  expect(first[0].words.map(word => [text.slice(word.start, word.end), word.stress, word.origin])).toEqual([
    ['The', '0', 'dictionary'], ['Hare', '1', 'dictionary'], ['didn’t', '00', 'dictionary'], ['answer', '10', 'dictionary']
  ]);
  expect(first[1].twin).toBeNull(); // Equal counts; the placement differs.
  expect(scan('His eyes went straight to Alice.')[0]).toMatchObject({ syllables: 7, stress: '0111010', terminal: 'weak' });
});

it('uses the tag to select attested noun and verb readings of the same spelling', () => {
  const [record, present] = scan('We will record the record. We will present the present.');
  expect(record.words.map(word => word.stress)).toEqual(['0', '0', '01', '0', '10']);
  expect(present.words.map(word => word.stress)).toEqual(['0', '0', '01', '0', '10']);
  expect(present.twin).toBe('F1:S1');
});

it('demotes function words and auxiliaries in context while retaining lexical verbs', () => {
  const [lexicalHave, auxiliaryHave, doQuestion] = scan('She has tea. She has already seen him. Did you do it?');
  expect(lexicalHave.words.map(word => word.stress)).toEqual(['0', '1', '1']);
  expect(auxiliaryHave.words[1].stress).toBe('0');
  expect(doQuestion.words.map(word => word.stress)).toEqual(['0', '0', '1', '0']);
  expect(scan('To her in the house, and on the hill.')[0]).toMatchObject({
    stress: '000010001', sags: [{ start: 1, length: 4 }, { start: 6, length: 3 }], terminal: 'stressed'
  });
});

it('computes twins within a source and treats known secondary stress as stressed', () => {
  const text = 'He went to her. She sat with him.';
  const [first, second] = scan(text, 4, { sat: 'S AE2 T' });
  expect(first).toMatchObject({ id: 'F4:S1', stress: '0100', twin: null });
  expect(second).toMatchObject({ id: 'F4:S2', stress: '0200', twin: 'F4:S1' });
  expect(scan('She sat with him.', 5)[0].twin).toBeNull();
  expect(scan('Sat.', 1, { sat: 'S AE2 T' })[0]).toMatchObject({ stress: '2', terminal: 'stressed' });
});

it('keeps the measured count but leaves unknown stress, breaking sags, twins and phoneme chains', () => {
  const text = 'To her glimfelin to her in. Glimfelin. Glimfelin.';
  const [interrupted, first, second] = scan(text);
  expect(interrupted).toMatchObject({ syllables: 8, stress: '00???000', sags: [{ start: 6, length: 3 }] });
  expect(interrupted.words[2]).toMatchObject({ start: 7, end: 16, stress: '???', origin: 'fallback' });
  expect(first).toMatchObject({ syllables: 3, terminal: 'unknown' });
  expect(second.twin).toBeNull();
  expect(scan('Next glimfelin stone.')[0].pileups).toEqual([]);
  // Its tag remains a pronoun even with no known pronunciation.
  const withoutHer = new Map(dictionary);
  withoutHer.delete('her');
  expect(scanCadenceSource('Her.', 1, withoutHer, new Map())[0].stress).toBe('?');
});

it('uses A3 breath spans and exact UTF-16 word positions, stopping consonant counts at pauses', () => {
  const text = '𐐀li went straight, cold—stone!';
  const name = '𐐀li';
  const [sentence] = scan(text, 2, { [name]: 'AA1 L IY0' });
  const [base] = measureSentences(text, 2);
  expect(sentence).toMatchObject({ id: base.id, start: base.start, end: base.end, syllables: 6 });
  expect(sentence.words[0]).toEqual({ start: 0, end: 4, stress: '10', origin: 'project' });
  expect(sentence.breaths).toEqual(base.pauses.map(({ start, end }, i) => ({ start, end, syllables: [4, 1, 1][i] })));
  expect(sentence.pileups).toEqual([{
    leftStart: text.indexOf('went'), leftEnd: text.indexOf('went') + 4,
    rightStart: text.indexOf('straight'), rightEnd: text.indexOf('straight') + 8,
    consonants: 5 // N T | S T R
  }]);
});

it('counts an all-consonant entry at each eligible boundary, with no invented terminal beat', () => {
  const [joined, alone] = scan('Cold hmm stone. Hmm.');
  expect(joined.syllables).toBe(2);
  expect(joined.pileups.map(({ consonants, leftStart, rightStart }) => [leftStart, rightStart, consonants]))
    .toEqual([[0, 5, 4], [5, 9, 4]]); // L D | HH M and HH M | S T
  expect(alone).toMatchObject({ syllables: 0, stress: '', terminal: 'none', twin: null });
});

it('keeps every numeral token in the word, breath and sentence counts as an unknown beat', () => {
  const text = 'In 1984 she paid 3.5 pounds.';
  const source = scan(text);
  expect(source).toHaveLength(1);
  const [sentence] = source;
  expect(sentence.words.map(word => [text.slice(word.start, word.end), word.stress, word.origin])).toEqual([
    ['In', '0', 'dictionary'], ['1984', '?', 'fallback'], ['she', '0', 'dictionary'], ['paid', '1', 'dictionary'],
    ['3', '?', 'fallback'], ['5', '?', 'fallback'], ['pounds', '1', 'dictionary']
  ]);
  expect(sentence).toMatchObject({
    stress: '0?01??1', syllables: 7, terminal: 'stressed', twin: null, sags: [], pileups: [],
    breaths: [{ start: 0, end: text.length - 1, syllables: 7 }]
  });
});

it('uses nineteen dictionary syllables on the passage whose readability heuristic counts twenty-one', () => {
  const text = 'Every different family gathered. Every family listened.';
  expect(scan(text).map(sentence => sentence.syllables)).toEqual([11, 8]);
});

it('keeps Unicode ellipsis and double-hyphen breaths separate while measuring a decimal inside one breath', () => {
  const text = 'Cold…stone--tea. Cold 3.5 stone.';
  const [dashes, decimal] = scan(text);
  expect(dashes).toMatchObject({
    id: 'F1:S1', syllables: 3, stress: '111', pileups: [],
    breaths: [{ start: 0, end: 4, syllables: 1 }, { start: 5, end: 10, syllables: 1 }, { start: 12, end: 15, syllables: 1 }]
  });
  expect(decimal).toMatchObject({
    id: 'F1:S2', syllables: 4, stress: '1??1', pileups: [],
    breaths: [{ start: 17, end: 31, syllables: 4 }]
  });
});
