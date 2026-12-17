/**
 * Try again's help for one kept frame (ADR 2026-12-04 D7, D8), through the
 * real skeleton, refill, extractor and settlement:
 *
 * - the helper is given the skeleton, the host's reason phrase, the shipped
 *   grammar and the names, never a value (Astra P2);
 * - a correction reaches the persona only when the production code accepts
 *   it after the refill (H2);
 * - the host never runs one (H3): nothing here sends, stages or settles a
 *   card, and the settlers are asked only to check;
 * - `off` asks the helper nothing, and names still come.
 */

import { WorkshopTrailerFrameHelperService, type WorkshopToolCallRepairHelper } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerFrameHelperService';
import { checkWorkshopTrailerSuggestion, type WorkshopTrailerSuggestionSettlers } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerSuggestionCheck';
import { resolveWorkshopReplyPassageSearch, type WorkshopPassageSearchListing } from '@/application/services/workshop/passageSearch/WorkshopReplyPassageSearch';
import { resolveWorkshopReplyCategorySearch } from '@/application/services/workshop/categorySearch/WorkshopReplyCategorySearch';
import type { ToolCallRepairInput, ToolCallRepairSuggestion } from '@services/helper/tasks/ToolCallRepairTask';
import type { HelperRunResult } from '@services/helper/HelperAgentService';

const QUESTION = 'Where does the White Rabbit check his watch?';
const DROPPED = { kind: 'passage-search' as const, text: `<passage-search>\n<question>${QUESTION}</question>\n<group>chaptrs</group>\n</passage-search>` };
const GOOD = `<prose-minion-passage-search>\n<question>⟦1⟧</question>\n<group>chapters</group>\n</prose-minion-passage-search>`;

const listing: WorkshopPassageSearchListing = {
  listGroupFiles: async (groups) => groups.map((group) => ({ group, relativePath: 'rabbit-hole.md', absolutePath: `/alice/${group}/rabbit-hole.md` })),
  matchPatterns: async () => undefined
};
const settlers = (): WorkshopTrailerSuggestionSettlers & { asked: number } => {
  const port = {
    asked: 0,
    passageSearch: (reply: string, signal: AbortSignal) => { port.asked += 1; return resolveWorkshopReplyPassageSearch(reply, { hasExcerpt: true, listing, signal }); },
    categorySearch: (reply: string, signal: AbortSignal) => resolveWorkshopReplyCategorySearch(reply, { hasExcerpt: true, listing, signal })
  };
  return port;
};
const helperAnswering = (answer: HelperRunResult<ToolCallRepairSuggestion>): WorkshopToolCallRepairHelper & { inputs: ToolCallRepairInput[] } => {
  const helper = { inputs: [] as ToolCallRepairInput[], run: jest.fn(async (_task: 'tool-call-repair', input: ToolCallRepairInput) => { helper.inputs.push(input); return answer; }) };
  return helper;
};
const service = (helper: WorkshopToolCallRepairHelper, mode: string = 'auto', ports = settlers()) => {
  const logs: string[] = [];
  return {
    logs,
    ports,
    service: new WorkshopTrailerFrameHelperService({
      helper,
      settings: { get: <T>() => mode as unknown as T },
      listing: () => listing,
      settlers: ports,
      readPrompt: async (path) => `The grammar from ${path}.`,
      log: (line) => logs.push(line)
    })
  };
};
const signal = new AbortController().signal;
const drafted = (corrected: string, whatChanged = 'Renamed the tag; kept ⟦1⟧ and fixed the group.'): HelperRunResult<ToolCallRepairSuggestion> => ({ kind: 'drafted', value: { corrected, whatChanged } });

describe('the helper sees the shape, never a value', () => {
  it('sends the skeleton, the host\'s phrase, the grammar and the names', async () => {
    const helper = helperAnswering(drafted(GOOD));
    await service(helper).service.help(DROPPED, ['unknown-group'], signal);
    expect(helper.inputs).toEqual([{
      form: 'trailer',
      name: 'prose-minion-passage-search',
      // The misspelled group is no configured group, so it is hidden too; the host's nearest name stands in (PR #417 Astra P2).
      attempt: '<passage-search>\n<question>⟦1⟧</question>\n<group>⟦2⟧</group>\n</passage-search>',
      reason: 'a group it named is not a context group',
      grammar: 'The grammar from workshop-personas/passage-search-request.md.',
      names: ['chapters']
    }]);
    expect(JSON.stringify(helper.inputs)).not.toContain('White Rabbit');
    expect(JSON.stringify(helper.inputs)).not.toContain('chaptrs');
  });
});

describe('H2: only a checked correction reaches the persona', () => {
  it('returns the refilled request and "What changed" with no placeholder', async () => {
    const { service: help, logs } = service(helperAnswering(drafted(GOOD)));
    const result = await help.help(DROPPED, ['unknown-group'], signal);
    expect(result).toEqual({
      names: ['chapters'],
      correction: {
        corrected: `<prose-minion-passage-search>\n<question>${QUESTION}</question>\n<group>chapters</group>\n</prose-minion-passage-search>`,
        whatChanged: 'Renamed the tag; kept your value and fixed the group.'
      }
    });
    expect(logs.join('\n')).toBe('[WorkshopTrailerRepair] tool-call-repair suggested (kind=passage-search, placeholders=2)');
  });

  it('drops a correction the settlement refuses, one the refill refuses, and a helper fault', async () => {
    for (const [answer, outcome] of [
      [drafted('<prose-minion-passage-search>\n<question>⟦1⟧</question>\n<group>chaptrs</group>\n</prose-minion-passage-search>'), 'not-checked'],
      [drafted('<prose-minion-passage-search>\n<question>Where is the Queen?</question>\n<group>chapters</group>\n</prose-minion-passage-search>'), 'not-checked'],
      [drafted('<prose-minion-category-search>\n<category>⟦1⟧</category>\n<group>chapters</group>\n</prose-minion-category-search>'), 'not-checked'],
      [{ kind: 'rejected', fault: 'too-long' } as const, 'not-checked'],
      [{ kind: 'failed', reason: 'timeout' } as const, 'failed']
    ] as const) {
      const { service: help, logs } = service(helperAnswering(answer));
      expect((await help.help(DROPPED, ['unknown-group'], signal)).correction).toBeUndefined();
      expect(logs.join('\n')).toContain(`tool-call-repair ${outcome} (kind=passage-search`);
      expect(logs.join('\n')).not.toMatch(/Rabbit|chaptrs|chapters/);
    }
  });
});

describe('when the helper is not asked', () => {
  it('asks nothing when the setting is off, and the names still come', async () => {
    const helper = helperAnswering(drafted(GOOD));
    const { service: help, logs } = service(helper, 'off');
    expect(await help.help(DROPPED, ['unknown-group'], signal)).toEqual({ names: ['chapters'] });
    expect(helper.run).not.toHaveBeenCalled();
    expect(logs).toEqual(['[WorkshopTrailerRepair] tool-call-repair off (kind=passage-search)']);
  });

  it('asks nothing for a kind it cannot check, a reason no form fixes, a cut frame or one with no skeleton', async () => {
    const helper = helperAnswering(drafted(GOOD));
    const { service: help } = service(helper);
    await help.help({ kind: 'memory', text: '<prose-minion-memory-proposal><title>Alice</title></prose-minion-memory-proposal>' }, ['malformed'], signal);
    await help.help(DROPPED, ['catalog-unreadable', 'no-excerpt'], signal);
    // A request the response limit cut is missing its own text: no correction restores it (amendment 2026-12-17b).
    await help.help(DROPPED, ['cut-off'], signal);
    await help.help({ ...DROPPED, cut: true }, ['malformed'], signal);
    await help.help({ kind: 'passage-search', text: '<passage-search><question>a < b</question></passage-search>' }, ['malformed'], signal);
    expect(helper.run).not.toHaveBeenCalled();
  });
});

describe('H3: the host never runs a suggestion', () => {
  it('only checks: the one settlement asked is the check\'s own, and no card or run comes back', async () => {
    const { service: help, ports } = service(helperAnswering(drafted(GOOD)));
    const result = await help.help(DROPPED, ['unknown-group'], signal);
    expect(ports.asked).toBe(1);
    expect(Object.keys(result).sort()).toEqual(['correction', 'names']);
    expect(Object.keys(result.correction!).sort()).toEqual(['corrected', 'whatChanged']);
  });
});

describe('the check itself', () => {
  const check = (text: string) => checkWorkshopTrailerSuggestion('passage-search', text, settlers(), signal);
  const frame = `<prose-minion-passage-search>\n<question>${QUESTION}</question>\n<group>chapters</group>\n</prose-minion-passage-search>`;

  it('accepts one well-formed frame of the kind, standing alone, that settles with no drop', async () => {
    expect(await check(frame)).toBe(true);
  });

  it('refuses prose around it, two frames, a misspelled tag and a frame that settles with a drop', async () => {
    expect(await check(`Here it is.\n\n${frame}`)).toBe(false);
    expect(await check(`${frame}\n${frame}`)).toBe(false);
    expect(await check(frame.replace(/prose-minion-passage-search/g, 'passage-search'))).toBe(false);
    expect(await check(frame.replace('chapters', 'chaptrs'))).toBe(false);
    expect(await checkWorkshopTrailerSuggestion('memory', frame, settlers(), signal)).toBe(false);
  });
});
