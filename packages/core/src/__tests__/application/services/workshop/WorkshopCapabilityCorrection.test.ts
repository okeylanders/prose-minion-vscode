/**
 * A rejected call's correction (ADR 2026-12-04 D9, D10), through the real
 * codec, skeleton and refill:
 *
 * - today's words, unchanged, first;
 * - a trailer written as a call gets that trailer's form, with no model, and
 *   the name as written is never echoed;
 * - with repair on, the helper sees the call's skeleton only, and its answer
 *   reaches the persona only when the codec reads it as a request of the same
 *   operation (H2); nothing here runs it (H3);
 * - off, a fault no form fixes, several calls, or a stopped turn asks nothing.
 */

import { WorkshopCapabilityCorrection, workshopCapabilityCorrectionWords, type WorkshopCapabilityRepairPorts } from '@/application/services/workshop/WorkshopCapabilityCorrection';
import { WorkshopCapabilityXmlCodec, type WorkshopCapabilityInspection } from '@/application/services/workshop/WorkshopCapabilityXmlCodec';
import { toolCallRepairSent, type ToolCallRepairInput, type ToolCallRepairSuggestion } from '@services/helper/tasks/ToolCallRepairTask';
import type { HelperRunResult } from '@services/helper/HelperAgentService';
import * as fs from 'fs';
import * as path from 'path';

type Rejection = Extract<WorkshopCapabilityInspection, { kind: 'invalid' }>;
const codec = new WorkshopCapabilityXmlCodec();
const MISSPELLED = '<prose-minion-tool-call name="dictionary.lookup"><wordd>liminal</wordd><context>The Rabbit pauses at the threshold.</context><purpose>Tone for Alice.</purpose></prose-minion-tool-call>';
const CORRECTED = '<prose-minion-tool-call name="dictionary.lookup"><word>⟦1⟧</word><context>⟦2⟧</context><purpose>⟦3⟧</purpose></prose-minion-tool-call>';

const rejectionOf = (candidate: string): Rejection => {
  const inspection = codec.inspect(candidate);
  if (inspection.kind !== 'invalid') {
    throw new Error(`expected a rejection, got ${inspection.kind}`);
  }
  return inspection;
};

const PROMPTS = path.join(__dirname, '../../../../../resources/system-prompts');

function correction(answer: HelperRunResult<ToolCallRepairSuggestion> | Error, options: { mode?: string; signal?: AbortSignal; repair?: boolean; shipped?: boolean } = {}) {
  const inputs: ToolCallRepairInput[] = [];
  const logs: string[] = [];
  const helper = {
    run: jest.fn(async (_task: 'tool-call-repair', input: ToolCallRepairInput) => {
      inputs.push(input);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    })
  };
  const ports: WorkshopCapabilityRepairPorts = {
    helper,
    settings: { get: <T>() => (options.mode ?? 'auto') as unknown as T },
    readPrompt: async (file) => (options.shipped ? fs.readFileSync(path.join(PROMPTS, file), 'utf8') : `The grammar from ${file}.`)
  };
  const subject = new WorkshopCapabilityCorrection(options.repair === false ? undefined : ports, codec,
    options.signal ?? new AbortController().signal, (line) => logs.push(line));
  return { subject, helper, inputs, logs };
}

const drafted = (corrected: string, whatChanged = 'Renamed <wordd> to <word>; kept ⟦1⟧, ⟦2⟧ and ⟦3⟧.'): HelperRunResult<ToolCallRepairSuggestion> =>
  ({ kind: 'drafted', value: { corrected, whatChanged } });

describe('today\'s words', () => {
  it('are unchanged, and come first', async () => {
    const rejection = rejectionOf(MISSPELLED);
    expect(workshopCapabilityCorrectionWords(rejection)).toBe(
      `Your Workshop capability request was rejected (${rejection.reason}). Field: wordd. ` +
      'Do not claim that the capability ran. Either send one corrected bare XML call using the documented closed schema, or answer honestly without it.'
    );
    const { subject } = correction(drafted(CORRECTED));
    expect((await subject.instruction(rejection, MISSPELLED)).startsWith(workshopCapabilityCorrectionWords(rejection))).toBe(true);
  });
});

describe('a saved record\'s rejected request (ADR 2026-12-15 D8, amended 2026-12-24)', () => {
  it.each(['reports.catalog', 'reports.read', 'dictionary.history', 'dictionary.entry'])(
    '%s: a name its grammar does not have is never repeated, and no value reaches the helper', async operation => {
      const call = `<prose-minion-tool-call name="${operation}"><secret-name>private snippet</secret-name></prose-minion-tool-call>`;
      const { subject, inputs, logs } = correction({ kind: 'rejected', fault: 'too-long' }, { shipped: true });
      const instruction = await subject.instruction(rejectionOf(call), call);
      expect(instruction).toContain('unexpected-field');
      expect(JSON.stringify([logs, instruction])).not.toMatch(/secret-name|private snippet/);
      expect(inputs).toHaveLength(1);
      expect(JSON.stringify(inputs)).not.toContain('private snippet');
      expect(toolCallRepairSent(inputs[0]).grammar).toContain(`<prose-minion-tool-call name="${operation}"`);
    });

  it.each([
    ['a path with no group attribute', '<path>alice/06.md</path>'],
    ['no field at all', '']
  ])('reports.catalog with %s: names the group and both places it can go', async (_label, body) => {
    const call = `<prose-minion-tool-call name="reports.catalog">${body}</prose-minion-tool-call>`;
    const { subject } = correction({ kind: 'rejected', fault: 'too-long' });
    const instruction = await subject.instruction(rejectionOf(call), call);
    expect(instruction).toContain('(missing-field). Field: group.');
    expect(instruction).toContain('<group>chapters</group>');
    expect(instruction).toContain('<path group="chapters">');
    expect(instruction).not.toContain('alice');
  });

  it('names the id a read left out, with no word about groups', () => {
    const words = workshopCapabilityCorrectionWords(rejectionOf('<prose-minion-tool-call name="reports.read"></prose-minion-tool-call>'));
    expect(words).toContain('Field: id.');
    expect(words).not.toContain('<group>');
  });

  it('quotes a checked correction, the persona\'s own label put back exactly', async () => {
    const call = '<prose-minion-tool-call name="dictionary.history"><word>rabbit  hole</word><file>Novel/alice/06.md</file></prose-minion-tool-call>';
    const { subject } = correction(drafted(
      '<prose-minion-tool-call name="dictionary.history"><query>⟦1⟧</query><file>⟦2⟧</file></prose-minion-tool-call>', 'Renamed the first field.'));
    expect(await subject.instruction(rejectionOf(call), call)).toContain(
      '<prose-minion-tool-call name="dictionary.history"><query>rabbit  hole</query><file>Novel/alice/06.md</file></prose-minion-tool-call>');
  });

  it('never supplies a group the persona did not write', async () => {
    const call = '<prose-minion-tool-call name="reports.catalog"><path>alice/06.md</path></prose-minion-tool-call>';
    const { subject } = correction(drafted('<prose-minion-tool-call name="reports.catalog"><path group="chapters">⟦1⟧</path></prose-minion-tool-call>'));
    expect(await subject.instruction(rejectionOf(call), call)).toBe(workshopCapabilityCorrectionWords(rejectionOf(call)));
  });
});

describe('a trailer written as a call (D10)', () => {
  it('shows the trailer\'s form in host words, asks no model and never echoes the name', async () => {
    const candidate = '<prose-minion-tool-call name="passage.search"><question>Where does Alice fall?</question></prose-minion-tool-call>';
    const rejection = rejectionOf(candidate);
    expect(rejection).toMatchObject({ reason: 'unknown-capability', operation: 'passage.search' });
    const { subject, helper } = correction(drafted(CORRECTED));
    const words = await subject.instruction(rejection, candidate);
    expect(words).toContain('It named a passage search, which is not a capability call');
    expect(words).toContain('<prose-minion-passage-search>\n<question>');
    expect(words).not.toContain('passage.search');
    expect(helper.run).not.toHaveBeenCalled();
  });

  it('keeps today\'s words for an unknown name that is no trailer', async () => {
    const candidate = '<prose-minion-tool-call name="secrets.read"></prose-minion-tool-call>';
    const { subject } = correction(drafted(CORRECTED));
    expect(await subject.instruction(rejectionOf(candidate), candidate)).toBe(workshopCapabilityCorrectionWords(rejectionOf(candidate)));
  });

  it('keeps the name as written on the rejection, bounded', () => {
    const long = `passage.${'search'.repeat(40)}`;
    const rejection = rejectionOf(`<prose-minion-tool-call name="${long}"></prose-minion-tool-call>`);
    expect(rejection.operation?.length).toBe(80);
  });
});

describe('a checked corrected call (D8, D9)', () => {
  it('gives the helper the skeleton only, with the family\'s grammar', async () => {
    const { subject, inputs } = correction(drafted(CORRECTED));
    await subject.instruction(rejectionOf(MISSPELLED), `Let me look it up.\n\n${MISSPELLED}`);
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({
      form: 'call',
      name: 'dictionary.lookup',
      attempt: '<prose-minion-tool-call name="dictionary.lookup"><wordd>⟦1⟧</wordd><context>⟦2⟧</context><purpose>⟦3⟧</purpose></prose-minion-tool-call>',
      reason: 'rejected (unexpected-field), field wordd',
      names: []
    });
    expect(inputs[0].grammar).toContain('## Workshop Capability Protocol');
    // The grammar is the shipped contract, whose own example names a word; the attempt and reason carry none of the persona's.
    expect(JSON.stringify({ ...inputs[0], grammar: '' })).not.toMatch(/liminal|Rabbit|Alice/);
  });

  it('quotes the refilled call, checked by the codec, with "What changed" and no placeholder', async () => {
    const { subject, logs } = correction(drafted(CORRECTED));
    const words = await subject.instruction(rejectionOf(MISSPELLED), MISSPELLED);
    const block = words.slice(words.indexOf('A corrected request'));
    expect(block.split('\n')).toEqual([
      'A corrected request, checked by the host (send it yourself if it is what you meant; the host sends nothing):',
      '<prose-minion-tool-call name="dictionary.lookup"><word>liminal</word><context>The Rabbit pauses at the threshold.</context><purpose>Tone for Alice.</purpose></prose-minion-tool-call>',
      'What changed: Renamed &lt;wordd&gt; to &lt;word&gt;; kept your value, your value and your value.'
    ].map((line) => line.replace(/&lt;wordd&gt;/, '<wordd>').replace(/&lt;word&gt;/, '<word>')));
    expect(codec.inspect(block.split('\n')[1])).toMatchObject({ kind: 'request', request: { capability: 'dictionary.lookup', word: 'liminal' } });
    expect(logs).toEqual(['[WorkshopCapabilityCorrection] tool-call-repair suggested (operation=dictionary.lookup, placeholders=3)']);
  });

  it('drops a correction the codec refuses, one of another operation, one the refill refuses, and a helper fault', async () => {
    for (const [answer, outcome] of [
      [drafted('<prose-minion-tool-call name="dictionary.lookup"><wordd>⟦1⟧</wordd></prose-minion-tool-call>'), 'not-checked'],
      [drafted('<prose-minion-tool-call name="dictionary.full-entry"><word>⟦1⟧</word><context>⟦2⟧</context><purpose>⟦3⟧</purpose></prose-minion-tool-call>'), 'not-checked'],
      [drafted('<prose-minion-tool-call name="dictionary.lookup"><word>liminal</word><context>⟦2⟧</context><purpose>⟦3⟧</purpose></prose-minion-tool-call>'), 'not-checked'],
      [{ kind: 'rejected', fault: 'too-long' } as const, 'not-checked'],
      [{ kind: 'failed', reason: 'timeout' } as const, 'failed'],
      [new Error('provider down'), 'failed']
    ] as const) {
      const { subject, logs } = correction(answer);
      expect(await subject.instruction(rejectionOf(MISSPELLED), MISSPELLED)).toBe(workshopCapabilityCorrectionWords(rejectionOf(MISSPELLED)));
      expect(logs.join('\n')).toContain(`tool-call-repair ${outcome} (operation=dictionary.lookup`);
      expect(logs.join('\n')).not.toMatch(/liminal|Rabbit|Alice/);
    }
  });
});

describe('the operation\'s own section of its grammar (PR #417 review P2-3)', () => {
  it.each([
    'dictionary.full-entry', 'resource.read', 'analysis.run', 'transcript.reactions', 'memory.read', 'lens.read',
    'help.read', 'history.diff', 'locations.check', 'problems.read', 'measure.cadence'
  ])('%s: what is sent to the helper holds its own form', async (operation) => {
    const candidate = `<prose-minion-tool-call name="${operation}"><zzunknown>x</zzunknown></prose-minion-tool-call>`;
    const rejection = rejectionOf(candidate);
    expect(rejection.operation).toBe(operation);
    const { subject, inputs } = correction({ kind: 'rejected', fault: 'too-long' }, { shipped: true });
    await subject.instruction(rejection, candidate);
    expect(inputs).toHaveLength(1);
    expect(toolCallRepairSent(inputs[0]).grammar).toContain(`<prose-minion-tool-call name="${operation}"`);
  });
});

describe('what the helper sees of a rejected call (PR #417 Astra P2)', () => {
  it('shows a value in a named slot only when it is checked: no path, id, closed word or group that is the writer\'s text', async () => {
    const candidate = '<prose-minion-tool-call name="resource.read"><group>Alice\'s secret diary</group>'
      + '<path group="Queen of Hearts">Drafts/Alice and the Queen.md</path><startLine>one</startLine><endLine>40</endLine>'
      + '<zzunknown>The Rabbit is late</zzunknown></prose-minion-tool-call>';
    const { subject, inputs } = correction({ kind: 'rejected', fault: 'too-long' });
    await subject.instruction(rejectionOf(candidate), candidate);
    expect(inputs[0].attempt).toBe('<prose-minion-tool-call name="resource.read"><group>⟦1⟧</group>'
      + '<path group="⟦2⟧">⟦3⟧</path><startLine>⟦4⟧</startLine><endLine>40</endLine><zzunknown>⟦5⟧</zzunknown></prose-minion-tool-call>');
    expect(JSON.stringify({ ...inputs[0], grammar: '' })).not.toMatch(/Alice|Queen|Rabbit|diary|one/);
  });

  it('shows a configured group, a count and the operation\'s own name; anything in another slot is a placeholder', async () => {
    const candidate = '<prose-minion-tool-call name="transcript.read"><session>chapters</session><detail>full</detail><page>2</page>'
      + '<zzunknown>chapters</zzunknown></prose-minion-tool-call>';
    const { subject, inputs } = correction({ kind: 'rejected', fault: 'too-long' });
    await subject.instruction(rejectionOf(candidate), candidate);
    expect(inputs[0].attempt).toBe('<prose-minion-tool-call name="transcript.read"><session>⟦1⟧</session><detail>⟦2⟧</detail>'
      + '<page>2</page><zzunknown>⟦3⟧</zzunknown></prose-minion-tool-call>');
  });

  it('refuses a correction that changes or drops a value: the refill keeps every one (P3-4)', async () => {
    for (const corrected of [
      // A dropped filter.
      '<prose-minion-tool-call name="dictionary.lookup"><word>⟦1⟧</word><context>⟦2⟧</context></prose-minion-tool-call>',
      // A configured group no one wrote.
      '<prose-minion-tool-call name="dictionary.lookup"><word>⟦1⟧</word><context>⟦2⟧</context><purpose>⟦3⟧</purpose><group>chapters</group></prose-minion-tool-call>'
    ]) {
      const { subject } = correction(drafted(corrected));
      expect(await subject.instruction(rejectionOf(MISSPELLED), MISSPELLED)).toBe(workshopCapabilityCorrectionWords(rejectionOf(MISSPELLED)));
    }
  });
});

describe('when the helper is not asked', () => {
  it('off, absent, stopped, several calls or a fault no form fixes: today\'s words alone', async () => {
    const stopped = new AbortController();
    stopped.abort();
    const words = workshopCapabilityCorrectionWords(rejectionOf(MISSPELLED));
    for (const options of [{ mode: 'off' }, { repair: false }, { signal: stopped.signal }]) {
      const { subject, helper } = correction(drafted(CORRECTED), options);
      expect(await subject.instruction(rejectionOf(MISSPELLED), MISSPELLED)).toBe(words);
      expect(helper.run).not.toHaveBeenCalled();
    }
    const { subject, helper } = correction(drafted(CORRECTED));
    const twice = `${MISSPELLED}\n${MISSPELLED}`;
    await subject.instruction(rejectionOf(twice), twice);
    await subject.instruction({ kind: 'invalid', reason: 'oversized-input', operation: 'dictionary.lookup' }, MISSPELLED);
    expect(helper.run).not.toHaveBeenCalled();
  });
});
