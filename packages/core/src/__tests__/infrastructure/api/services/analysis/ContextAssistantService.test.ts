import * as path from 'path';
import { pathToFileURL } from 'url';
import { FileType } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { ContextAssistantService } from '@services/analysis/ContextAssistantService';

jest.mock('@/infrastructure/context/ContextResourceResolver', () => ({
  ContextResourceResolver: jest.fn().mockImplementation(() => ({
    createProvider: jest.fn().mockResolvedValue({
      listResources: jest.fn().mockReturnValue([]),
      loadResources: jest.fn().mockResolvedValue([])
    })
  }))
}));

describe('ContextAssistantService', () => {
  const engine = {
    runInitial: jest.fn().mockResolvedValue({
      content: 'brief', usedGuides: [], requestedResources: [], artifacts: [], usage: undefined
    })
  };
  const aiResourceManager = {
    ensureInitialized: jest.fn().mockResolvedValue(undefined),
    getEngine: jest.fn().mockReturnValue(engine),
    createContextFileCapability: jest.fn().mockReturnValue({ catalog: 'projectContext' })
  };
  const resourceLoader = {
    getPromptLoader: jest.fn().mockReturnValue({
      loadSharedPrompts: jest.fn().mockResolvedValue('shared'),
      loadPrompts: jest.fn().mockResolvedValue('context prompt')
    })
  };
  const toolOptions = { getOptions: jest.fn().mockReturnValue({ temperature: 0.7, maxTokens: 1000 }) };
  const settings = { get: jest.fn((_section: string, _key: string, fallback: unknown) => fallback) };
  const root = path.resolve('fictional-writer-workspace');
  const chapter = path.join(root, 'chapters', 'Alice and the rabbit.md');
  const source = { uri: pathToFileURL(chapter).href, displayPath: 'chapters/Alice and the rabbit.md', startLine: 3, endLine: 5 };
  const workspace = { workspaceFolders: jest.fn(() => [{ path: root, name: 'Story' }]) };
  const makeFiles = (content = 'Alice folded the map and followed the white rabbit.') => ({
    readFile: jest.fn(async (_path: string) => Buffer.from(content, 'utf8')),
    stat: jest.fn(async (target: string) => ({
      type: target === chapter ? FileType.File : FileType.Directory,
      size: content.length, mtime: 1, ctime: 1
    }))
  });

  const makeService = (fileSystem: ReturnType<typeof makeFiles>) => new ContextAssistantService(
    aiResourceManager as never,
    resourceLoader as never,
    toolOptions as never,
    settings as never,
    fileSystem as never,
    workspace as never
  );

  beforeEach(() => {
    engine.runInitial.mockClear();
    settings.get.mockImplementation((_section, _key, fallback) => fallback);
    workspace.workspaceFolders.mockReset().mockReturnValue([{ path: root, name: 'Story' }]);
  });

  it('includes the complete admitted Alice file and its workspace-relative path; the wire label cannot select or rename it', async () => {
    const fs = makeFiles();
    await makeService(fs).generateContext({
      excerpt: 'the white rabbit', excerptSource: { ...source, displayPath: 'file:///private/spoof.md' }
    });
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(fs.readFile.mock.calls).toEqual([[chapter]]);
    expect(prompt).toContain('The excerpt comes from: chapters/Alice and the rabbit.md');
    expect(prompt).toContain('Alice folded the map and followed the white rabbit.');
    expect(prompt).not.toContain('file:');
    expect(prompt).not.toContain(root);
    expect(prompt).not.toContain('spoof');
  });

  it('bounds an oversized source document to the existing 50k-word trimming setting', async () => {
    const fs = makeFiles('word '.repeat(50_500));
    const result = await makeService(fs).generateContext({ excerpt: 'The excerpt.', excerptSource: source });
    expect(result.content).toBe('brief');
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('source document trimmed to 50000 words');
    expect((prompt.match(/\bword\b/g) ?? []).length).toBeLessThanOrEqual(50_000);
  });

  it.each([true, false])('refuses a known oversized single word without reading it, with trimming set to %s', async trim => {
    settings.get.mockImplementation((_section, key, fallback) => key === 'applyContextWindowTrimming' ? trim : fallback);
    const over = 'x'.repeat(PROMPT_BUDGETS.sourceDocument.bytes + 1);
    const fs = { ...makeFiles(over), readFileBounded: jest.fn() };
    await makeService(fs).generateContext({ excerpt: 'Selected excerpt.', excerptSource: source });
    expect(fs.readFileBounded).not.toHaveBeenCalled();
    expect(fs.readFile).not.toHaveBeenCalled();
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('Selected excerpt.');
    expect(prompt).toContain('exceeds the source-document byte limit');
    expect(prompt).not.toContain('x'.repeat(80));
  });

  it('checks actual bytes when a whole-read provider returns more than the admitted metadata', async () => {
    const fs = makeFiles();
    fs.readFile.mockResolvedValue(Buffer.alloc(PROMPT_BUDGETS.sourceDocument.bytes + 1, 0x61));
    await makeService(fs).generateContext({ excerpt: 'Selected excerpt.', excerptSource: source });
    expect(fs.readFile).toHaveBeenCalledTimes(1);
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('exceeds the source-document byte limit');
    expect(prompt).not.toContain('a'.repeat(80));
  });

  it('uses the bounded port when supported and never retries a too-large source with a whole-file read', async () => {
    const fs = { ...makeFiles(), readFileBounded: jest.fn().mockResolvedValue('too-large') };
    await makeService(fs).generateContext({ excerpt: 'Selected excerpt.', excerptSource: source });
    expect(fs.readFileBounded).toHaveBeenCalledWith(chapter, PROMPT_BUDGETS.sourceDocument.bytes);
    expect(fs.readFile).not.toHaveBeenCalled();
    expect(engine.runInitial.mock.calls[0][0].userMessage).toContain('exceeds the source-document byte limit');
  });

  it.each([
    ['relative path', 'chapters/Alice.md'], ['relative file reference', 'file:chapter.md'],
    ['non-file source', 'https://private.invalid/forged'], ['untitled editor', 'untitled:draft'],
    ['outside folder', pathToFileURL(path.join(root + '-other', 'forged.md')).href],
    ['malformed escape', pathToFileURL(root).href + '/%2Fbroken'], ['query', source.uri + '?private'],
    ['workspace directory', pathToFileURL(root).href]
  ])('refuses a %s without touching the filesystem', async (_label, uri) => {
    const fs = makeFiles();
    await makeService(fs).generateContext({ excerpt: 'Keep this excerpt.', excerptSource: { uri, displayPath: 'forged' } });
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('Keep this excerpt.');
    expect(prompt).toContain('could not be read');
    expect(prompt).not.toMatch(/forged|private|file:\/|https:|untitled:|Invalid URL/);
    expect(fs.stat).not.toHaveBeenCalled();
    expect(fs.readFile).not.toHaveBeenCalled();
  });

  it.each(['link in parent', 'link at file', 'directory at file', 'missing metadata'] as const)(
    'refuses a %s without a content read or a provider diagnostic in the prompt', async problem => {
      const fs = makeFiles();
      fs.stat.mockImplementation(async target => {
        if (problem === 'missing metadata') { throw new Error('private stat error'); }
        const type = target === chapter
          ? problem === 'directory at file' ? FileType.Directory : problem === 'link at file' ? FileType.File | FileType.SymbolicLink : FileType.File
          : problem === 'link in parent' ? FileType.Directory | FileType.SymbolicLink : FileType.Directory;
        return { type, size: 12, ctime: 1, mtime: 1 };
      });
      await makeService(fs).generateContext({ excerpt: 'Still here.', excerptSource: source });
      expect(fs.readFile).not.toHaveBeenCalled();
      const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
      expect(prompt).toContain('could not be verified as a regular workspace file');
      expect(prompt).not.toContain('private stat error');
    });

  it('shows a fixed read explanation and a verified label when filesystem access fails', async () => {
    const fs = makeFiles();
    fs.readFile.mockRejectedValue(new Error('EACCES with PRIVATE-PATH and private URI'));
    await makeService(fs).generateContext({ excerpt: 'Keep this.', excerptSource: source });
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('the workspace file could not be opened');
    expect(prompt).toContain('chapters/Alice and the rabbit.md');
    expect(prompt).not.toMatch(/EACCES|PRIVATE-PATH|private URI|file:\/\//);
  });

  it('discards a file if its workspace is closed during the read', async () => {
    const fs = makeFiles();
    fs.readFile.mockImplementation(async () => {
      workspace.workspaceFolders.mockReturnValue([]);
      return Buffer.from('stale body');
    });
    await makeService(fs).generateContext({ excerpt: 'Keep this.', excerptSource: source });
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('outside the open workspace folders');
    expect(prompt).not.toContain('stale body');
  });

  it('leaves the excerpt usable without a source, reads nothing, and does not claim a missing file', async () => {
    const fs = makeFiles();
    await makeService(fs).generateContext({ excerpt: 'An unsourced excerpt.' });
    const prompt: string = engine.runInitial.mock.calls[0][0].userMessage;
    expect(prompt).toContain('An unsourced excerpt.');
    expect(prompt).not.toMatch(/## Source Document|## Excerpt Source|could not be read/);
    expect(fs.stat).not.toHaveBeenCalled();
    expect(fs.readFile).not.toHaveBeenCalled();
  });
});
