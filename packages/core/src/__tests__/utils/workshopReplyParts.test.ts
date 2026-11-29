import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';
import { sanitizeWorkshopReplyForRetention, stripWorkshopReplyTrailersForStreaming } from '@/utils/workshopReplyControls';
import {
  isWorkshopReplyPartStarts,
  parseWorkshopReplyParts,
  workshopReplyParts,
  WORKSHOP_REPLY_SPLIT_MARKER as marker
} from '@/utils/workshopReplyParts';

const before = 'The first idea deserves a patient reading.';
const after = 'The second idea needs a steadier rhythm.';
const separate = (...parts: string[]) => parts.join(`\n${marker}\n`);

describe('Workshop persona reply parts', () => {
  it('returns offsets in the joined, marker-free text', () => {
    const parsed = parseWorkshopReplyParts(separate(before, after));
    expect(parsed).toEqual({ content: `${before}\n\n${after}`, replyPartStarts: [before.length + 2] });
    expect(workshopReplyParts(parsed.content, parsed.replyPartStarts)).toEqual([before, after]);
  });

  it('merges short fragments and keeps every word when it reaches the part cap', () => {
    const min = PROMPT_BUDGETS.workshopReplySplit.minPartCharacters;
    const parsed = parseWorkshopReplyParts(separate('Brief.', before, 'x'.repeat(min), after, before, after, 'End.'));
    expect(workshopReplyParts(parsed.content, parsed.replyPartStarts)).toEqual([
      `Brief.\n\n${before}`, 'x'.repeat(min), after, `${before}\n\n${after}\n\nEnd.`
    ]);
    expect(parsed.content).not.toContain(marker);
    expect(parseWorkshopReplyParts(separate(before, 'Short.'))).toEqual({ content: `${before}\n\nShort.` });
  });

  it.each(['````xml', '~~~xml'])('keeps literal markers inside a %s fence', opener => {
    const closed = opener.startsWith('~') ? '~~~~' : '````';
    const example = `${opener}\n${marker}\n${closed}`;
    const prose = `${before}\n\n${example}`;
    const parsed = parseWorkshopReplyParts(separate(prose, after));
    expect(workshopReplyParts(parsed.content, parsed.replyPartStarts)).toEqual([prose, after]);
    expect(parseWorkshopReplyParts(`${opener}\n${marker}`, true)).toEqual({ content: `${opener}\n${marker}` });
  });

  it('preserves indented Markdown and hard-break spaces while removing only marker-adjacent blank lines', () => {
    const first = '    const left = 1;\n    <prose-minion-split/>\n    const right = 2;';
    const second = '    <prose-minion-split/>\n    const next = 3;\nA line with a hard break  \ncontinues here.';
    const source = `${first}\n  \n${marker}\n\n${second}`;
    const expected = `${first}\n\n${second}`;
    for (const streaming of [true, false]) {
      const parsed = parseWorkshopReplyParts(source, streaming);
      expect(parsed).toEqual({ content: expected, replyPartStarts: [first.length + 2] });
      expect(workshopReplyParts(parsed.content, parsed.replyPartStarts)).toEqual([first, second]);
      expect(parseWorkshopReplyParts(parsed.content).content).toBe(expected);
    }
  });

  it('holds a dangling standalone marker prefix only during streaming', () => {
    const prefix = '<prose-minion-sp';
    const partial = `${before}\n${prefix}`;
    expect(parseWorkshopReplyParts(partial, true)).toEqual({ content: before });
    expect(parseWorkshopReplyParts(partial)).toEqual({ content: partial });
    const inline = `${before} ${marker}\n${after}`;
    expect(parseWorkshopReplyParts(inline, true)).toEqual({ content: inline });
    const indented = `    ${marker}`;
    expect(parseWorkshopReplyParts(indented)).toEqual({ content: indented });
  });

  it('leaves trailers to their owner before making parts', () => {
    const reply = `${separate(before, after)}\n<prose-minion-memory-proposal>\n${marker}\n</prose-minion-memory-proposal>`;
    expect(sanitizeWorkshopReplyForRetention(reply)).toBe(`${before}\n\n${after}`);
    const streamed = parseWorkshopReplyParts(stripWorkshopReplyTrailersForStreaming(reply), true);
    expect(workshopReplyParts(streamed.content, streamed.replyPartStarts)).toEqual([before, after]);
  });

  it('neutralizes writer and evidence examples of the reserved frame', () => {
    const quoted = neutralizeReservedPersonaPromptDelimiters(separate(before, after));
    expect(quoted).toContain('&lt;prose-minion-split/&gt;');
    expect(parseWorkshopReplyParts(quoted)).toEqual({ content: quoted });
  });

  it('fails closed on malformed persisted starts', () => {
    const content = `${before}\n\n${after}`;
    expect(isWorkshopReplyPartStarts(content, [before.length + 2])).toBe(true);
    for (const starts of [[], [0], [before.length + 1], [content.length], [before.length + 2, before.length + 2]]) {
      expect(isWorkshopReplyPartStarts(content, starts)).toBe(false);
      expect(workshopReplyParts(content, starts)).toEqual([content]);
    }
  });
});
