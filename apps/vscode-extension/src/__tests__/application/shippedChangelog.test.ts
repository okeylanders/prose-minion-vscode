import * as path from 'node:path';
import { shippedChangelogPath } from '@app/application/shippedChangelog';

describe('shippedChangelogPath', () => {
  const root = path.join('/', 'ext');
  const only = (...names: string[]) => (candidate: string) =>
    names.some((name) => candidate === path.join(root, name));

  it('reads the packaged changelog, which vsce writes in lower case', () => {
    expect(shippedChangelogPath(root, only('changelog.md'))).toBe(path.join(root, 'changelog.md'));
  });

  it('reads the repository changelog when the Extension Development Host runs from source', () => {
    expect(shippedChangelogPath(root, only('CHANGELOG.md'))).toBe(path.join(root, 'CHANGELOG.md'));
  });

  it('names the packaged changelog when neither exists, so the reader reports it unavailable', () => {
    expect(shippedChangelogPath(root, only())).toBe(path.join(root, 'changelog.md'));
  });

  it('finds the real repository changelog from the extension folder', () => {
    const extensionPath = path.resolve(__dirname, '../../..');
    expect(path.basename(shippedChangelogPath(extensionPath)).toLowerCase()).toBe('changelog.md');
  });
});
