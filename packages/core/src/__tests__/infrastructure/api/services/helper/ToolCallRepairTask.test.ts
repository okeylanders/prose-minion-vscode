/**
 * The `tool-call-repair` task's codec and input (ADR 2026-12-04 D8): exact
 * fields, `corrected` non-empty within the reply's bound and free to span
 * lines, `whatChanged` one line within its own; every fault a drop with its
 * kind, never a clip. The input is bounded field by field and as a whole,
 * the attempt never cut inside a placeholder, and the log's counts carry no
 * text. *Alice* fixtures.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { readHelperReply } from '@services/helper/HelperReply';
import { HELPER_TASK_POLICIES } from '@services/helper/HelperTaskPolicies';
import {
  TOOL_CALL_REPAIR_POLICY,
  buildToolCallRepairInput,
  decodeToolCallRepair,
  toolCallRepairSent,
  type ToolCallRepairInput
} from '@services/helper/tasks/ToolCallRepairTask';

const BUDGET = PROMPT_BUDGETS.helper['tool-call-repair'];
const read = (content: string, finishReason?: string) => readHelperReply(TOOL_CALL_REPAIR_POLICY, content, finishReason);

const SUGGESTION = {
  corrected: '<prose-minion-passage-search>\n<question>⟦1⟧</question>\n<group>chapters</group>\n</prose-minion-passage-search>',
  whatChanged: 'Renamed the frame\'s tag to prose-minion-passage-search; kept ⟦1⟧.'
};

const INPUT: ToolCallRepairInput = {
  form: 'trailer',
  name: 'prose-minion-passage-search',
  attempt: '<passage-search>\n<question>⟦1⟧</question>\n<group>chapters</group>\n</passage-search>',
  reason: 'the frame\'s tag is misspelled',
  grammar: '<prose-minion-passage-search>\n<question>…</question>\n<group>…</group>\n</prose-minion-passage-search>',
  names: []
};

const placeholders = (count: number, from = 1) =>
  Array.from({ length: count }, (_, index) => `<quote>⟦${from + index}⟧</quote>`).join('\n');

describe('tool-call-repair codec', () => {
  it('reads a suggestion with exactly its two fields, trimmed, `corrected` keeping its lines', () => {
    expect(decodeToolCallRepair(SUGGESTION)).toEqual({ ok: true, value: SUGGESTION });
    expect(decodeToolCallRepair({ corrected: `\n  ${SUGGESTION.corrected}\n`, whatChanged: ` ${SUGGESTION.whatChanged}  ` }))
      .toEqual({ ok: true, value: SUGGESTION });
  });

  it('drops a suggestion missing a field, or holding one the task does not define', () => {
    expect(decodeToolCallRepair({ whatChanged: SUGGESTION.whatChanged })).toEqual({ ok: false, fault: 'missing-field' });
    expect(decodeToolCallRepair({ corrected: SUGGESTION.corrected })).toEqual({ ok: false, fault: 'missing-field' });
    expect(decodeToolCallRepair({})).toEqual({ ok: false, fault: 'missing-field' });
    expect(decodeToolCallRepair({ ...SUGGESTION, confidence: 0.9 })).toEqual({ ok: false, fault: 'unknown-field' });
    expect(decodeToolCallRepair({ ...SUGGESTION, note: 'Alice fell.' })).toEqual({ ok: false, fault: 'unknown-field' });
  });

  it('drops an empty or non-string field', () => {
    expect(decodeToolCallRepair({ ...SUGGESTION, corrected: '' })).toEqual({ ok: false, fault: 'empty-field' });
    expect(decodeToolCallRepair({ ...SUGGESTION, corrected: ' \n\t ' })).toEqual({ ok: false, fault: 'empty-field' });
    expect(decodeToolCallRepair({ ...SUGGESTION, whatChanged: '   ' })).toEqual({ ok: false, fault: 'empty-field' });
    expect(decodeToolCallRepair({ ...SUGGESTION, corrected: ['<prose-minion-passage-search/>'] })).toEqual({ ok: false, fault: 'wrong-type' });
    expect(decodeToolCallRepair({ ...SUGGESTION, corrected: null })).toEqual({ ok: false, fault: 'wrong-type' });
    expect(decodeToolCallRepair({ ...SUGGESTION, whatChanged: 3 })).toEqual({ ok: false, fault: 'wrong-type' });
  });

  it('drops a field over its bound, never clipping it', () => {
    const corrected = 'A'.repeat(BUDGET.responseCharacters);
    expect(decodeToolCallRepair({ ...SUGGESTION, corrected })).toEqual({ ok: true, value: { ...SUGGESTION, corrected } });
    expect(decodeToolCallRepair({ ...SUGGESTION, corrected: `${corrected}A` })).toEqual({ ok: false, fault: 'over-bound' });
    const whatChanged = 'A'.repeat(BUDGET.whatChangedCharacters);
    expect(decodeToolCallRepair({ ...SUGGESTION, whatChanged })).toEqual({ ok: true, value: { ...SUGGESTION, whatChanged } });
    expect(decodeToolCallRepair({ ...SUGGESTION, whatChanged: `${whatChanged}A` })).toEqual({ ok: false, fault: 'over-bound' });
  });

  it.each([
    ['a line break', 'Renamed the tag.\nKept ⟦1⟧.'],
    ['a carriage return', 'Renamed the tag.\rKept ⟦1⟧.'],
    ['a tab', 'Renamed\tthe tag.'],
    ['a C1 control', 'Renamed\u0085the tag.'],
    ['a line separator', 'Renamed the tag.\u2028Kept ⟦1⟧.'],
    ['a paragraph separator', 'Renamed the tag.\u2029Kept ⟦1⟧.']
  ])('drops a `whatChanged` holding %s', (_name, whatChanged) => {
    expect(decodeToolCallRepair({ ...SUGGESTION, whatChanged })).toEqual({ ok: false, fault: 'multi-line' });
  });

  it('reads through the shared parser, and refuses a reply cut off, too long or not JSON', () => {
    expect(read(JSON.stringify(SUGGESTION))).toEqual({ ok: true, value: SUGGESTION, repairs: [] });
    expect(read(`\`\`\`json\n${JSON.stringify(SUGGESTION)}\n\`\`\``)).toEqual({ ok: true, value: SUGGESTION, repairs: ['code-fence'] });
    expect(read(JSON.stringify(SUGGESTION), 'length')).toEqual({ ok: false, fault: 'cut-off' });
    expect(read(JSON.stringify({ ...SUGGESTION, corrected: 'A'.repeat(BUDGET.responseCharacters) }))).toEqual({ ok: false, fault: 'too-long' });
    expect(read(SUGGESTION.corrected)).toEqual({ ok: false, fault: 'malformed-json' });
    expect(read('["<prose-minion-passage-search/>"]')).toEqual({ ok: false, fault: 'not-an-object' });
  });

  it('is in the registry, at temperature 0 with its own ceiling and a short timeout', () => {
    expect(HELPER_TASK_POLICIES['tool-call-repair']).toBe(TOOL_CALL_REPAIR_POLICY);
    expect(TOOL_CALL_REPAIR_POLICY.promptSection).toBe('helper/10-tool-call-repair.md');
    expect(TOOL_CALL_REPAIR_POLICY.call).toEqual({
      temperature: 0,
      outputTokens: BUDGET.outputTokens,
      responseCharacters: BUDGET.responseCharacters,
      timeoutMs: 15_000
    });
  });

  it('leaves the reply room for a corrected attempt at its bound, JSON-escaped, beside its line', () => {
    expect(BUDGET.responseCharacters).toBeGreaterThan(BUDGET.attemptCharacters + BUDGET.whatChangedCharacters);
  });
});

describe('tool-call-repair input', () => {
  it('sends the form, the host\'s words, the skeleton, the grammar and the names as plain data', () => {
    expect(buildToolCallRepairInput({ ...INPUT, form: 'call', names: ['chapters', 'characters'] })).toEqual({
      form: 'call',
      name: INPUT.name,
      reason: INPUT.reason,
      attempt: INPUT.attempt,
      grammar: INPUT.grammar,
      names: ['chapters', 'characters']
    });
  });

  it('cuts the attempt to its bound, never inside a placeholder', () => {
    const attempt = `<frame>\n${placeholders(400)}\n</frame>`;
    expect(attempt.length).toBeGreaterThan(BUDGET.attemptCharacters);
    const sent = buildToolCallRepairInput({ ...INPUT, attempt }).attempt as string;
    expect(sent.length).toBeLessThanOrEqual(BUDGET.attemptCharacters);
    expect(attempt.startsWith(sent)).toBe(true);
    expect(sent.lastIndexOf('⟦')).toBeLessThan(sent.lastIndexOf('⟧'));

    // A bound that lands inside `⟦123⟧` ends before it.
    const head = 'A'.repeat(BUDGET.attemptCharacters - 2);
    expect(buildToolCallRepairInput({ ...INPUT, attempt: `${head}⟦123⟧` }).attempt).toBe(head);
  });

  it('never ends a cut field on half a surrogate pair', () => {
    const grammar = `${'A'.repeat(BUDGET.grammarCharacters - 1)}🐇🐇`;
    const sent = buildToolCallRepairInput({ ...INPUT, grammar }).grammar as string;
    expect(sent).toBe('A'.repeat(BUDGET.grammarCharacters - 1));
  });

  it('cuts the grammar to its bound, and sends at most its names', () => {
    const grammar = 'Write one request at the very end of your reply. '.repeat(100);
    const names = Array.from({ length: BUDGET.names + 3 }, (_, index) => `Wonderland/rabbit-hole-${index}.md`);
    const data = buildToolCallRepairInput({ ...INPUT, grammar, names });
    expect(data.grammar).toBe(grammar.slice(0, BUDGET.grammarCharacters));
    expect(data.names).toEqual(names.slice(0, BUDGET.names));
  });

  it('holds the whole request within its characters when escapes swell it: the grammar\'s tail first, then names, then the attempt\'s tail', () => {
    const whole = (input: ToolCallRepairInput) => JSON.stringify(buildToolCallRepairInput(input)).length;
    // A quotation mark or line break takes two characters as JSON; a bell takes six.
    const grammar = '"\n'.repeat(BUDGET.grammarCharacters);
    const attempt = `<frame a="⟦1⟧">\n${'\u0007'.repeat(BUDGET.attemptCharacters)}`;
    const names = Array.from({ length: BUDGET.names }, (_, index) => `Wonderland/${'Rabbit "Hole"\n'.repeat(30)}${index}.md`);
    const heavy = { ...INPUT, attempt, grammar, names };
    const sent = toolCallRepairSent(heavy);
    expect(sent.grammar).toBe('');
    expect(sent.names).toEqual([]);
    expect(attempt.startsWith(sent.attempt)).toBe(true);
    // Cut by exactly what was over: within one bell's six characters of the bound.
    expect(whole(heavy)).toBeLessThanOrEqual(BUDGET.inputCharacters);
    expect(whole(heavy)).toBeGreaterThan(BUDGET.inputCharacters - 6);

    // When the grammar's tail is enough, names and the attempt go whole.
    const longNames = Array.from({ length: BUDGET.names }, (_, index) => `Wonderland/${'a'.repeat(240)}${index}.md`);
    const mild = { ...INPUT, grammar, names: longNames };
    const boundedGrammar = grammar.slice(0, BUDGET.grammarCharacters);
    expect(JSON.stringify({ ...buildToolCallRepairInput({ ...mild, grammar: '' }), grammar: boundedGrammar }).length).toBeGreaterThan(BUDGET.inputCharacters);
    const mildSent = toolCallRepairSent(mild);
    expect(mildSent.grammar.length).toBeGreaterThan(0);
    expect(mildSent.grammar.length).toBeLessThan(BUDGET.grammarCharacters);
    expect(mildSent.names).toEqual(longNames);
    expect(mildSent.attempt).toBe(INPUT.attempt);
    expect(whole(mild)).toBeLessThanOrEqual(BUDGET.inputCharacters);
    expect(whole(mild)).toBeGreaterThan(BUDGET.inputCharacters - 2);
  });

  it('describes the input by counts alone, never its text', () => {
    const input: ToolCallRepairInput = {
      form: 'trailer',
      name: 'Alice-Rabbit-Hole',
      attempt: '<highlight>\n<quote>Alice fell down the rabbit hole.</quote>\n<why>⟦1⟧</why>\n</highlight>',
      reason: 'the Cheshire Cat grinned at the frame',
      grammar: 'The Queen of Hearts shouts "Off with her head!" at every malformed frame.',
      names: ['Wonderland/Mad Hatter.md', 'Wonderland/March Hare.md']
    };
    const counts = TOOL_CALL_REPAIR_POLICY.describeInput(input);
    /* eslint-disable @typescript-eslint/naming-convention -- the log line's keys are its count's words. */
    expect(counts).toEqual({
      'attempt characters': input.attempt.length,
      'attempt characters left out': 0,
      placeholders: 1,
      'grammar characters': input.grammar.length,
      names: 2
    });
    /* eslint-enable @typescript-eslint/naming-convention */
    expect(Object.values(counts).every((count) => typeof count === 'number')).toBe(true);
    const described = JSON.stringify(counts);
    for (const word of ['Alice', 'Rabbit', 'Cheshire', 'Queen', 'Hatter', 'Hare', 'Wonderland', 'highlight', 'quote', '⟦']) {
      expect(described).not.toContain(word);
    }
  });

  it('counts what was left out of a cut attempt', () => {
    const attempt = `<frame>\n${placeholders(400)}\n</frame>`;
    const counts = TOOL_CALL_REPAIR_POLICY.describeInput({ ...INPUT, attempt });
    const sent = toolCallRepairSent({ ...INPUT, attempt }).attempt;
    expect(counts['attempt characters']).toBe(sent.length);
    expect(counts['attempt characters left out']).toBe(attempt.length - sent.length);
    expect(counts.placeholders).toBe(sent.match(/⟦\d+⟧/g)?.length);
  });
});
