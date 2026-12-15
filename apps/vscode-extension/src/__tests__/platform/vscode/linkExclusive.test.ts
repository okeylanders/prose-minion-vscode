import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { linkExclusive } from '../../../platform/vscode/linkExclusive';

describe('exclusive publication of a staged file', () => {
  let root: string;
  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-exclusive-')); });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('publishes complete bytes and leaves the caller in charge of staging cleanup', () => {
    const staged = path.join(root, 'private', 'one');
    const target = path.join(root, 'chapter.md');
    fs.mkdirSync(path.dirname(staged), { mode: 0o700 });
    fs.writeFileSync(staged, 'Alice waited.');
    linkExclusive(staged, target);
    expect(fs.statSync(staged).ino).toBe(fs.statSync(target).ino);
    fs.unlinkSync(staged);
    expect(fs.readFileSync(target, 'utf8')).toBe('Alice waited.');
  });

  it('preserves a competing file and the native collision code', () => {
    const staged = path.join(root, '.stage');
    const target = path.join(root, 'chapter.md');
    fs.writeFileSync(staged, 'Alice waited.');
    fs.writeFileSync(target, 'Alice won the race.');
    expect(() => linkExclusive(staged, target)).toThrow(expect.objectContaining({ code: 'EEXIST' }));
    expect(fs.readFileSync(target, 'utf8')).toBe('Alice won the race.');
    expect(fs.readFileSync(staged, 'utf8')).toBe('Alice waited.');
  });
});
