import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';
import { workshopCadenceRows } from '@services/measurement/WorkshopMeasureCadenceRows';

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
});
