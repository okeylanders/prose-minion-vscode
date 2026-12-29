import { directed } from '@/application/services/readAloud/readAloudDirection';
import { findThoughts } from '@/application/services/readAloud/readAloudThoughts';
import { scansionCommentary } from '@/application/services/readAloud/scansionCommentary';
import { spokenText } from '@/application/services/readAloud/spokenText';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const thoughtsIn = (passage: string) => {
  const spoken = spokenText(passage);
  return findThoughts(spoken).map(({ start, end }) => spoken.text.slice(start, end));
};
const read = (passage: string, carrier: 'marks' | 'notes', report?: string) => {
  const spoken = spokenText(passage);
  return directed(spoken.text, { carrier, thoughts: findThoughts(spoken), ...(report && { report }) });
};

it.each([
  ['a line of its own', 'She fell.\n\n*Curiouser and curiouser!*\n\nShe landed.', ['Curiouser and curiouser!']],
  ['underscores', '_How late it is._ She ran.', ['How late it is.']],
  ['a line broken off', '*But if he—* The door opened.', ['But if he—']],
  ['several sentences', '*Not here. Not now. Where?*', ['Not here. Not now. Where?']],
  ['a line over two rows', '*I shall be\nlate!* she thought.', ['I shall be\nlate!']],
  ['one in a list and one in a quotation block', '- *Run.*\n\n> *Hide.*', ['Run.', 'Hide.']],
  ['a line led in', 'Alice thought *I shall be late!* and ran.\n\nShe knew it: *Too small.*', ['I shall be late!', 'Too small.']],
  ['lower case after a sentence that ended', 'She stopped. *no. not here.*', ['no. not here.']]
])('hears a thought in %s', (_name, passage, found) => { expect(thoughtsIn(passage)).toEqual(found); });

it.each([
  ['a title', 'She was reading *Through the Looking-Glass* again.'], ['a stressed word', 'It was *very* late.'],
  ['a stressed word that ends its sentence', 'The key was *hers.* And what was *that?*'], ['a stressed word that starts a row', 'The key was\n*hers.*'], ['a title that ends in a mark', 'She had read *Which Way Now?* twice.'],
  ['a stressed word after a comma', 'It was late, *very.*'], ['bold', '**Drink me.**'], ['a word someone stresses aloud', '“I said *no!*” cried the Queen.'],
  ['sums', '2 * 3 * 4. That is 24.'], ['a name with lines in it', 'the file alice_ch_3. was open'], ['code', '`*never.*`'], ['an escaped star', '\\*Not this.\\*']
])('hears none in %s', (_name, passage) => { expect(thoughtsIn(passage)).toEqual([]); });

it('puts one mark before each thought and leaves every word as it was', () => {
  const passage = 'She stopped. *Which way? Left? Right?* Nobody answered.\n\n*Left, then.*';
  expect(read(passage, 'marks')).toEqual({
    text: 'She stopped. [quietly, a private thought] Which way? Left? Right? Nobody answered.\n\n[quietly, a private thought] Left, then.'
  });
});

it('quotes the thoughts in a note, and tells one from speech in the same words by its place', () => {
  expect(read('*Late again.* She ran.', 'notes')).toEqual({
    text: 'Late again. She ran.',
    instructions: 'This line is a character\'s private thought, not speech. Say it quietly and close, as if inside the character\'s head: "Late again." Read everything else naturally.'
  });
  const { instructions } = read('“Off with her head!” said the Queen. The King looked away.\n\n*Off with her head!*\n\nAlice blinked. *How silly.*', 'notes');
  expect(instructions).toContain('"Off with her head!" where it follows "the Queen. The King looked away."; and "How silly." Read everything else naturally.');
});

it('names so many thoughts and gathers the rest', () => {
  const { named } = PROMPT_BUDGETS.readAloud.thoughts;
  const many = Array.from({ length: named + 5 }, (_, i) => `*Thought number ${i} is here.*`).join('\n\n');
  const { instructions } = read(many, 'notes');
  expect(instructions).toContain(`Thought number ${named - 1} is here.`);
  expect(instructions).not.toContain(`Thought number ${named} is here.`);
  expect(instructions).toContain('; and every other line set apart as a thought.');
});

it('sends the plain text when there is nothing to say', () => {
  for (const carrier of ['marks', 'notes'] as const) { expect(read('She ran.', carrier)).toEqual({ text: 'She ran.' }); }
});

describe('a Scansion Report’s comments', () => {
  const report = ['> A note', '', '### 1. 🔍 __Quick Diagnostic__', '', 'It lands.', '', '| a | b |', '|---|---|', '', '#### S1', '', 'Soft.', '', '### 7. 🗣️ __Voice__', '', 'Hers.', '',
    '### 8. 💡 __Revision Priorities__', '', 'Cut S2.', '', '### 9. ✏️ __Sample Revisions__', '', '```', 'A rewritten line.', '```', '', '## Measured', '', '| S1 | 9 |'].join('\n');

  it('are its sections on the passage as written, and no rewrite or table', () => {
    const kept = scansionCommentary(report);
    expect(kept).toBe('### 1. 🔍 __Quick Diagnostic__\n\nIt lands.\n\n#### S1\n\nSoft.\n\n### 7. 🗣️ __Voice__\n\nHers.');
  });

  it('stop at the host’s tables when a report was cut short, and leave out any fenced line', () => {
    expect(scansionCommentary('### 1. Quick Diagnostic\n\nIt lands.\n\n```\nA rewritten line.\n```\n\n## Measured revisions\n\nRevision 1')).toBe('### 1. Quick Diagnostic\n\nIt lands.');
  });

  it('are nothing when it isn’t laid out as one, and stay within their bound', () => {
    expect(scansionCommentary('It lands. Try this instead.')).toBeUndefined();
    const long = scansionCommentary(`### 1. Quick Diagnostic\n\n${'It lands softly here.\n\n'.repeat(4000)}`)!;
    expect(long.length).toBeLessThanOrEqual(PROMPT_BUDGETS.readAloud.reportCharacters);
    expect(long.endsWith('here.')).toBe(true);
  });
});
