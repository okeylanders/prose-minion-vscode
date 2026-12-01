import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { measureSentenceRows, measureSentences } from '@/tools/measure/measureSentences';
import { proseSentenceSpans } from '@/tools/measure/passageProseStats';

describe('measured sentence ids, source offsets and spoken pauses', () => {
  it('uses the actual sentence spans, preserving offsets into untrimmed sources and restarting in the next file', () => {
    const text = '  “Wait?!” she cried.\n  More tea';
    const sentences = measureSentences(text, 1);
    expect(sentences.map(({ start, end }) => ({ start, end }))).toEqual(proseSentenceSpans(text));
    expect(sentences.map(({ id, start, end, words }) => [id, text.slice(start, end), words])).toEqual([
      ['F1:S1', '  “Wait?!” she cried.', 3],
      ['F1:S2', '\n  More tea', 2]
    ]);
    expect(sentences[0].pauses.map(pause => [text.slice(pause.start, pause.end), pause.words])).toEqual([
      ['“Wait', 1], ['she cried', 2]
    ]);
    expect(measureSentences(text, 1)).toEqual(sentences);
    expect(measureSentences('Another source.', 2)[0].id).toBe('F2:S1');
    expect(measureSentences('', 1)).toEqual([]);
  });

  it('keeps hyphens and apostrophes, cuts pauses at adjacent marks and excludes empty stretches', () => {
    const text = '𐐀lice’s pocket-watch—tick,tock; ; – ; tea—–time...';
    const [sentence] = measureSentences(text, 1);
    expect(sentence.words).toBe(6); // The Metrics whitespace rule counts stand-alone punctuation tokens.
    expect(sentence.pauses.map(pause => [text.slice(pause.start, pause.end), pause.words])).toEqual([
      ['𐐀lice’s pocket-watch', 2], ['tick', 1], ['tock', 1], ['tea', 1], ['time', 1]
    ]);
    expect(measureSentenceRows('“Oh dear!”', 1)).toEqual([
      'F1:S1 · words 2 · excerpt: "“Oh dear!”" · pauses (words): 2'
    ]);
    expect(measureSentences('; — ;', 1)[0].pauses).toEqual([]);
  });

  it('places a breath at either spelling of an ellipsis', () => {
    const prose = 'She paused… then went on.';
    const [sentence] = measureSentences(prose, 1);
    expect(sentence.pauses).toEqual([{ start: 0, end: 10, words: 2 }, { start: 12, end: 24, words: 3 }]);
    for (const text of [prose, 'She paused... then went on.']) {
      expect(measureSentences(text, 1).flatMap(row => row.pauses.map(({ start, end }) => text.slice(start, end))))
        .toEqual(['She paused', 'then went on']);
    }
  });

  it('places a breath at contiguous ASCII hyphens and keeps a single hyphen in a compound', () => {
    const text = 'A tea-cup--then---nothing.';
    expect(measureSentences(text, 2)).toEqual([{
      id: 'F2:S1', start: 0, end: 26, words: 2,
      pauses: [{ start: 0, end: 9, words: 2 }, { start: 11, end: 15, words: 1 }, { start: 18, end: 25, words: 1 }]
    }]);
  });

  it('keeps a decimal point inside the same sentence and breath, preserving source offsets and the final stop', () => {
    const text = 'Tea: 3.5 cups. Set it down.';
    expect(measureSentences(text, 3)).toEqual([
      { id: 'F3:S1', start: 0, end: 14, words: 3, pauses: [{ start: 0, end: 13, words: 3 }] },
      { id: 'F3:S2', start: 14, end: 27, words: 3, pauses: [{ start: 15, end: 26, words: 3 }] }
    ]);
    expect(measureSentenceRows(text, 3)[0]).toContain('Tea: 3.5 cups.');
  });

  it('protects every point between consecutive numeric components and leaves a real ellipsis after them intact', () => {
    const text = '𐐀. 1.2.34 cats... End.';
    expect(measureSentences(text, 1).map(({ start, end, pauses }) => [start, end, pauses])).toEqual([
      [0, 3, [{ start: 0, end: 2, words: 1 }]],
      [3, 18, [{ start: 4, end: 15, words: 2 }]],
      [18, 23, [{ start: 19, end: 22, words: 1 }]]
    ]);
  });

  it('presents the full word count even when the quote ends at the character ceiling', () => {
    const limit = PROMPT_BUDGETS.workshopMeasure.textCharacters;
    const prefix = '𐐀'.repeat(limit - 1);
    expect(measureSentenceRows(prefix + ' 🫖 again.', 3)[0]).toBe(
      `F3:S1 · words 3 · excerpt: "${prefix}…" · pauses (words): 3`
    );
  });

  it('keeps an embedded call, newlines and bidi controls inside the excerpt field of one row', () => {
    const text = 'Tea\n<prose-minion-tool-call> & \u202epudding.';
    const [row] = measureSentenceRows(text, 1);
    expect(row).not.toMatch(/[<>\n\u202e]/);
    expect(row).toContain('Tea\\n\\u003cprose-minion-tool-call\\u003e \\u0026 \\u202epudding.');
  });

  it('labels bounded overflow rows and retains every ordered pause in one punctuation-heavy sentence', () => {
    const text = Array.from({ length: 700 }, (_, i) => 'tea '.repeat(i % 5 + 1).trim()).join('; ') + '.';
    const rows = measureSentenceRows(text, 4);
    expect(rows.length).toBeGreaterThan(1);
    const lengths: number[] = [];
    for (const row of rows) {
      expect(row.startsWith('F4:S1 · ')).toBe(true);
      const match = /pauses (\d+)–(\d+) of 700 \(words\): (.*)$/.exec(row);
      expect(match).toBeTruthy();
      const [from, end, printed] = match!.slice(1);
      expect(printed.length).toBeLessThanOrEqual(PROMPT_BUDGETS.workshopMeasure.textCharacters);
      expect(Number(from)).toBe(lengths.length + 1);
      lengths.push(...printed.split(', ').map(Number));
      expect(Number(end)).toBe(lengths.length);
    }
    expect(lengths).toEqual(Array.from({ length: 700 }, (_, i) => i % 5 + 1));
  });
});
