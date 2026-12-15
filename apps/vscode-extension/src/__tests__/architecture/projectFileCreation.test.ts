import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Project file creation composition (File Edits D15)', () => {
  it('constructs the service and the local adapter once, then passes only the service to the room', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '../../extension.ts'), 'utf8');
    const makeRoom = source.indexOf('const createRoomServices =');
    for (const name of ['ProjectFileCreateService', 'VsCodeProjectFileHost']) {
      const constructor = 'new ' + name + '(';
      expect(source.split(constructor)).toHaveLength(2);
      expect(source.indexOf(constructor)).toBeLessThan(makeRoom);
    }
    expect(source.slice(0, makeRoom)).toMatch(/new ProjectFileCreateService\(\{\s*resolver: contextResourceResolver,[\s\S]*?host: new VsCodeProjectFileHost\(platform\.fileSystem\),\s*memory: context.workspaceState/);
    expect(source.slice(makeRoom)).toContain('projectFileCreateService,');
  });
});
