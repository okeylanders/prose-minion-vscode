/**
 * Passage Search engine (ADR 2026-11-20 D1): the directories that hold
 * it name no caller. Neither imports or names the Workshop, the Lightbox, a
 * handler, `presentation/`, a persona or the sidebar's messages; each may
 * import only what D1 lists; their module lists are closed; every module
 * stays under 500 lines; and the composition root alone builds the engine,
 * on the manager's own `passageSearch` scope.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC_ROOT = path.resolve(__dirname, '../..');
const SERVICE_DIR = path.join(SRC_ROOT, 'infrastructure', 'api', 'services', 'search', 'passage');
const ENGINE_DIR = path.join(SRC_ROOT, 'application', 'services', 'passageSearch');
const PROJECT_SCOPES_DIR = path.join(SRC_ROOT, 'application', 'services', 'projectScopes');
const EXTENSION = path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src/extension.ts');

/** Closed: a new module joins its list on purpose. */
const PASSAGE_SEARCH_MODULES = {
  service: [
    'PassageSearchCallFailures.ts',
    'PassageSearchContracts.ts',
    'PassageSearchInstances.ts',
    'PassageSearchMessages.ts',
    'PassageSearchModelOrganizer.ts',
    'PassageSearchOrganizeChecks.ts',
    'PassageSearchOrganizeReplyCodec.ts',
    'PassageSearchOrganizeRequest.ts',
    'PassageSearchOrganizer.ts',
    'PassageSearchPassUsage.ts',
    'PassageSearchPlanning.ts',
    'PassageSearchPrices.ts',
    'PassageSearchReadRun.ts',
    'PassageSearchRecovery.ts',
    'PassageSearchRefusals.ts',
    'PassageSearchReplyCodec.ts',
    'PassageSearchService.ts',
    'passageChunks.ts'
  ],
  engine: [
    'PassageSearchEngine.ts',
    'PassageSearchRequest.ts'
  ],
  scopes: ['ProjectScope.ts', 'ProjectScopeFiles.ts']
} as const;

/** What the model work may import: its own modules, the shared chunk, anchor and sentence rules, the parser, the run engine, prompts, ports and shared types. */
const SERVICE_ALLOWED_IMPORTS = [
  '@services/search/passage/',
  '@/utils/draftEdit/chunkParagraphs',
  '@/utils/draftEdit/anchorEdits',
  '@/tools/measure/passageProseStats',
  '@/utils/textUtils',
  '@/utils/tokenUsage',
  '@parsers/',
  '@orchestration/',
  '@providers/OpenRouterModels',
  '@providers/ModelRunCapabilities',
  '@providers/OpenRouterChatContracts',
  '@/tools/shared/prompts',
  '@/platform',
  '@messages',
  '@shared/',
  'p-limit',
  'crypto'
];

/** The engine owns paid planning and delegates all scope reads to the neutral reader. */
const ENGINE_ALLOWED_IMPORTS = [
  '@services/search/passage/',
  '@/application/services/passageSearch/',
  '@/application/services/projectScopes/',
  '@/platform',
  '@shared/'
];

/** The common reader owns file identity, validation and ordering. Its callers supply policy and wording. */
const PROJECT_SCOPE_IMPORTS = [
  '@/application/services/projectScopes/ProjectScope',
  '@/application/services/contextPaths/ContextPathPatternSafety',
  '@/application/services/ContextGroupNarrowing',
  '@/domain/models/ContextGeneration',
  '@/infrastructure/context/ContextGroupFiles',
  '@/utils/configuredResourcePath',
  '@/utils/naturalOrder',
  '@/platform',
  '@messages',
  '@shared/types/context',
  '@shared/types/projectScopeFile'
];

function sourceFiles(root: string): string[] {
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' ? [] : sourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const importsOf = (source: string): string[] => [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]);
const read = (file: string): string => fs.readFileSync(file, 'utf8');

describe('Passage Search engine', () => {
  const service = sourceFiles(SERVICE_DIR);
  const engine = sourceFiles(ENGINE_DIR);
  const scopes = sourceFiles(PROJECT_SCOPES_DIR);
  const all = [...service, ...engine, ...scopes];

  it('lists its modules, each under 500 lines', () => {
    expect(service.map((file) => path.relative(SERVICE_DIR, file)).sort()).toEqual([...PASSAGE_SEARCH_MODULES.service].sort());
    expect(engine.map((file) => path.relative(ENGINE_DIR, file)).sort()).toEqual([...PASSAGE_SEARCH_MODULES.engine].sort());
    expect(scopes.map(file => path.relative(PROJECT_SCOPES_DIR, file)).sort()).toEqual([...PASSAGE_SEARCH_MODULES.scopes]);
    for (const file of all) {
      expect([path.basename(file), read(file).split('\n').length < 500]).toEqual([path.basename(file), true]);
    }
  });

  it('imports no Workshop, Lightbox, handler, presentation, persona or sidebar-message module', () => {
    const feature = /workshop|lightbox|persona|handlers?\/|presentation|messages\/search|draftEdit\/(?!chunkParagraphs|anchorEdits)/i;
    const offenders = all.flatMap((file) => importsOf(read(file))
      .filter((module) => feature.test(module))
      .map((module) => `${path.basename(file)} -> ${module}`));
    expect(offenders).toEqual([]);
  });

  it('names none of them either, in code or in a comment', () => {
    const named = /workshop|lightbox|persona|\b\w*Handler\b|presentation\/|sidebar|webview|MessageType|SearchSubtool/i;
    const offenders = all.flatMap((file) => read(file).split('\n')
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => named.test(line))
      .map(({ index }) => `${path.basename(file)}:${index + 1}`));
    expect(offenders).toEqual([]);
  });

  it('imports only what the decision lists, with no relative import', () => {
    const outside = (files: string[], allowed: readonly string[]): string[] => files.flatMap((file) => importsOf(read(file))
      .filter((module) => !allowed.some((prefix) => module === prefix || module.startsWith(prefix)))
      .map((module) => `${path.basename(file)} -> ${module}`));
    expect(outside(service, SERVICE_ALLOWED_IMPORTS)).toEqual([]);
    expect(outside(engine, ENGINE_ALLOWED_IMPORTS)).toEqual([]);
    expect(scopes.flatMap(file => importsOf(read(file)).filter(module => !PROJECT_SCOPE_IMPORTS.includes(module)))).toEqual([]);
    // Infrastructure never imports up into the application layer.
    expect(service.flatMap((file) => importsOf(read(file)).filter((module) => module.startsWith('@/application/')))).toEqual([]);
    expect(all.flatMap((file) => importsOf(read(file)).filter((module) => module.startsWith('.')))).toEqual([]);
  });

  it('never imports `vscode`', () => {
    expect(all.filter((file) => /from\s+'vscode'/.test(read(file)))).toEqual([]);
  });

  it('is built only at the composition root, once, on the manager\'s own passageSearch scope', () => {
    const builders = /\bnew\s+(PassageSearchService|PassageSearchModelOrganizer|ProjectScopeFiles|ProjectPassageSearchEngine)\s*\(/;
    const inCore = sourceFiles(SRC_ROOT)
      .filter((file) => !path.relative(SRC_ROOT, file).startsWith('__tests__'))
      .filter((file) => builders.test(read(file)))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(inCore).toEqual([]);
    const root = read(EXTENSION);
    for (const builder of ['ProjectPassageSearchEngine', 'ProjectScopeFiles', 'PassageSearchService', 'PassageSearchModelOrganizer']) {
      expect(root.match(new RegExp(`new ${builder}\\(`, 'g'))).toHaveLength(1);
    }
    const resolver = root.match(/const (\w+) = new ProjectScopeFiles\(/)?.[1];
    expect(resolver).toBeDefined();
    for (const caller of ['ProjectPassageSearchEngine', 'ProjectWorkshopCategorySearch', 'ProjectWorkshopMeasures']) {
      expect(root).toMatch(new RegExp(`new ${caller}\\(\\s*${resolver},`));
    }
    expect(root).toMatch(/const windowServices: WindowServices = \{[^}]*?\bpassageSearchEngine\b/);
    expect(read(path.join(SRC_ROOT, 'infrastructure/api/orchestration/AIResourceManager.ts')))
      .toMatch(/this\.createResourceBundle\(apiKey!, 'passageSearch', passageSearchModel\)/);
    expect(read(path.join(SERVICE_DIR, 'PassageSearchService.ts'))).toMatch(/PASSAGE_SEARCH_MODEL_SCOPE = 'passageSearch'/);
  });

  it('uses plan-owned completion preferences, and every call names the plan\'s model', () => {
    const source = read(path.join(SERVICE_DIR, 'PassageSearchService.ts'));
    expect(source).toContain('plan.completion ?? AUTOMATIC_PASSAGE_COMPLETION');
    expect(source).toMatch(/model: plan\.model,/);
    expect(source).toMatch(/policy: AGENT_RUN_POLICIES\.passageSearch/);
    expect(source).toMatch(/temperature: 0,/);
    // The organizing pass is the other caller of a model: the same policy, the request's model (the plan's or the result's), and the captured options.
    const organizer = read(path.join(SERVICE_DIR, 'PassageSearchModelOrganizer.ts'));
    expect(organizer).toContain('...completion,');
    expect(organizer).toMatch(/model: request\.model,/);
    expect(organizer).toMatch(/policy: AGENT_RUN_POLICIES\.passageSearch/);
    expect(organizer).toMatch(/temperature: 0,/);
    // Inside a run the pass goes out on the engine the run holds: the organizer asks the manager for an engine in one
    // place only, for the caller's own later action, and takes the run's engine before it.
    expect(organizer.match(/getEngine\(/g)).toHaveLength(1);
    expect(organizer).toMatch(/const engine = options\.engine \?\? await this\.currentEngine\(\);/);
    expect(read(path.join(SERVICE_DIR, 'PassageSearchService.ts'))).toMatch(/this\.organizer\.organize\(reads, \{\s+engine: held\.engine,/);
    expect(service.filter((file) => /\.runInitial\(/.test(read(file))).map((file) => path.basename(file)).sort())
      .toEqual(['PassageSearchModelOrganizer.ts', 'PassageSearchService.ts']);
  });

  it('reads the organizing pass through the shared parser and the shared fold, building no pattern from a reply', () => {
    const codec = read(path.join(SERVICE_DIR, 'PassageSearchOrganizeReplyCodec.ts'));
    const checks = read(path.join(SERVICE_DIR, 'PassageSearchOrganizeChecks.ts'));
    expect(codec).toMatch(/parseModelJson\(content\)/);
    expect(checks).toMatch(/from '@shared\/utils\/foldedTextSearch'/);
    for (const source of [codec, checks]) {
      expect(source).not.toMatch(/JSON\.parse|new RegExp\(/);
    }
  });

  it('logs no message of an error, which may quote a path or the writer\'s text', () => {
    for (const file of all) {
      expect([path.basename(file), /appendLine\([^)]*\.message/.test(read(file))]).toEqual([path.basename(file), false]);
    }
  });
});
