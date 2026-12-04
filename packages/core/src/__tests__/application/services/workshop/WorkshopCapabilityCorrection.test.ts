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
import type { ToolCallRepairInput, ToolCallRepairSuggestion } from '@services/helper/tasks/ToolCallRepairTask';
import type { HelperRunResult } from '@services/helper/HelperAgentService';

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

function correction(answer: HelperRunResult<ToolCallRepairSuggestion> | Error, options: { mode?: string; signal?: AbortSignal; repair?: boolean } = {}) {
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
    readPrompt: async (path) => `The grammar from ${path}.`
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
