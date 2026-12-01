import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { ProjectScope } from '@/application/services/projectScopes/ProjectScope';

const snapshot = { editor: undefined };
const twoSources: ProjectScope[] = [
  { kind: 'text', label: 'First', text: 'One.' },
  { kind: 'text', label: 'Second', text: 'Two.' }
];

function reader() {
  return new ProjectScopeFiles({
    limits: { scopes: 8, files: 2, fileBytes: 6 },
    editor: { currentSelection: () => undefined },
    fileSystem: { readFile: jest.fn(), stat: jest.fn() },
    workspace: { workspaceFolders: () => [] },
    listing: { listGroupFiles: jest.fn(), listPatternFiles: jest.fn(), matchPatterns: jest.fn() }
  });
}

describe('call-specific project scope read limits', () => {
  it('admits two independent callers concurrently with their own limits', async () => {
    const files = reader();
    const [restricted, ordinary] = await Promise.all([
      files.resolve(twoSources, snapshot, { files: 1, fileBytes: 6 }),
      files.resolve(twoSources, snapshot)
    ]);
    expect(restricted).toMatchObject({ kind: 'refused', refusal: { reason: 'too-many-files', count: 2 } });
    expect(ordinary).toMatchObject({ kind: 'files', files: [{ text: 'One.' }, { text: 'Two.' }] });
  });

  it('charges UTF-8 bytes against the lower of the two byte ceilings', async () => {
    const files = reader();
    const accented: ProjectScope[] = [{ kind: 'text', label: 'Line', text: 'été' }];
    expect(await files.resolve(accented, snapshot, { files: 1, fileBytes: 4 }))
      .toMatchObject({ kind: 'refused', refusal: { reason: 'file-too-large', count: 1 } });
    const tooLarge: ProjectScope[] = [{ kind: 'text', label: 'Line', text: 'été été' }];
    expect(await files.resolve(tooLarge, snapshot, { files: 8, fileBytes: 40 }))
      .toMatchObject({ kind: 'refused', refusal: { reason: 'file-too-large', count: 1 } });
    expect(await files.resolve(accented, snapshot)).toMatchObject({ kind: 'files', files: [{ text: 'été' }] });
  });
});
