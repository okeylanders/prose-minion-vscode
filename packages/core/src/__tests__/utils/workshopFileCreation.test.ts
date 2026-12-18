import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { decodeWorkshopFileEdit } from '@/utils/workshopFileEditProtocol';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const raw = '---\r\nname: Alice\r\n---\r\n\r\n  Tea at six.\r\n';
const opening = '<prose-minion-file-edit>';
const closing = '</prose-minion-file-edit>';
const inner = (text: string, path = 'characters/Alice.md') =>
  '<group>characters</group><path>' + path + '</path><why>Alice came to tea.</why><create>' + text + '</create>';
const read = (frames: string[], open = true) => extractWorkshopReplyControls(frames.map(frame => opening + frame + closing).join('\n'),
  { memoryOpen: false, fileEditsOpen: open }).fileEdits;

describe('A new file in the file-edit trailer', () => {
  it('keeps front matter, line endings and outer whitespace exactly', () => {
    expect(decodeWorkshopFileEdit(inner(raw))).toMatchObject({ kind: 'edit', edit: { operations: [{ op: 'create', text: raw }] } });
    expect(read([inner(raw)], false)?.rejections).toEqual(['file-edits-off']);
  });
  it.each([inner('  '), inner(raw) + '<append>Hello</append>', inner(raw) + '<create>Again</create>',
  inner(raw) + '<rewrite>Again</rewrite>', inner(raw, ' characters/Alice.md'),
  inner(raw, 'characters/../Alice.md'), inner(raw, 'characters/~Alice.md'), inner(raw, 'characters/Alice\nTea.md'), '<excerpt/><why>Tea.</why><create>Tea.</create>'])('drops an invalid create %#', frame => {
    expect(decodeWorkshopFileEdit(frame).kind).toBe('rejected');
  });
  it('enforces a separate create bound, the whole-file frame bound and the same five-card cap', () => {
    const { createCharacters, frameCharacters, wholeFileFrameCharacters } = PROMPT_BUDGETS.workshopFileEdits;
    // A whole new file is longer than the ordinary frame: it gets the whole-file envelope.
    expect(createCharacters).toBeGreaterThan(frameCharacters);
    expect(read([inner('a'.repeat(createCharacters))])?.proposals).toHaveLength(1);
    expect(read([inner('a'.repeat(createCharacters + 1))])?.rejections).toEqual(['malformed:too-long']);
    // A create's own faults survive past the ordinary frame, so a retry fixes the right part.
    expect(read([inner('a'.repeat(frameCharacters), 'characters/../Alice.md')])?.rejections).toEqual(['malformed:unsafe-path']);
    expect(read([inner('a'.repeat(frameCharacters), 'characters/Alice.json')])?.rejections).toEqual(['malformed:wrong-type']);
    const long = 'a'.repeat(frameCharacters);
    expect(read([inner(long).replace('<group>characters</group>', '<group>charcters</group>')])?.rejections).toEqual(['malformed:unknown-group']);
    expect(read([inner(long).replace('<why>Alice came to tea.</why>', '')])?.rejections).toEqual(['malformed:missing-why']);
    expect(read([inner(long) + '<create>Again</create>'])?.rejections).toEqual(['malformed:repeated-element']);
    // A create beside another operation is no whole-file frame.
    expect(read([inner(raw) + '<append>Hello</append>' + ' '.repeat(frameCharacters)])?.rejections).toEqual(['oversized']);
    expect(read([inner(raw) + ' '.repeat(wholeFileFrameCharacters)])?.rejections).toEqual(['oversized']);
    expect(read([inner(raw), ...Array.from({ length: 5 }, (_, i) => inner('Tea.', 'characters/' + i + '.md'))])?.rejections).toEqual(['over-cap']);
  });
});
