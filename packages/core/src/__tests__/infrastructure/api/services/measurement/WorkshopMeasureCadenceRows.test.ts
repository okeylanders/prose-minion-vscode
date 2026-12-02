import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';
import { workshopCadenceRows, workshopCadenceSentenceRows, workshopCadenceSummaryRows } from '@services/measurement/WorkshopMeasureCadenceRows';

function singleWord(text: string, stress: string): CadenceSentence {
  return {
    id: 'F2:S1', start: 0, end: text.length, syllables: stress.length, stress,
    words: [{ start: 0, end: text.length, stress, origin: 'fallback' }],
    twin: null, sags: [], terminal: 'unknown',
    breaths: [{ start: 0, end: text.length, syllables: stress.length }], pileups: []
  };
}

describe('bounded cadence evidence', () => {
  it('retains every fallback beat and spelling code point across separate, ranged rows', () => {
    const limit = PROMPT_BUDGETS.workshopMeasure.textCharacters;
    const text = '𐐀'.repeat(limit + 3) + '<&\n' + 'a'.repeat(limit);
    const stress = '?'.repeat(2 * limit + 7);
    const rows = workshopCadenceRows(text, [singleWord(text, stress)]);
    expect(rows).toContain(`F2:S1 · syllables ${stress.length} · terminal unknown · twin none · span [0,${text.length})`);
    expect(rows).toContain(`F2:S1 · words 1 · unknown-stress words 1 · unknown syllable beats ${stress.length} · sags 0 · breaths 1 · pileups 0`);
    for (const name of ['stress', 'word 1 stress']) {
      const beats = rows.filter(row => row.startsWith(`F2:S1 · ${name} `));
      expect(beats).toEqual([
        `F2:S1 · ${name} 1–${limit}: ${'?'.repeat(limit)}`,
        `F2:S1 · ${name} ${limit + 1}–${2 * limit}: ${'?'.repeat(limit)}`,
        `F2:S1 · ${name} ${2 * limit + 1}–${stress.length}: ???????`
      ]);
    }
    const chunks = rows.filter(row => row.startsWith('F2:S1 · word 1 text '));
    let next = 0;
    for (const row of chunks) {
      expect(row).not.toMatch(/[<>\n\r]/);
      const match = / text \[(\d+),(\d+)\): (.*)$/.exec(row)!;
      expect(Number(match[1])).toBe(next);
      const restored: string = match[3].startsWith('"') ? JSON.parse(match[3]) : match[3];
      expect(restored).toBe(text.slice(next, Number(match[2])));
      expect([...restored].length).toBeLessThanOrEqual(limit);
      expect(restored).not.toMatch(/\p{Cs}/u);
      next = Number(match[2]);
    }
    expect(next).toBe(text.length);
  });

  it('keeps a zero-syllable fallback visibly unknown and enumerates zero measurements', () => {
    const rows = workshopCadenceRows('X', [singleWord('X', '')]);
    expect(rows).toContain('F2:S1 · syllables 0 · terminal unknown · twin none · span [0,1)');
    expect(rows).toContain('F2:S1 · words 1 · unknown-stress words 1 · unknown syllable beats 0 · sags 0 · breaths 1 · pileups 0');
    expect(rows).toContain('F2:S1 · word 1 [0,1) · fallback · syllables 0 · text: X · stress: none');
  });

  it('shows the unknown beat of a numeral in the words view', () => {
    const rows = workshopCadenceRows('1984', [singleWord('1984', '?')]);
    expect(rows).toContain('F2:S1 · syllables 1 · terminal unknown · twin none · span [0,4)');
    expect(rows).toContain('F2:S1 · words 1 · unknown-stress words 1 · unknown syllable beats 1 · sags 0 · breaths 1 · pileups 0');
    expect(rows).toContain('F2:S1 · word 1 [0,4) · fallback · syllables 1 · text: 1984 · stress: ?');
  });
});

describe('cadence views', () => {
  const empty: CadenceSentence = {
    id: 'F1:S1', start: 0, end: 1, stress: '', syllables: 0, terminal: 'none',
    twin: null, sags: [], breaths: [], pileups: [], words: []
  };
  const ordinary: CadenceSentence = {
    ...empty, id: 'F1:S2', syllables: 3, stress: '102', terminal: 'stressed',
    breaths: [{ start: 0, end: 2, syllables: 3 }]
  };
  const affected: CadenceSentence = {
    ...ordinary, id: 'F1:S3', twin: 'F1:S2', terminal: 'weak', stress: '1000001000', syllables: 10,
    breaths: [{ start: 1, end: 3, syllables: 4 }, { start: 4, end: 9, syllables: 6 }],
    sags: [{ start: 2, length: 5 }, { start: 8, length: 3 }],
    pileups: [{ leftStart: 4, leftEnd: 5, rightStart: 6, rightEnd: 9, consonants: 3 }]
  };
  const uncertain: CadenceSentence = {
    ...empty, id: 'F1:S4', syllables: 1, stress: '?', terminal: 'unknown', breaths: [{ start: 0, end: 1, syllables: 1 }]
  };

  it('summarizes each source before naming just its affected sentences once, counting runs and boundaries', () => {
    expect(workshopCadenceSummaryRows([[empty, ordinary, affected, uncertain], []])).toEqual([
      'F1 · sentences 4 · syllables 14 · twins 1 · sags 2 · terminal stressed 1, weak 1, unknown 1, none 1' +
        ' · breaths 4 · median breath 3.5 syllables · longest breath 6 syllables · pileups 1 (5+ consonants: 0)',
      'F2 · sentences 0 · syllables 0 · twins 0 · sags 0 · terminal stressed 0, weak 0, unknown 0, none 0' +
        ' · breaths 0 · median breath none · longest breath none · pileups 0 (5+ consonants: 0)',
      'F1:S3 · twin F1:S2 · sags 2 · 5+ consonant pileups 0'
    ]);
    expect(workshopCadenceSummaryRows([[ordinary, affected]])[0]).toContain('median breath 4 syllables');
  });

  it('counts all pileups, flags only heavy ones or separate twin/sag evidence, and lists overlaps once', () => {
    const boundary = (consonants: number) => ({ leftStart: 0, leftEnd: 1, rightStart: 2, rightEnd: 3, consonants });
    const small = { ...ordinary, id: 'F1:S1', pileups: [boundary(4)] };
    const heavy = { ...ordinary, id: 'F1:S2', pileups: [boundary(5), boundary(4)] };
    const overlap = { ...affected, id: 'F1:S3', pileups: [boundary(5), boundary(6), boundary(3)] };
    const sag = { ...ordinary, id: 'F1:S4', sags: [{ start: 1, length: 3 }] };
    const twin = { ...ordinary, id: 'F1:S5', twin: 'F1:S4' };
    const [total, ...flags] = workshopCadenceSummaryRows([[small, heavy, overlap, sag, twin]]);
    expect(total).toContain('pileups 6 (5+ consonants: 3)');
    expect(flags).toEqual([
      'F1:S2 · twin none · sags 0 · 5+ consonant pileups 1',
      'F1:S3 · twin F1:S2 · sags 2 · 5+ consonant pileups 2',
      'F1:S4 · twin none · sags 1 · 5+ consonant pileups 0',
      'F1:S5 · twin F1:S4 · sags 0 · 5+ consonant pileups 0'
    ]);
    expect(workshopCadenceSentenceRows([small, heavy])[0]).toContain('pileups 1');
    expect(workshopCadenceRows('Cut reed.', [small])).toContain('F1:S1 · pileup 1 [0,1) + [2,3) · consonants 4');
  });

  it('keeps normal sentence maps, unknowns and zero beats on a single row per sentence', () => {
    expect(workshopCadenceSentenceRows([empty, affected, uncertain])).toEqual([
      'F1:S1 · syllables 0 · terminal none · twin none · sags 0 · breaths 0 · pileups 0 · stress: none',
      'F1:S3 · syllables 10 · terminal weak · twin F1:S2 · sags 2 · breaths 2 · pileups 1 · stress: 1000001000',
      'F1:S4 · syllables 1 · terminal unknown · twin none · sags 0 · breaths 1 · pileups 0 · stress: ?'
    ]);
  });

  it('continues long compact stress maps from the first undisplayed beat and then starts the next sentence', () => {
    const width = PROMPT_BUDGETS.workshopMeasure.textCharacters;
    const stress = '2'.repeat(width) + '?'.repeat(width) + '1';
    const detailed = { ...empty, syllables: stress.length, stress };
    const [first, second, last, next] = workshopCadenceSentenceRows([detailed, ordinary]);
    expect(first).toContain(` · stress 1–${width}: ${'2'.repeat(width)}`);
    expect(second).toBe(`F1:S1 · stress ${width + 1}–${2 * width}: ${'?'.repeat(width)}`);
    expect(last).toBe(`F1:S1 · stress ${2 * width + 1}–${2 * width + 1}: 1`);
    expect(next).toContain('F1:S2 · syllables 3');
  });
});
