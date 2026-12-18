import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { ProjectFilePath } from '@app/platform/vscode/fileCreation/ProjectFilePath';

const supported = process.platform === 'darwin' || process.platform === 'linux' ? describe : describe.skip;
supported('Canonical directory identity checks', () => {
  let root: string;
  let chain: ProjectFilePath;
  beforeEach(() => {
    root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'alice-dir-')));
    chain = new ProjectFilePath('canonical');
  });
  afterEach(() => {
    chain.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('holds the actual directory identity and rejects a real directory exchange', () => {
    const cast = path.join(root, 'Cast');
    fs.mkdirSync(cast);
    chain.root(root, 'Cast/Alice.md');
    chain.walk('Cast/Alice.md');
    expect(chain.target).toBe(path.join(cast, 'Alice.md'));
    chain.check(() => true);
    fs.renameSync(cast, path.join(root, 'first'));
    fs.mkdirSync(cast);
    expect(() => chain.check(() => true)).toThrow('changed');
  });

  it('refuses a redirect even if it leads to the original directory', () => {
    const cast = path.join(root, 'Cast');
    fs.mkdirSync(cast);
    chain.root(root, 'Cast/Alice.md');
    chain.walk('Cast/Alice.md');
    fs.renameSync(cast, path.join(root, 'first'));
    fs.symlinkSync(path.join(root, 'first'), cast, 'junction');
    expect(() => chain.check(() => true)).toThrow('link');
  });
});
