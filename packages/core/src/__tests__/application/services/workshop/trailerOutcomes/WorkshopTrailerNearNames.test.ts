/**
 * "Did you mean…" (ADR 2026-12-04 D7): host code's nearest configured names,
 * never a model's; bounded; from the kept frame's own decoder.
 */

import {
  workshopBoundedEditDistance,
  workshopNearestNames,
  workshopTrailerNearNames,
  type WorkshopTrailerNameListing
} from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerNearNames';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const frame = (inner: string, kind: 'passage-search' | 'category-search' = 'passage-search') => ({
  kind,
  text: kind === 'passage-search'
    ? `<prose-minion-passage-search>\n<question>Where does Alice fall?</question>\n${inner}\n</prose-minion-passage-search>`
    : `<prose-minion-category-search>\n<category>Falling verbs</category>\n${inner}\n</prose-minion-category-search>`
});
const listing = (files: readonly { group: 'chapters' | 'characters'; relativePath: string }[]): WorkshopTrailerNameListing & { calls: number } => {
  const port = { calls: 0, listGroupFiles: async () => { port.calls += 1; return files; } };
  return port;
};
const signal = new AbortController().signal;

describe('nearest names', () => {
  it('measures case-folded edits, and stops past the bound', () => {
    expect(workshopBoundedEditDistance('Chaptrs', 'chapters', 4)).toBe(1);
    expect(workshopBoundedEditDistance('a', 'abcdefghij', 4)).toBe(5);
  });

  it('keeps the nearest within the bound, nearest first, never the name itself, at most suggestedNames', () => {
    expect(workshopNearestNames('chaptr', ['characters', 'chapters', 'manuscript'])).toEqual(['chapters']);
    expect(workshopNearestNames('chapters', ['chapters', 'Chapters'])).toEqual([]);
    const many = Array.from({ length: 9 }, (_, index) => `alice-${index}.md`);
    expect(workshopNearestNames('alice-.md', many, true)).toHaveLength(PROMPT_BUDGETS.workshopTrailerRepair.suggestedNames);
  });

  it('matches a path by its last segment too', () => {
    expect(workshopNearestNames('rabit-hole.md', ['book/one/rabbit-hole.md', 'book/one/tea-party.md'], true)).toEqual(['book/one/rabbit-hole.md']);
  });
});

describe('a kept frame\'s names', () => {
  it('offers context groups for an unknown group', async () => {
    expect(await workshopTrailerNearNames(frame('<group>chaptrs</group>'), ['unknown-group'], undefined, signal)).toEqual(['chapters']);
  });

  it('offers paths from the named group\'s listing for an unknown file, in a category search too', async () => {
    const port = listing([
      { group: 'characters', relativePath: 'cast/the-white-rabbit.md' },
      { group: 'chapters', relativePath: 'cast/the-white-rabit.md' },
      { group: 'characters', relativePath: 'cast/the-duchess.md' }
    ]);
    expect(await workshopTrailerNearNames(frame('<path group="characters">cast/white-rabbit.md</path>', 'category-search'), ['unknown-file'], port, signal))
      .toEqual(['cast/the-white-rabbit.md']);
    expect(port.calls).toBe(1);
  });

  it('reads no listing for a reason that names no file, and gives nothing for an undecodable or cut frame', async () => {
    const port = listing([]);
    expect(await workshopTrailerNearNames(frame('<path group="characters">a.md</path>'), ['malformed'], port, signal)).toEqual([]);
    expect(port.calls).toBe(0);
    expect(await workshopTrailerNearNames({ kind: 'passage-search', text: '<prose-minion-passage-search><question>' }, ['unknown-group'], port, signal)).toEqual([]);
    expect(await workshopTrailerNearNames({ ...frame('<group>chaptrs</group>'), cut: true }, ['unknown-group'], port, signal)).toEqual([]);
    expect(await workshopTrailerNearNames({ kind: 'memory', text: '<prose-minion-memory-proposal></prose-minion-memory-proposal>' }, ['unknown-group'], port, signal)).toEqual([]);
  });

  it('gives no file names when the listing cannot be read', async () => {
    const port: WorkshopTrailerNameListing = { listGroupFiles: async () => { throw new Error('scan failed'); } };
    expect(await workshopTrailerNearNames(frame('<path group="characters">a.md</path>'), ['unknown-file'], port, signal)).toEqual([]);
  });
});
