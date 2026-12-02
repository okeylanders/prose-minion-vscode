import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  CADENCE_PRONUNCIATION_LIMITS as limits,
  isCadencePronunciationName, normalizeCadenceWord, parseCadenceOverrides, parseCadencePronunciation
} from '@/tools/measure/cadence/cadencePronunciations';

describe('workspace pronunciation lists', () => {
  it('reads bounded stress patterns alongside ARPABET and shares name validation with the writer', () => {
    const result = parseCadenceOverrides({ quillaby: ' 1\t0   2 ', zella: 'Z EH1 L AH0' });
    expect(result.get('quillaby')).toEqual({ stress: '102', initial: 0, final: 0 });
    expect(result.get('zella')).toEqual({ stress: '10', initial: 1, final: 0, lastPhoneme: 'AH0' });
    const max = Array<string>(limits.phonemes).fill('0').join(' ');
    expect(parseCadencePronunciation(max)?.stress).toBe('0'.repeat(limits.phonemes));
    for (const invalid of [max + ' 1', '10', '1 3', '1 AE0', 'S 1', '', '   ', [], null]) {
      expect(parseCadencePronunciation(invalid)).toBeUndefined();
    }
    expect(isCadencePronunciationName('Éloïse’s')).toBe(true);
    expect(isCadencePronunciationName('Two words')).toBe(false);
    expect(isCadencePronunciationName('𐐀'.repeat(limits.nameCharacters + 1))).toBe(false);
  });

  it('uses normalized Unicode names and preserves primary, secondary and unstressed vowels and edge consonants', () => {
    const name = "Éloïse’s";
    const spelling = name.normalize('NFD').toUpperCase().replace('’', "'");
    const result = parseCadenceOverrides({ [spelling]: 'EY1 L OW2 IY0 S', ['March-Hare']: 'M AA1 R CH' });
    expect(result.get(normalizeCadenceWord(name))).toEqual({ stress: '120', initial: 0, final: 1, lastPhoneme: 'S' });
    expect(result.get('march-hare')).toEqual({ stress: '1', initial: 1, final: 2, lastPhoneme: 'CH' });
  });

  it('takes the first valid pronunciation per normalized key and ignores individual malformed entries', () => {
    const entries = Object.fromEntries([
      ['DINAH', 'unrecognized'], ['Dinah', 'D AY1 N AH0'], ['dinah', 'D IY2 N AH0'],
      ['Mad Hatter', 'AE1'], ['badDigit', 'T1 AE1'], ['missingDigit', 'AE T'], ['unknownPhone', 'AE1 XX'],
      ['noVowel', 'SH'], ['excessStress', 'AH3'], ['4th', 'F AO1 R TH'], ['Dash-', 'D AE1 SH'],
      ['empty', ''], ['notText', ['AY1']], ['é!', 'EY1'], ['constructor', 'K AH0 N S T R AH1 K T ER0']
    ]);
    const list = parseCadenceOverrides(entries);
    expect([...list]).toEqual([
      ['dinah', { stress: '10', initial: 1, final: 0, lastPhoneme: 'AH0' }],
      ['constructor', { stress: '010', initial: 1, final: 0, lastPhoneme: 'ER0' }]
    ]);
    for (const value of [undefined, null, 4, 'Dinah', ['D AY1 N AH0']]) {
      expect(parseCadenceOverrides(value).size).toBe(0);
    }
  });

  it('bounds names by Unicode code points and pronunciations by phonemes', () => {
    const max = '𐐨'.repeat(limits.nameCharacters);
    const phones = ['AY1', ...Array<string>(limits.phonemes - 1).fill('N')].join(' ');
    expect([...parseCadenceOverrides({ [max]: phones, [max + 'x']: 'AY1', over: phones + ' N' })])
      .toEqual([[max, { stress: '1', initial: 0, final: limits.phonemes - 1, lastPhoneme: 'N' }]]);
  });

  it('considers only the first bounded set of own entries, without retaining a previous project', () => {
    const names = Array.from({ length: limits.entries }, (_, i) =>
      'Name' + String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26));
    const list = Object.assign(Object.create({ inherited: 'IH0' }) as Record<string, string>,
      Object.fromEntries(names.map(name => [name, 'AH0'])), { late: 'EY1' });
    const first = parseCadenceOverrides(list);
    expect([...first.keys()]).toEqual(names.map(normalizeCadenceWord));
    expect([...parseCadenceOverrides({ late: 'L EY1 T' }).keys()]).toEqual(['late']);
    expect(first.has('late')).toBe(false);
  });

  it('decodes the project setting and examples in both the generated and hand-written help', () => {
    const root = resolve(__dirname, '../../../../../../..');
    const manifest = JSON.parse(readFileSync(resolve(root, 'apps/vscode-extension/package.json'), 'utf8'));
    const key = 'proseMinion.cadence.pronunciations';
    const setting = manifest.contributes.configuration.properties[key];
    expect(setting).toMatchObject({ type: 'object', scope: 'window', default: {}, maxProperties: limits.entries,
      additionalProperties: { type: 'string' } });
    const help = (area: string) => readFileSync(resolve(root, 'packages/core/resources/help', area + '.md'), 'utf8');
    const section = help('workshop').split('## Project pronunciations\n')[1].split('\n## ')[0];
    expect(section).toContain(`first ${limits.entries} entries`);
    expect(section).toContain(`${limits.nameCharacters} characters per name`);
    expect(section).toContain(`${limits.phonemes} phonemes per pronunciation`);
    const sample = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(section)![1]);
    const generated = help('settings').split('## Setting cadence pronunciations\n')[1].split('\n## ')[0];
    const inline = JSON.parse(/`(\{.*?\})`/.exec(generated)![1]);
    expect(inline).toEqual(sample[key]);
    expect([...parseCadenceOverrides(sample[key])]).toEqual([['dinah', { stress: '10', initial: 1, final: 0, lastPhoneme: 'AH0' }]]);
  });
});
