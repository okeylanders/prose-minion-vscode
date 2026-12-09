/**
 * PassageSearchEngine (ADR 2026-11-20 D1, D2, D6): the request's form is
 * refused before anything is read, the model is read before any file, a
 * plan sends nothing, and every closed refusal comes back in host words.
 * The scope reader and the model work are stand-ins.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { PASSAGE_SEARCH_ENDINGS, PASSAGE_SEARCH_REFUSALS, type PassageSearchRefusalReason } from '@services/search/passage/PassageSearchContracts';
import { describePassageSearchEnding, describePassageSearchLeftOut, passageSearchRefusal } from '@services/search/passage/PassageSearchRefusals';
import { buildPassageSearchPlan } from '@services/search/passage/PassageSearchPlanning';
import { resultOf, instanceOf } from '@/__tests__/infrastructure/api/services/search/passage/passageSearchFixtures';
import { ProjectPassageSearchEngine } from '@/application/services/passageSearch/PassageSearchEngine';
import { passageSearchRequestRefusal, type PassageSearchRequest } from '@/application/services/passageSearch/PassageSearchRequest';
import type { ProjectScope, ProjectScopeFault } from '@/application/services/projectScopes/ProjectScope';
import type { ProjectScopeEditorSnapshot, ProjectScopeFilesOutcome } from '@/application/services/projectScopes/ProjectScopeFiles';

const bounds = PROMPT_BUDGETS.passageSearch;
const QUESTION = 'Find every time the Cat grins.';
const FILE = { identity: '/book/1.md', displayPath: '1.md', absolutePath: '/book/1.md', text: 'The Cat grinned.', lineOffset: 0, lines: 'document' as const };
const GROUP: ProjectScope = { kind: 'group', group: 'chapters' };

function createEngine(options: { model?: string | undefined; resolved?: ProjectScopeFilesOutcome } = {}) {
  const order: string[] = [];
  const resolve = jest.fn(async (_scopes: readonly ProjectScope[], _editor: ProjectScopeEditorSnapshot): Promise<ProjectScopeFilesOutcome> => {
    order.push('files');
    return options.resolved ?? { kind: 'files', files: [FILE], leftOut: [{ identity: '/book/x.md', reason: 'unreadable' }] };
  });
  const editorNow = jest.fn(() => {
    order.push('editor');
    return { editor: undefined };
  });
  const service = {
    model: jest.fn(async () => {
      order.push('model');
      return 'model' in options ? options.model : 'placeholder/passage-model';
    }),
    plan: jest.fn(async () => ({ kind: 'planned' as const, plan: { planKey: 'key' } as never })),
    run: jest.fn(async () => ({ ended: 'complete' }) as never),
    organizerAvailable: jest.fn(() => false),
    planOrganize: jest.fn(async () => ({ kind: 'unavailable' as const, message: 'none' })),
    organize: jest.fn(async (result: never) => result)
  };
  const log = { appendLine: jest.fn() };
  const engine = new ProjectPassageSearchEngine({ editorNow, resolve }, service, log as never);
  return { engine, editorNow, resolve, service, log, order };
}

const request = (overrides: Partial<PassageSearchRequest> = {}): PassageSearchRequest => ({ question: QUESTION, scopes: [GROUP], organize: false, ...overrides });

async function refusalOf(engine: ProjectPassageSearchEngine, asked: PassageSearchRequest): Promise<PassageSearchRefusalReason | undefined> {
  const outcome = await engine.plan(asked);
  return outcome.kind === 'refused' ? outcome.refusal.reason : undefined;
}

describe('ProjectPassageSearchEngine.plan', () => {
  it('snapshots the editor before anything is awaited, reads the model before any file, then hands the files and the trimmed question to the service', async () => {
    const { engine, service, order, resolve, editorNow } = createEngine();
    const outcome = await engine.plan(request({ question: `  ${QUESTION}\n`, organize: true }));
    expect(outcome).toEqual({ kind: 'planned', plan: { planKey: 'key' } });
    expect(order).toEqual(['editor', 'model', 'files']);
    expect(resolve).toHaveBeenCalledWith([GROUP], editorNow.mock.results[0].value, bounds);
    expect(service.plan).toHaveBeenCalledWith({
      model: 'placeholder/passage-model',
      question: QUESTION,
      organize: true,
      files: [FILE],
      leftOut: [{ identity: '/book/x.md', reason: 'unreadable' }]
    });
    expect(service.run).not.toHaveBeenCalled();
  });

  it.each<[PassageSearchRefusalReason, Partial<PassageSearchRequest>]>([
    ['no-question', { question: '   ' }],
    ['question-too-long', { question: 'q'.repeat(bounds.questionCharacters + 1) }],
    ['no-scope', { scopes: [] }],
    ['too-many-scopes', { scopes: Array.from({ length: bounds.scopes + 1 }, () => GROUP) }],
    ['unknown-group', { scopes: [{ kind: 'group', group: 'villains' as never }] }],
    ['unknown-group', { scopes: [{ kind: 'file', file: { group: 'villains' as never, path: 'a.md' } }] }],
    ['unknown-file', { scopes: [{ kind: 'file', file: { group: 'chapters', path: '../outside.md' } }] }],
    ['unsafe-pattern', { scopes: [{ kind: 'pattern', pattern: '../**/*.md', writerTyped: true }] }],
    ['unsafe-pattern', { scopes: [{ kind: 'pattern', pattern: '/etc/*.md', writerTyped: true }] }],
    ['unsafe-pattern', { scopes: [{ kind: 'pattern', pattern: 'C:\\notes\\*.md', writerTyped: true }] }],
    ['unsafe-pattern', { scopes: [{ kind: 'pattern', pattern: 'a.md, b.md', writerTyped: true }] }],
    ['unsafe-pattern', { scopes: [{ kind: 'pattern', pattern: '   ', writerTyped: true }] }],
    ['unsafe-pattern', { scopes: [{ kind: 'pattern', pattern: 'drafts/*.md', writerTyped: false as never }] }]
  ])('refuses %s on the request\'s form, before the model or any file is read', async (reason, overrides) => {
    const { engine, resolve, service } = createEngine();
    expect(await refusalOf(engine, request(overrides))).toBe(reason);
    expect(service.model).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
    expect(service.plan).not.toHaveBeenCalled();
  });

  it('takes a question and scopes exactly at their bounds', () => {
    expect(passageSearchRequestRefusal(request({
      question: 'q'.repeat(bounds.questionCharacters),
      scopes: Array.from({ length: bounds.scopes }, () => GROUP)
    }))).toBeUndefined();
  });

  it('refuses with no key before any file is read', async () => {
    const { engine, resolve } = createEngine({ model: undefined });
    expect(await refusalOf(engine, request())).toBe('no-key');
    expect(resolve).not.toHaveBeenCalled();
  });

  it.each<ProjectScopeFault>([
    { reason: 'too-many-files', count: bounds.files + 1, limit: bounds.files },
    { reason: 'file-too-large', count: 3, largestBytes: bounds.fileBytes + 1, limit: bounds.fileBytes },
    { reason: 'unknown-file' }, { reason: 'ambiguous-file' }, { reason: 'no-selection' },
    { reason: 'no-active-file' }, { reason: 'catalog-unreadable' }
  ])("passes on the scope reader's $reason", async (refusal) => {
    const { engine, service } = createEngine({ resolved: { kind: 'refused', refusal } });
    expect(await refusalOf(engine, request())).toBe(refusal.reason);
    expect(service.plan).not.toHaveBeenCalled();
  });

  it('refuses when the scopes name no readable file', async () => {
    const { engine, service } = createEngine({ resolved: { kind: 'files', files: [], leftOut: [] } });
    expect(await refusalOf(engine, request())).toBe('no-files');
    expect(service.plan).not.toHaveBeenCalled();
  });

  it('logs a refusal by its reason and a count, never the question, a pattern or a path', async () => {
    const { engine, log } = createEngine();
    await engine.plan(request({ scopes: [{ kind: 'pattern', pattern: '../secret/*.md', writerTyped: true }] }));
    await engine.plan(request({ question: '' }));
    const logged = log.appendLine.mock.calls.map(([line]) => String(line)).join('\n');
    expect(logged).toContain('unsafe-pattern');
    expect(logged).not.toMatch(/secret|Cat|\.md/);
  });
});

describe('ProjectPassageSearchEngine.planRetry', () => {
  function held() {
    const built = buildPassageSearchPlan({
      files: [{ ...FILE, displayPath: '/book/1.md' }], leftOut: [], question: QUESTION, model: 'original-model',
      systemMessage: 'Find quotes.', facts: {}, organize: false
    });
    if (built.kind !== 'planned') {
      throw new Error('Expected a plan');
    }
    return resultOf([], {
      question: QUESTION, recovery: { plan: built.plan, candidates: [] },
      reads: [{ outcome: 'failed', reason: 'provider-error', admitted: true, cut: false }]
    });
  }

  it('refuses a changed selection line origin and shows only the safe label', async () => {
    const { engine, service } = createEngine({ resolved: { kind: 'files', files: [{ ...FILE, lineOffset: 2 }], leftOut: [] } });
    const outcome = await engine.planRetry(held(), request());
    expect(outcome).toMatchObject({ kind: 'refused', refusal: { reason: 'source-changed', message: expect.stringMatching(/changed since the search.*1\.md/i) } });
    expect(JSON.stringify(outcome)).not.toContain('/book/');
    expect(service.plan).not.toHaveBeenCalled();
    expect(service.run).not.toHaveBeenCalled();
  });

  it('uses the held model and question when pricing verified ranges', async () => {
    const { engine, service } = createEngine({ model: 'new-model' });
    await engine.planRetry(held(), request());
    expect(service.plan).toHaveBeenCalledWith(expect.objectContaining({
      model: 'original-model', question: QUESTION, organize: false, retry: expect.objectContaining({ indices: [0] })
    }));
  });

  it('refuses more paid reads once the result has reached the instance limit', async () => {
    const { engine, resolve, service } = createEngine();
    const result = { ...held(), instances: Array.from({ length: bounds.instances }, (_, index) => instanceOf(index + 1)) };
    expect(await engine.planRetry(result, request())).toMatchObject({ kind: 'refused', refusal: { reason: 'instance-limit-reached' } });
    expect(resolve).not.toHaveBeenCalled();
    expect(service.plan).not.toHaveBeenCalled();
  });
});

describe('ProjectPassageSearchEngine run and organize', () => {
  it('runs exactly the plan it is given, with the caller\'s options', async () => {
    const { engine, service, resolve } = createEngine();
    const plan = { planKey: 'key' } as never;
    const options = { signal: new AbortController().signal, onProgress: jest.fn() };
    await engine.run(plan, options);
    expect(service.run).toHaveBeenCalledWith(plan, options);
    expect(resolve).not.toHaveBeenCalled();
    expect(service.model).not.toHaveBeenCalled();
  });

  it('offers the organizing pass afterwards through the service\'s port', async () => {
    const { engine, service } = createEngine();
    const result = { ended: 'stopped' } as never;
    const organizePlan = { planKey: 'o' } as never;
    expect(engine.organizerAvailable()).toBe(false);
    await expect(engine.planOrganize(result)).resolves.toEqual({ kind: 'unavailable', message: 'none' });
    await engine.organize(result, organizePlan, {});
    expect(service.planOrganize).toHaveBeenCalledWith(result);
    expect(service.organize).toHaveBeenCalledWith(result, organizePlan, {});
  });
});

describe('the refusals\' words', () => {
  it('has words for every closed reason, and none of them names a path', () => {
    for (const reason of PASSAGE_SEARCH_REFUSALS) {
      const { message } = passageSearchRefusal(reason, 7);
      expect(message.length).toBeGreaterThan(10);
      expect(message).not.toMatch(/undefined|NaN|\/book/);
    }
  });

  it('names the bound and the count where there is one', () => {
    expect(passageSearchRefusal('too-many-calls', 412).message).toBe(`That would take 412 calls; Passage Search makes up to ${bounds.calls} in one search. Narrow what it searches.`);
    expect(passageSearchRefusal('too-many-calls', 301, true).message).toBe(`That would take 301 calls, one of them to organize the results; Passage Search makes up to ${bounds.calls} in one search. Narrow what it searches.`);
    expect(passageSearchRefusal('too-many-files', 1_250).message).toContain('1,250 files');
    expect(passageSearchRefusal('question-too-long', 512).message).toContain(`512 characters long; Passage Search takes up to ${bounds.questionCharacters}`);
    expect(passageSearchRefusal('too-many-scopes', 13).message).toContain(`up to ${bounds.scopes} at once`);
    expect(passageSearchRefusal('file-too-large', 2).message).toContain('2 files are larger than 2 MiB');
    expect(passageSearchRefusal('model-too-small').message).toContain('1,500 words');
  });

  it('has words for every ending but a complete one', () => {
    expect(describePassageSearchEnding('complete')).toBeUndefined();
    for (const ended of PASSAGE_SEARCH_ENDINGS.filter((each) => each !== 'complete')) {
      expect(describePassageSearchEnding(ended)?.length).toBeGreaterThan(10);
    }
    expect(describePassageSearchEnding('provider-failed')).toContain(`refused ${bounds.failureStreak} calls in a row`);
  });

  it('says what an estimate left out, before anything is sent', () => {
    expect(describePassageSearchLeftOut({ unreadable: 0, unsplittable: 0, empty: 0 })).toBeUndefined();
    expect(describePassageSearchLeftOut({ unreadable: 0, unsplittable: 1, empty: 0 })).toBe('1 file left out: it has no place to split.');
    expect(describePassageSearchLeftOut({ unreadable: 2, unsplittable: 3, empty: 1 }))
      .toBe('3 files left out: they have no place to split. 2 files left out: not readable as text. 1 file left out: no text.');
  });
});
