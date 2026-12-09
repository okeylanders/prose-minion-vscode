import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildCadenceTestAsset } from '@/__tests__/tools/measure/cadence/cadenceTestAsset';
import { CadenceService } from '@services/measurement/CadenceService';
import { ScansionReports, SCANSION_REFUSALS, SCANSION_REVISIONS_HEADING } from '@services/analysis/scansion/ScansionReports';
import { SCANSION_MEASURED_HEADING, scansionRows } from '@services/analysis/scansion/scansionRows';
import {
  scansionFencedBlocks, scansionStatedMeasureLines, scansionStatedMeasureNote
} from '@services/analysis/scansion/scansionReportCheck';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { Marked } from 'marked';

// The feature note's own exchange, with its made-up names.
const passage = 'The Hare didn\'t answer. His eyes went to Alice. A nod.';

const original = '## 📏 Measured\n\nOriginal figures.';
let cadence: CadenceService;
beforeAll(async () => {
  const asset = await buildCadenceTestAsset();
  cadence = new CadenceService(async () => asset, () => ({}));
});

const measuredRows = async (text: string) => scansionRows(text, (await cadence.scan([{ text }]))[0]);

describe('the Scansion report\'s host side', () => {
  it('measures first: short ids and a table of host figures only', async () => {
    const log = { appendLine: jest.fn() };
    const prepared = await new ScansionReports(cadence, log).prepare(passage);
    if (prepared.status !== 'measured') { throw new Error('expected a measurement'); }

    const rows = await measuredRows(passage);
    expect(rows.map(row => row.id)).toEqual(['S1', 'S2', 'S3']);
    expect(rows[0].syllables).toBe(6);
    expect(rows[1].syllables).toBe(6);

    expect(prepared.section.startsWith(SCANSION_MEASURED_HEADING)).toBe(true);
    expect(prepared.section).toContain('3 sentences, 11 words, 14 syllables');
    expect(prepared.section).toContain('| S2 | His eyes went to Alice. | 6 |');
    expect(prepared.section).toContain('went/to (3)');
    // The request carries exactly the rows the table was drawn from, one per line.
    const sent = prepared.supplement.split('\n').filter(line => line.startsWith('{')).map(line => JSON.parse(line));
    expect(sent).toEqual(JSON.parse(JSON.stringify(rows)));
    // Logs carry counts, never the passage.
    const logged = log.appendLine.mock.calls.flat().join('\n');
    expect(logged).toContain('sentences=3 words=11 syllables=14');
    expect(logged).not.toMatch(/Hare|Alice|nod/i);
  });

  it('derives source lines from sentence start offsets across CRLF, LF, bare CR, leading blanks and same-line sentences', async () => {
    const text = '\r\nThe Hare nodded. Alice sat.\r\n\nA nod.\rThe tea cooled.';
    const reports = new ScansionReports(cadence);
    const located = await reports.prepare(text, undefined, 40);
    if (located.status !== 'measured') { throw new Error('expected a measurement'); }
    const rows = located.supplement.split('\n').filter(line => line.startsWith('{')).map(line => JSON.parse(line));
    expect(rows.map(row => [row.id, row.line])).toEqual([['S1', 41], ['S2', 41], ['S3', 43], ['S4', 44]]);
    expect(located.section).toContain('| # | Line | Opens |');
    expect(located.section).toContain('| S3 | 43 | A nod. |');
    for (const start of [undefined, 0, -1, 1.5, Infinity]) {
      const plain = await reports.prepare(text, undefined, start);
      if (plain.status !== 'measured') { throw new Error('expected a measurement'); }
      expect(plain.section).not.toContain('| Line |');
      expect(plain.supplement).not.toContain('"line":');
    }
  });

  it('puts provenance, light-check note and file-free revisions before the original located table', async () => {
    const reports = new ScansionReports(cadence);
    const measured = await reports.prepare('A nod.', undefined, 17);
    if (measured.status !== 'measured') { throw new Error('expected a measurement'); }
    const reply = 'S1 has two beats.\n\n~~~markdown\nA nod.\n~~~\n\n~~~markdown\nUnfinished';
    const provenance = '### Context delivered to this run\n- Craft guides: speech.md';
    const tail = await reports.finish(reply, measured.section, undefined, provenance);
    expect(tail).toMatch(/^~~~\n\n### Context delivered to this run/);
    expect(tail.indexOf(provenance)).toBeLessThan(tail.indexOf('A note from Prose Minion'));
    expect(tail.indexOf('A note from Prose Minion')).toBeLessThan(tail.indexOf(SCANSION_REVISIONS_HEADING));
    expect(tail.slice(tail.indexOf(SCANSION_REVISIONS_HEADING), -measured.section.length)).not.toContain('| Line |');
    expect(tail.endsWith(measured.section)).toBe(true);
  });

  it('names a twin by the short id of the sentence before', async () => {
    const prepared = await new ScansionReports(cadence).prepare('The Hatter poured the tea. The Hatter held the cup.');
    if (prepared.status !== 'measured') { throw new Error('expected a measurement'); }
    expect(prepared.section).toMatch(/\| S2 \| The Hatter held the cup\. \| 6 \| `0 10 1 0 1` \| 6 \| stressed \| S1 \|/);
    expect(prepared.supplement).toContain('"id":"S2"');
    expect(prepared.supplement).toContain('"twin":"S1"');
    expect(prepared.supplement).not.toContain('F1:');
  });

  it('says how many words have no known stress, and where to fix it', async () => {
    const prepared = await new ScansionReports(cadence).prepare('Quillaby poured the tea.');
    if (prepared.status !== 'measured') { throw new Error('expected a measurement'); }
    expect(prepared.section).toContain('1 word has no known stress and shows as `?`');
    expect(prepared.section).toContain('pronunciation list in the Cadence tab');
  });

  it('refuses before measuring when the passage is over the bound, and names both numbers', async () => {
    const scan = jest.fn();
    const words = PROMPT_BUDGETS.cadence.scansion.passageWords + 1;
    const prepared = await new ScansionReports({ scan }).prepare(Array(words).fill('tea').join(' '));
    expect(prepared).toEqual({ status: 'refused', reason: 'tooLong', message: SCANSION_REFUSALS.tooLong(words) });
    expect(prepared.status === 'refused' && prepared.message).toContain('2,001 words');
    expect(prepared.status === 'refused' && prepared.message).toContain('up to 2,000');
    expect(scan).not.toHaveBeenCalled();
  });

  it('refuses when nothing can be measured, and never falls back to an unmeasured report', async () => {
    const reports = new ScansionReports(cadence);
    expect(await reports.prepare('…')).toMatchObject({ status: 'refused', reason: 'noSentences' });
    const broken = new ScansionReports({ scan: jest.fn().mockRejectedValue(new Error('Cadence measurements are unavailable.')) });
    expect(await broken.prepare(passage)).toEqual({ status: 'refused', reason: 'unavailable', message: SCANSION_REFUSALS.unavailable });
  });

  it('measures each fenced revision in order and appends the host\'s figures', async () => {
    const log = { appendLine: jest.fn() };
    const reply = [
      '### 9. Sample Revisions', '', '```markdown', 'His eyes went straight to Alice.', '```', '',
      'It plants a beat mid-line.', '', '```markdown', 'A nod, and nothing else.', '```'
    ].join('\n');
    const after = await new ScansionReports(cadence, log).finish(reply, original);
    expect(after.startsWith(SCANSION_REVISIONS_HEADING)).toBe(true);
    expect(after).toContain('**Revision 1**');
    expect(after).toContain('| S1 | His eyes went straight to Alice. | 7 |');
    expect(after).toContain('**Revision 2**');
    expect(after.indexOf('Revision 1')).toBeLessThan(after.indexOf('Revision 2'));
    expect(after).not.toContain('A note from Prose Minion');
    expect(log.appendLine.mock.calls.flat().join('\n')).toContain('fencedBlocks=2 revisionsMeasured=2 revisionsSkipped=0 endedInFence=false statedMeasureLines=0');
  });

  it('keeps each revision\'s place in the report when one is skipped, and says why', async () => {
    const { revisionWords } = PROMPT_BUDGETS.cadence.scansion;
    const block = (text: string) => ['```markdown', text, '```'].join('\n');
    const reply = [block(Array(revisionWords + 1).fill('tea').join(' ')), block('A nod, and nothing else.'), block('…')].join('\n\n');
    const log = { appendLine: jest.fn() };
    const after = await new ScansionReports(cadence, log).finish(reply, original);
    // The bounded second revision is never labelled as the first.
    expect(after).toContain(`**Revision 1**\n\n*Not measured: it is over ${revisionWords} words.*`);
    expect(after).toMatch(/\*\*Revision 2\*\*\n\n\| # \|[^]*\| S1 \| A nod, and nothing else\. \|/);
    expect(after).toContain('**Revision 3**\n\n*Not measured: no sentences were found in it.*');
    expect(after.match(/\*\*Revision \d+\*\*/g)).toEqual(['**Revision 1**', '**Revision 2**', '**Revision 3**']);
    expect(log.appendLine.mock.calls.flat().join('\n')).toContain('fencedBlocks=3 revisionsMeasured=1 revisionsSkipped=2');
  });

  it('bounds how many revisions it measures and names the ones past the bound', async () => {
    const { revisions } = PROMPT_BUDGETS.cadence.scansion;
    const block = (text: string) => ['```markdown', text, '```'].join('\n');
    const after = await new ScansionReports(cadence).finish(Array(revisions + 3).fill(block('A nod.')).join('\n\n'), original);
    expect(after.match(/\*\*Revision \d+\*\*/g)).toHaveLength(revisions);
    expect(after).toContain(`*Revisions ${revisions + 1}–${revisions + 3} were not measured: Prose Minion measures up to ${revisions} revisions in a report.*`);
  });

  describe('a report that ends inside a fence (PR #360 F-05)', () => {
    const cut = ['Intro.', '', '```markdown', 'His eyes went straight to Alice.', '```', '', 'Then:', '', '```markdown', 'A nod, and noth'].join('\n');
    const stored = (reply: string, after: string) => [reply, after].filter(Boolean).join('\n\n');

    it('closes the fence first, so the host\'s heading and tables are drawn as a heading and tables', async () => {
      const after = await new ScansionReports(cadence).finish(cut, original);
      expect(after.startsWith('```\n\n' + SCANSION_REVISIONS_HEADING)).toBe(true);
      const tokens = new Marked({ gfm: true }).lexer(stored(cut, after)).filter(token => token.type !== 'space');
      const heading = tokens.find(token => token.type === 'heading');
      expect(heading?.raw).toContain('Measured revisions');
      expect(tokens.filter(token => token.type === 'table')).toHaveLength(1);
      // Nothing the host wrote sits inside a code block.
      for (const code of tokens.filter(token => token.type === 'code')) { expect(code.raw).not.toContain('Measured revisions'); }
    });

    it('keeps the cut revision\'s number and says it was cut, never measuring the fragment as whole', async () => {
      const log = { appendLine: jest.fn() };
      const after = await new ScansionReports(cadence, log).finish(cut, original);
      expect(after).toMatch(/\*\*Revision 1\*\*\n\n\| # \|/);
      expect(after).toContain('**Revision 2**\n\n*Not measured: the report ended inside it.*');
      expect(after).not.toContain('A nod, and noth');
      expect(log.appendLine.mock.calls.flat().join('\n')).toContain('revisionsMeasured=1 revisionsSkipped=1 endedInFence=true');
    });

    it('closes a longer or tilde fence with its own delimiter, and still closes when it has nothing else to add', async () => {
      expect(await new ScansionReports(cadence).finish(['Intro.', '', '~~~~markdown', 'A nod, and noth'].join('\n'), original)).toBe('~~~~\n\n' + original);
      const withNote = await new ScansionReports(cadence).finish(['S1 has six syllables.', '', '````markdown', 'A nod'].join('\n'), original);
      expect(withNote.startsWith('````\n\n> **A note from Prose Minion:**')).toBe(true);
    });
  });

  it('reads fences by the Markdown rule: a tilde line inside a backtick fence is its text, and an empty fence keeps its number', async () => {
    expect(scansionFencedBlocks(['```markdown', 'One.', '~~~', 'Two.', '```'].join('\n'))).toEqual({ prose: '', blocks: ['One.\n~~~\nTwo.'], unclosed: false });
    const after = await new ScansionReports(cadence).finish(['```markdown', '', '```', '', '```markdown', 'A nod, and nothing else.', '```'].join('\n'), original);
    expect(after).toContain('**Revision 1**\n\n*Not measured: it is empty.*');
    expect(after).toMatch(/\*\*Revision 2\*\*\n\n\| # \|/);
  });

  it('ends with only the original figures when no revision could be measured', async () => {
    expect(await new ScansionReports(cadence).finish(['```markdown', '…', '```'].join('\n'), original)).toBe(original);
  });

  it('ends a reply with no revisions or stated measures with the original figures', async () => {
    expect(await new ScansionReports(cadence).finish('S2 is the twin of S1, and the echo flattens the glance.', original)).toBe(original);
  });
});

describe('the light check (SR7)', () => {
  it('counts lines of prose that appear to state a measure, in digits, words or a stress map', () => {
    const report = [
      'S1 has six syllables and so does S2.',
      'The line carries 3 strong stresses.',
      'Its pattern is 0 1 0 1 0.',
      'S2 is the twin of S1; the sag in S4 softens the throw.',
      'Two guests arrive, and the second sentence ends weak.'
    ].join('\n');
    expect(scansionStatedMeasureLines(report)).toBe(3);
  });

  it('reads a stress map as marks set apart by space, never a year or a distance (PR #360 F-04)', () => {
    expect(scansionStatedMeasureLines('He was born in 2001 and left.')).toBe(0);
    expect(scansionStatedMeasureLines('It is 100 yards, or 1200 by the road, in 2002.')).toBe(0);
    expect(scansionStatedMeasureLines('S1 runs 0 1 00 10 and lands.')).toBe(1);
    expect(scansionStatedMeasureLines('The line goes 1 0 ? 1.')).toBe(1);
  });

  it('ignores the number after line, while checking actual measures elsewhere on that same line', () => {
    expect(scansionStatedMeasureLines('At line 42 breath falls at the pause. S3 (line 42) eases.')).toBe(0);
    expect(scansionStatedMeasureLines('S3 (line 42) ends with two strong stresses.')).toBe(1);
  });

  it('leaves fenced revisions alone: a number there belongs to the story', () => {
    const report = ['Before.', '```markdown', 'She took three breaths and counted two beats.', '```', 'After.'].join('\n');
    expect(scansionFencedBlocks(report)).toMatchObject({ blocks: ['She took three breaths and counted two beats.'], unclosed: false });
    expect(scansionStatedMeasureLines(report)).toBe(0);
  });

  it('words the note by how many lines it found, and says nothing for none', () => {
    expect(scansionStatedMeasureNote(0)).toBe('');
    expect(scansionStatedMeasureNote(1)).toContain('1 line of this report appears');
    expect(scansionStatedMeasureNote(4)).toContain('4 lines of this report appear');
  });
});

describe('the shipped prompt', () => {
  const core = resolve(__dirname, '../../../../../../..');
  const prompt = readFileSync(join(core, 'resources/system-prompts/writing-tools-assistant/focus/scansion.md'), 'utf8');

  const help = readFileSync(join(core, 'resources/help/sidebar-tools.md'), 'utf8').split('## Scansion')[1].split('\n## ')[0];

  it('teaches exactly the required and optional fields of measured rows', async () => {
    const sentences = (await cadence.scan([{ text: passage }]))[0];
    const [located] = scansionRows(passage, sentences, 40);
    const [unlocated] = scansionRows(passage, sentences);
    const taught = Array.from(prompt.split('Each row has these fields:')[1].split('The stress marks:')[0].matchAll(/^- `(\w+)`/gm), m => m[1]);
    expect(taught).toEqual(Object.keys(located));
    expect(taught.filter(field => field !== 'line')).toEqual(Object.keys(unlocated));
    for (const terminal of ['stressed', 'weak', 'unknown', 'none']) { expect(prompt).toContain('`' + terminal + '`'); }
    expect(prompt).toContain('__Host Measurements__');
  });

  it('demonstrates both citations with the measured Hare passage', async () => {
    const text = passage.replace(/\. /g, '.\n');
    const reports = new ScansionReports(cadence);
    const located = await reports.prepare(text, undefined, 40);
    const unlocated = await reports.prepare(text);
    if (located.status !== 'measured' || unlocated.status !== 'measured') { throw new Error('expected measured passages'); }
    const example = prompt.split('### Worked citation')[1].split('\n---')[0];
    const [locatedRow] = located.supplement.split('\n').filter(line => line.startsWith('{"id":"S3"')).map(line => JSON.parse(line));
    expect(locatedRow).toMatchObject({ id: 'S3', line: 42, text: 'A nod.' });
    expect(example).toContain(`"id":"${locatedRow.id}","line":${locatedRow.line}`);
    expect(example).toContain(`in ${locatedRow.id} (line ${locatedRow.line}) lets the Hare`);
    expect(help).toContain(`**${locatedRow.id} (line ${locatedRow.line})**`);
    expect(located.section).toContain('| S3 | 42 | A nod. |');
    expect(unlocated.section).toContain('| S3 | A nod. |');
    expect(example).toContain('in S3 lets the Hare');
    expect(help).toContain('the citation is simply **S3**');
    expect(scansionStatedMeasureLines(example)).toBe(0);
  });

  it('describes a diagnostic-first report with the original measurements last', () => {
    expect(prompt).toMatch(/Open the report with section 1, __Quick Diagnostic__\. The host appends any note .*?then __Measured revisions__, then __Measured__/);
    expect(help).toMatch(/report opens with \*\*Quick Diagnostic\*\*[\s\S]*?adds a note[\s\S]*?\*\*Measured revisions\*\*[\s\S]*?\*\*Measured\*\* comes last, even if you stop/);
    expect(prompt).not.toMatch(/Measured__ table at the top|Measured table above your reply/);
    expect(help).toContain('Revisions have no file lines.');
  });

  it('names no bound', () => {
    expect(prompt).not.toMatch(/\{\{/);
    expect(prompt).not.toContain(String(PROMPT_BUDGETS.cadence.scansion.passageWords));
  });

  it('keeps the persona grammar\'s and the help reference\'s stated bound on the budget', () => {
    const words = PROMPT_BUDGETS.cadence.scansion.passageWords.toLocaleString('en-US');
    const grammar = readFileSync(join(core, 'resources/system-prompts/workshop-personas/analysis-capability.md'), 'utf8');
    expect(grammar).toContain(`the report reads up to ${words} words`);
    expect(help).toContain(`A Scansion report reads up to ${words} words.`);
  });
});
