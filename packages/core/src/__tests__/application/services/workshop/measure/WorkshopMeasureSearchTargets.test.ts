import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { ProjectWorkshopMeasures } from '@services/measurement/ProjectWorkshopMeasures';
import { WordSearchService } from '@services/search/WordSearchService';
import { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { createFakeFileSystem, createFakeSettings, createFakeWorkspace } from '../../../../mocks/platform';
import { measurePersona } from './workshopMeasurePersonaFixture';

function searchParticipant() {
  const { capability, log, run, session } = measurePersona({ excerpt: 'Alice waited.' });
  const fileSystem = createFakeFileSystem();
  const workspace = createFakeWorkspace();
  const resolver = new ProjectScopeFiles({
    limits: PROMPT_BUDGETS.passageSearch,
    listing: { listGroupFiles: jest.fn(), listPatternFiles: jest.fn(), matchPatterns: jest.fn() },
    fileSystem, workspace, editor: { currentSelection: jest.fn() }
  });
  const resolve = jest.spyOn(resolver, 'resolve');
  const search = new WordSearchService(new ToolOptionsProvider(createFakeSettings()), fileSystem, workspace, log);
  const execute = jest.spyOn(search, 'searchFrozenWords');
  const adapter = new ProjectWorkshopMeasures(resolver, { analyze: jest.fn() }, { analyze: jest.fn() }, { analyze: jest.fn() },
    search, { enrichWithStandards: jest.fn() });
  run.mockImplementation((request, context) => adapter.run(request, context));
  async function ask(targets: string[], section?: string) {
    const xml = '<prose-minion-tool-call name="measure.search"><excerpt/>' +
      targets.map(target => `<target>${target}</target>`).join('') +
      (section ? `<section>${section}</section>` : '') + '</prose-minion-tool-call>';
    const inspection = capability.inspectRequest(xml);
    if (inspection.kind !== 'request') {
      throw new Error('Expected an admitted capability envelope.');
    }
    return capability.fulfill(inspection.request);
  }
  return { ask, execute, resolve, log, session };
}

describe('Word Search target coverage in the Workshop', () => {
  it.each([
    ['unsupported only', ['螢蛾']],
    ['mixed supported and unsupported', ['privateSupportedTerm', '螢蛾']]
  ] as const)('rejects %s before reading or searching and keeps every term out of the refusal and log', async (_label, targets) => {
    const { ask, execute, resolve, log, session } = searchParticipant();
    const { evidence } = await ask([...targets]);
    expect(resolve).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(evidence).toContain('status="rejected"');
    expect(evidence).toContain('No targets were searched.');
    const receipts = session.readRoomLedger().filter(turn => turn.capability);
    expect(receipts.map(turn => turn.capability!.status)).toEqual(['rejected']);
    const recorded = JSON.stringify([evidence, receipts, log.appendLine.mock.calls]);
    for (const term of targets) {
      expect(recorded).not.toContain(term);
    }
  });

  it.each(['files', 'context', 'clusters'])('reports empty %s and measured coverage without issuing a cursor', async section => {
    const { ask, log } = searchParticipant();
    const { evidence } = await ask(['Rabbit'], section);
    expect(evidence).toContain('No result rows.');
    expect(evidence).toContain('Sources measured: 1. Unreadable sources omitted: 0.');
    expect(evidence).toContain('No matching ' + (section === 'clusters' ? 'clusters' : 'occurrences'));
    expect(evidence).not.toContain('&lt;cursor&gt;');
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toContain('Rabbit');
  });

  it('runs a searchable unmatched phrase and returns an explicit zero in successful evidence', async () => {
    const { ask, execute, resolve, log } = searchParticipant();
    const target = "Queen's procession";
    const { evidence } = await ask([target]);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(evidence).toContain('status="success"');
    expect(evidence).toContain(`${target}: 0 occurrences in 0 sources`);
    expect(JSON.stringify(log.appendLine.mock.calls)).not.toContain(target);
  });
});
