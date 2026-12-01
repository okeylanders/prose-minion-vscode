import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { ContextResourceCandidate } from '@/domain/models/ContextGeneration';
import type { CadenceService } from '@services/measurement/CadenceService';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { ProseStatsService } from '@services/measurement/ProseStatsService';
import { StyleFlagsService } from '@services/measurement/StyleFlagsService';
import { WordFrequencyService } from '@services/measurement/WordFrequencyService';
import { StandardsService } from '@services/resources/StandardsService';
import { WordSearchService } from '@services/search/WordSearchService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';

export function projectWorkshopMeasureHost(cadence?: Pick<CadenceService, 'scan'>) {
  const secretRoot = '/not-for-the-model';
  const listed: ContextResourceCandidate[] = ['one.md', 'broken.md'].map(relativePath => ({
    group: 'chapters', relativePath, workspaceFolderPath: secretRoot, absolutePath: secretRoot + '/' + relativePath, sizeBytes: 12
  }));
  const listGroupFiles = jest.fn(async () => listed);
  const readFile = jest.fn(async (path: string) => {
    if (path === listed[0].absolutePath) {
      return Buffer.from('Rabbit ran.');
    }
    throw new Error('sensitive path ' + path);
  });
  const fileSystem = createFakeFileSystem({ readFile });
  const workspace = createFakeWorkspace();
  const editor = { currentSelection: jest.fn(() => { throw new Error('live editor read'); }) };
  const limits = PROMPT_BUDGETS.workshopMeasure;
  const resolver = new ProjectScopeFiles({ limits: { ...PROMPT_BUDGETS.passageSearch, scopes: limits.files + limits.scopes },
    fileSystem, workspace, editor, listing: { listGroupFiles, listPatternFiles: jest.fn(), matchPatterns: jest.fn() } });
  const settings = createFakeSettings(Object.fromEntries([['wordSearch.caseSensitive', true], ['publishingStandards.preset', 'genre:absent']]));
  const logs = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const options = new ToolOptionsProvider(settings);
  const stats = new ProseStatsService(fileSystem, workspace, logs);
  const measures = new ProjectWorkshopMeasures(resolver, stats, new StyleFlagsService(), new WordFrequencyService(options, logs),
    new WordSearchService(options, fileSystem, workspace, logs), new StandardsService(secretRoot, fileSystem, settings, logs), cadence);
  return { measures, resolver, stats, logs, listGroupFiles, readFile, editor, secretRoot };
}
