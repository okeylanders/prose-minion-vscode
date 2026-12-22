import * as fs from 'fs';
import * as path from 'path';
import { WritingToolsAssistant } from '@/tools/assist/writingToolsAssistant';

const RESOURCES = path.resolve(__dirname, '../../../../resources');
const FOCUS_PROMPT = 'system-prompts/writing-tools-assistant/focus/decision-points.md';
const STANDALONE_PROMPT = 'standalone-prompts/decision-points-standalone.md';

const readResource = (file: string): string => fs.readFileSync(path.join(RESOURCES, file), 'utf8');

/** The instructions a run really sends when its prompt files cannot load. */
const fallbackInstructions = async (): Promise<string> => {
  const engine = {
    runInitial: jest.fn().mockResolvedValue({ content: '', usedGuides: [], requestedResources: [], artifacts: [] })
  };
  const promptLoader = {
    loadSharedPrompts: jest.fn().mockResolvedValue(''),
    loadPrompts: jest.fn().mockRejectedValue(new Error('Resource unavailable'))
  };
  const assistant = new WritingToolsAssistant(engine as never, promptLoader as never, (() => undefined) as never);
  await assistant.analyze({ text: 'Alice counted the spoons.' }, { focus: 'decision-points' });
  return engine.runInitial.mock.calls[0][0].systemMessage;
};

const between = (text: string, start: string, end: string): string => {
  const from = text.indexOf(start);
  const to = text.indexOf(end, from);
  if (from < 0 || to < 0) {
    throw new Error(`Expected "${start}" followed by "${end}"`);
  }
  return text.slice(from, to);
};

const SPEECH_TAG = /\b(said|told|asked|answered)\b/i;
const CARVE_OUT = /\*said\*, \*told\*, \*asked\*,? (and )?\*answered\*\)? are meant to be invisible: do not flag them in any section, or replace them with another tag, louder or quieter, in any suggestion, revision or variation\./i;

describe('Decision Points leaves plain speech tags alone', () => {
  it.each([
    ['the focus prompt', async () => readResource(FOCUS_PROMPT), '**Verbs to flag:**', '**Adjectives to flag:**'],
    ['the standalone prompt', async () => readResource(STANDALONE_PROMPT), '**Verbs to flag:**', '**Adjectives to flag:**'],
    ['the fallback', fallbackInstructions, '- **Verbs:**', '- **Adjectives:**']
  ] as const)('%s exempts them and lists none as a verb to flag', async (_name, load, verbs, adjectives) => {
    const text = await load();
    const verbsToFlag = between(text, verbs, adjectives);

    expect(verbsToFlag).toContain('walked');
    expect(verbsToFlag).not.toMatch(SPEECH_TAG);
    expect(text).toMatch(CARVE_OUT);
    expect(text).toContain('A weak verb or an intensifier beside a tag can still be flagged.');
  });

  it.each([FOCUS_PROMPT, STANDALONE_PROMPT])('%s makes the exemption where it says middle-gradient is appropriate', file => {
    // Ahead of "Flag but note", which would otherwise ask for these tags as acceptable flags.
    const exemption = between(
      readResource(file), '### When Middle-Gradient IS Appropriate', 'Flag but note when middle-gradient serves purpose'
    );
    expect(exemption).toMatch(CARVE_OUT);
    expect(exemption).toContain('Leave them out of Low Priority too.');
  });
});
