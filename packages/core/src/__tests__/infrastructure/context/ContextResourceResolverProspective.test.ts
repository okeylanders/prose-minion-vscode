import { ContextResourceResolver } from '@/infrastructure/context/ContextResourceResolver';
import { CONTEXT_PATH_GROUPS } from '@shared/types/context';
import { aliceProject } from '../../application/services/contextPaths/aliceProject';

function projectFor(pattern: string, roots = { ['/alice']: [] as string[] } as Record<string, string[]>) {
  const settings = Object.fromEntries(CONTEXT_PATH_GROUPS.map(group => ['contextPaths.' + group, pattern]));
  const project = aliceProject({ roots, settings });
  return { ...project, resolver: new ContextResourceResolver(project.settings, project.fileSystem, project.workspace, project.log) };
}

describe('Prospective project membership (File Edits D15)', () => {
  it.each(CONTEXT_PATH_GROUPS)('agrees with listed resources without writing a probe for %s', async group => {
    const names = ['Cast/Alice.md', 'Cast/.Alice.md', 'Cast/nested/Alice.MD', 'Cast/nested/a.txt', 'Elsewhere/tea.txt',
      'story-bible.md', 'nested/story-bible.md', 'Cast/out/tea.txt', 'Cast/.git/secret.md', 'Cast/tea.png'];
    const { resolver, searches, lines } = projectFor(' ./Cast/**/* , workspace:story-bible.md ', { ['/alice']: names });
    const prospective = names.filter(path => resolver.prospective(group, path).kind === 'matched');
    expect(searches).toEqual([]);
    expect(lines).toEqual([]);
    const listed = await resolver.listGroupFiles([group]);
    expect(prospective.sort()).toEqual(listed.map(file => file.relativePath).sort());
  });

  it('checks the current group and roots, including roots without an existing folder', () => {
    const project = projectFor('Cast/*.md');
    const resolve = (path: string) => project.resolver.prospective('characters', path);
    expect(resolve('Cast/Alice.md')).toEqual({ kind: 'matched', root: '/alice' });
    expect(resolve('cast/Alice.md')).toEqual({ kind: 'unmatched' });
    expect(resolve('Cast/nested/tea.md')).toEqual({ kind: 'unmatched' });
    project.settings.values['contextPaths.characters'] = 'Cast/**/tea.md';
    expect(resolve('Cast/Alice.md').kind).toBe('unmatched');
    expect(resolve('Cast/nested/tea.md').kind).toBe('matched');
    expect(project.resolver.prospective('things', 'Cast/Alice.md').kind).toBe('matched');
    expect(projectFor('Cast/**/*', { ['/one']: [], ['/two']: [] }).resolver.prospective('things', 'Cast/Alice.md').kind).toBe('ambiguous');
    expect(projectFor('Cast/**/*', {}).resolver.prospective('things', 'Cast/Alice.md').kind).toBe('incomplete');
    project.workspace.workspaceFolders = () => [{ name: 'Alice', path: '/alice', nonLocal: true }];
    expect(resolve('Cast/tea.md').kind).toBe('incomplete');
  });

  it.each(['node_modules', '.git', '.svn', '.hg', 'dist', 'out'])('shares the catalog exclusion for %s', dir => {
    const { resolver } = projectFor('**/*');
    for (const path of [dir + '/Alice.md', 'Cast/' + dir + '/Alice.md']) {
      expect(resolver.prospective('characters', path).kind).toBe('unmatched');
    }
  });

  it.each([
    ['*.md', 'Cast/Alice.md', 'unmatched'], ['*.md', 'Alice.md', 'matched'],
    ['Cast/*/t??.txt', 'Cast/mad/tea.txt', 'matched'], ['Cast/*/t??.txt', 'Cast/tea.txt', 'unmatched'],
    ['Cast/?.md', 'Cast/é.md', 'incomplete'], ['Cast/*.md', 'Cast/é.md', 'matched'],
    ['Cast/**', 'Cast/tea.txt', 'matched'], ['Cast/tea.txt/**', 'Cast/tea.txt', 'unmatched'],
    ['Cast/**/*', 'Cast/.notes/tea.txt', 'matched'], ['Cast/*a*.md', 'Cast/Alice.md', 'unmatched'],
    ['[AB]*.md', 'Alice.md', 'incomplete'], ['[AB]*.md, **/*.md', 'Alice.md', 'matched'],
    ['**/story-bible.md', 'notes/story-bible.md', 'matched'], ['**/story-bible.md', 'story-bible.md', 'matched']
  ])('checks %s against %s', (pattern, path, status) => {
    expect(projectFor(pattern).resolver.prospective('characters', path).kind).toBe(status);
  });

  it('does not treat an unavailable setting or a malformed root as a miss', () => {
    const { resolver, settings, lines } = projectFor('**/*');
    settings.get = () => { throw Error('Alice'); };
    expect(resolver.prospective('locations', 'Tea.md').kind).toBe('incomplete');
    expect(lines).toEqual([]);
    expect(projectFor('**/*', { 'relative': [] }).resolver.prospective('general', 'Tea.md').kind).toBe('incomplete');
  });
});
