import { createHash } from 'crypto';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { workshopReadEvidenceTokens } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import { aliceCapability, aliceLines, decodeHint, fileRow, hintsIn, manuscript, windowWith } from './resourceReadFixtures';

const { readBytes, readBytesMulti } = PROMPT_BUDGETS.workshopResource;
const path = 'tea & cake.md';
const numbered = (names = [path]) => ({
  capability: 'resource.read' as const, lineNumbers: true as const,
  files: names.map(name => ({ group: 'manuscript' as const, path: name }))
});

describe('numbered resource.read evidence', () => {
  it('keeps the unnumbered source and manifest when the same range is delivered', async () => {
    const content = '\r\n'.repeat(8) + 'Thé\r\n\r\n\tCake\r\nNext';
    const { capability, read, logged } = aliceCapability([manuscript(path, content)]);
    const range = { startLine: 9, endLine: 11 };
    const plain = await read([path], range);
    const result = await capability.fulfill({ ...numbered(), ...range });
    const body = ' 9\tThé\n10\t\n11\t\tCake';
    expect(result.content).toContain('\n' + body + '\n');
    expect(result.metadata).toMatchObject({ ...range, lineNumbers: true, bytes: Buffer.byteLength(body), windowBytes: Buffer.byteLength(body) });
    expect(hintsIn(result)).toEqual([]);
    expect(plain.metadata).not.toHaveProperty('lineNumbers');
    expect(plain.content).toContain('\nThé\n\n\tCake\n');
    expect(capability.deliveredSources(result)).toEqual(capability.deliveredSources(plain));
    expect(capability.deliveredSources(result)[0]).toMatchObject({
      sourceFingerprint: createHash('sha256').update(content).digest('hex'), lineRange: { start: 9, end: 11 }
    });
    expect(logged().join(' ')).not.toMatch(/tea|cake|Thé/i);
  });

  it.each([9, 99])('recalculates earlier padding at the boundary after %i', async startLine => {
    for (const extra of [0, 1]) {
      const cost = (String(startLine + 1).length + 1) * 2 + 1;
      const prose = 't'.repeat(readBytes - cost - 2 + extra);
      const content = '\n'.repeat(startLine - 1) + prose + '\né';
      const { capability } = aliceCapability([manuscript(path, content)]);
      const result = await capability.fulfill({ ...numbered(), startLine });
      expect(result.metadata).toMatchObject({ windowBytes: readBytes + extra, endLine: startLine + 1 - extra });
      if (extra) {
        expect(result.content).toContain('\n' + startLine + '\t' + prose + '\n');
        expect(result.metadata?.bytes).toBe(prose.length + String(startLine).length + 1);
        expect(hintsIn(result).map(decodeHint)).toEqual([{ ...numbered(), startLine: startLine + 1 }]);
      } else {
        expect(result.content).toContain('\n ' + startLine + '\t' + prose + '\n' + (startLine + 1) + '\té\n');
        expect(result.metadata?.bytes).toBe(readBytes);
        expect(hintsIn(result)).toEqual([]);
      }
    }
  });

  it('fits the escaped evidence for each file at its own width and explains numbering once', async () => {
    const { capability } = aliceCapability([
      manuscript(path, aliceLines(400, 95, '<Alice & Rabbit>')), manuscript('short.md', 'A\n\nB')
    ]);
    const result = await capability.fulfill(numbered([path, 'short.md']), windowWith(8_000));
    expect(workshopReadEvidenceTokens(result)).toBeLessThanOrEqual(4_000);
    expect(result.content?.match(/Numbered lines/g)).toHaveLength(1);
    expect(result.content).toContain('1\tA\n2\t\n3\tB');
    expect(fileRow(result, 'short.md')).toMatchObject({ bytes: 10, truncated: false });
    const end = fileRow(result, path).endLine as number;
    expect(end).toBeGreaterThan(10);
    expect(result.content).toContain('\n' + '1'.padStart(String(end).length) + '\t<Alice');
    expect(hintsIn(result).map(decodeHint)).toEqual([{ ...numbered(), startLine: end + 1 }]);
  });

  it('charges only admitted deliveries and includes prefixes in the remaining-turn minimum', async () => {
    const { capability } = aliceCapability([
      manuscript(path, 'A'.repeat(readBytes - 2)), manuscript('small.md', 'é'), manuscript('less.md', 'B'.repeat(readBytes - 5))
    ]);
    const declined = await capability.fulfill(numbered(), undefined, () => undefined);
    expect(declined.metadata?.bytes).toBe(readBytes);
    for (let i = 1; i < readBytesMulti / readBytes; i++) {
      expect((await capability.fulfill(numbered())).metadata?.bytes).toBe(readBytes);
    }
    expect((await capability.fulfill(numbered(['less.md']))).metadata?.bytes).toBe(readBytes - 3);
    const refused = await capability.fulfill(numbered(['small.md']));
    expect(refused.status).toBe('rejected');
    expect(refused.metadata).toMatchObject({ minimumBytes: 4, bytesLeft: 3, lineNumbers: true });
    expect(capability.deliveredSources(refused)).toEqual([]);
  });

  it('counts the prefix when a whole line would otherwise fit and advances over it', async () => {
    const { capability } = aliceCapability([manuscript(path, 'A'.repeat(readBytes - 1) + '\nNext')]);
    const failed = await capability.fulfill(numbered());
    expect(failed.metadata).toMatchObject({ outcome: 'line-too-long', lineBytes: readBytes + 1 });
    expect(capability.deliveredSources(failed)).toEqual([]);
    const hints = hintsIn(failed).map(decodeHint);
    expect(hints).toEqual([{ ...numbered(), startLine: 2 }]);
    const next = await capability.fulfill(hints[0]);
    expect(next.content).toContain('\n2\tNext\n');
    expect(hintsIn(next)).toEqual([]);
  });

  it.each([
    { names: ['manuscript/book-1/part-1/Drafts/Chapter One - The White Rabbit, the Duchess, the Mad Hatter and the Queen of Hearts.md', 'b.md'], free: 6_920 },
    { names: Array.from({ length: 6 }, (_, i) => `Drafts/chapter-${i}.md`), free: 7_380 }
  ])('measures all hints and the actual solo read before offering a retry with $free tokens', async ({ names, free }) => {
    const { capability } = aliceCapability(names.map(name => manuscript(name, 'a'.repeat(12_000))));
    for (const room of [free, free + 1_000]) {
      const result = await capability.fulfill(numbered(names), windowWith(room));
      const hints = hintsIn(result).map(decodeHint);
      const left = room - workshopReadEvidenceTokens(result);
      for (const hint of hints) {
        const next = await capability.fulfill(hint, windowWith(left));
        expect(next.metadata).toMatchObject({ startLine: 1, endLine: 1, bytes: 12_002 });
        expect(workshopReadEvidenceTokens(next)).toBeLessThanOrEqual(Math.floor(left / 2));
      }
      if (room > free) {
        expect(hints).toHaveLength(names.length);
      } else {
        expect(hints.length).toBeLessThan(names.length);
      }
    }
  });

  it('offers the same line only with fewer files when its numbered size fits alone', async () => {
    const files = Array.from({ length: 5 }, (_, i) => manuscript(i + '.md', 'A'.repeat(readBytes - (i ? 2 : 1))));
    const { capability } = aliceCapability(files);
    const result = await capability.fulfill(numbered(files.map(file => file.path)));
    const hints = hintsIn(result).map(decodeHint);
    expect(hints).toEqual(files.slice(1).map(file => ({ ...numbered([file.path]), startLine: 1 })));
    for (const hint of hints) {
      const next = await capability.fulfill(hint);
      expect(next.metadata?.bytes).toBe(readBytes);
      expect(hintsIn(next)).toEqual([]);
    }
  });
});
