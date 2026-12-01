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
