import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { decodeWorkshopFileEdit } from '@/utils/workshopFileEditProtocol';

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
  it('enforces a separate create bound, ordinary frame bound and the same five-card cap', () => {
    expect(read([inner('a'.repeat(16000))])?.proposals).toHaveLength(1);
    expect(read([inner('a'.repeat(16001))])?.rejections).toEqual(['malformed:too-long']);
    expect(read([inner(raw) + ' '.repeat(24000)])?.rejections).toEqual(['oversized']);
    expect(read([inner(raw), ...Array.from({ length: 5 }, (_, i) => inner('Tea.', 'characters/' + i + '.md'))])?.rejections).toEqual(['over-cap']);
  });
});
