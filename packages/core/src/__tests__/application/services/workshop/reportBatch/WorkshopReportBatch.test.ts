import type { WorkshopExcerpt, WorkshopReportBatchCard } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import { planReportBatch, runReportBatch, type ReportBatchPorts } from '@/application/services/workshop/reportBatch/WorkshopReportBatch';
import { resolveWorkshopReplyReportBatch, settleWorkshopReplyReportBatch } from '@/application/services/workshop/reportBatch/WorkshopReplyReportBatch';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { neutralizeReservedPersonaPromptDelimiters } from '@/utils/workshopPromptFrames';

const passage = 'Alice read.';
const first = { group: 'chapters' as const, relativePath: 'one.md', absolutePath: '/a/one.md', sizeBytes: 11, workspaceFolderPath: '/a' };
const files = ['one', 'two', 'three', 'four'].map(name => ({ ...first, relativePath: name + '.md', absolutePath: '/a/' + name + '.md' }));
const excerpt: WorkshopExcerpt = { text: passage, version: 7, pinnedAt: 1, sourceFingerprint: '1'.repeat(64),
  source: { kind: 'file', relativePath: first.relativePath, sourceUri: 'file:///a/one.md' } };
const tag = (scope: string, tool = 'fresh') => '<prose-minion-report-batch><toolId>' + tool + '</toolId>' + scope + '</prose-minion-report-batch>';
const group = '<group>chapters</group>';
const path = '<path group="chapters">one.md</path>';
const scope = { kind: 'group', group: 'chapters' } as const;
const list = () => ({ listGroupFiles: jest.fn(async () => files), matchPatterns: jest.fn(), listPatternFiles: jest.fn() });
const signal = new AbortController().signal;
const room = () => ({ signal, hasExcerpt: true, listing: list() });
const read = (reply: string) => extractWorkshopReplyControls(reply, { memoryOpen: false }).reportBatch!;

describe('whole-file request settlement', () => {
  it('uses a single listing and refuses to duplicate cards or leak a reserved trailer', async () => {
    const source = room();
    const reply = 'Read this.\n' + tag(group + path) + '\n' + tag(group);
    const checked = await resolveWorkshopReplyReportBatch(reply, source);
    expect(source.listing.listGroupFiles).toHaveBeenCalledTimes(1);
    expect(checked?.card).toEqual({ toolIds: ['fresh'], scopes: [scope, { kind: 'file', group: 'chapters', path: 'one.md' }] });
    expect(settleWorkshopReplyReportBatch(read(reply), checked, true, undefined)).toEqual({ card: checked?.card, drops: ['extra-batch'] });
    expect(settleWorkshopReplyReportBatch(read(reply), checked, false, undefined)).toMatchObject({ drops: ['wrong-run', 'wrong-run'] });
    expect(neutralizeReservedPersonaPromptDelimiters(reply)).not.toContain('<prose-minion-report-batch>');
  });

  it.each([
    [tag(group, 'unknown'), 'unknown-tool'],
    [tag('<toolId>fresh</toolId>' + group), 'repeated-tool'],
    [tag(''), 'malformed'],
    [tag(group) + '\nAfter the request.', 'misplaced']
  ])('drops invalid requests before any listing (%s)', async (reply, reason) => {
    const source = room();
    expect(read(reply).rejections).toContain(reason);
    expect(await resolveWorkshopReplyReportBatch(reply, source)).toBeUndefined();
    expect(source.listing.listGroupFiles).not.toHaveBeenCalled();
  });

  it('rejects ambiguous names, unsafe patterns and failed inventories', async () => {
    const source = room();
    source.listing.listGroupFiles.mockResolvedValueOnce([first, { ...first, absolutePath: '/b/one.md', workspaceFolderPath: '/b' }]);
    expect(await resolveWorkshopReplyReportBatch(tag(path), source)).toMatchObject({ reason: 'ambiguous-file' });
    expect(await resolveWorkshopReplyReportBatch(tag('<group match="../*.md">chapters</group>'), source)).toMatchObject({ reason: 'unsafe-match' });
    source.listing.listGroupFiles.mockRejectedValueOnce(new Error('private'));
    expect(await resolveWorkshopReplyReportBatch(tag(group), source)).toMatchObject({ reason: 'catalog-unreadable' });
  });

  it('pins a verified complete file and refuses a replacement, selection or shortened pin', async () => {
    const reply = tag('<excerpt/>');
    const checked = await resolveWorkshopReplyReportBatch(reply, room(), excerpt);
    expect(checked?.card?.excerptVersion).toBe(7);
    expect(settleWorkshopReplyReportBatch(read(reply), checked, true, 8)).toMatchObject({ drops: ['whole-file-required'] });
    for (const pin of [{ ...excerpt, sourceFingerprint: undefined }, { ...excerpt, truncation: {} },
      { ...excerpt, source: { ...excerpt.source, kind: 'editor-selection' } }]) {
      expect(await resolveWorkshopReplyReportBatch(reply, room(), pin as WorkshopExcerpt)).toMatchObject({ reason: 'whole-file-required' });
    }
  });
});

function planPorts() {
  const listing = list();
  const files = new ProjectScopeFiles({
    limits: PROMPT_BUDGETS.passageSearch, workspace: { workspaceFolders: () => [{ name: 'A', path: '/a' }] },
    editor: { currentSelection: () => undefined }, fileSystem: { readFile: jest.fn(), stat: jest.fn() }, listing
  });
  let workspaceVersion = 0;
  const saved: string[] = [];
  const sent: string[] = [];
  const batchSource = jest.fn(async (file: string): ReturnType<ReportBatchPorts['reports']['batchSource']> => {
    if (file === '/a/four.md') { return 'too-large'; }
    return { text: file, address: {} as never, provenance: {} as never };
  });
  const ports: ReportBatchPorts = {
    files,
    reports: {
      durability: 'project', get workspaceVersion() { return workspaceVersion; }, batchSource, batchPin: () => undefined,
      completed: async (_, result) => {
        if (result.content === 'fresh two.md') { throw new Error('private location'); }
        saved.push(result.content);
        return { kind: 'saved', id: 'item' };
      }
    },
    assistant: {
      prepareReportBatchCall: async (toolId, _, label) => {
        const name = toolId + ' ' + label;
        if (name === 'scansion one.md') { return 'too-large'; }
        return { current: () => true, model: 'alice', usd: .1, fingerprint: name, send: async (_, admit) => {
          if (!admit()) { return { status: 'stopped' }; }
          sent.push(name);
          if (name === 'scansion two.md') { return { status: 'failed', costUsd: .01 }; }
          return { status: 'success', costUsd: name === 'fresh one.md' ? undefined : 0, result: { content: name } as never };
        } };
      }
    }
  };
  const card: WorkshopReportBatchCard = { toolIds: ['fresh', 'scansion'], scopes: [scope, { kind: 'file', group: 'chapters', path: 'one.md' }] };
  return { card, ports, listing, batchSource, sent, saved, replace: () => workspaceVersion++ };
}

describe('ordered file and tool plan', () => {
  it('deduplicates overlaps, conserves outcomes and distinguishes unknown, zero, billed failures and save failures', async () => {
    const { ports, card, listing, batchSource, sent, saved } = planPorts();
    const plan = await planReportBatch(ports, card, () => undefined, signal);
    expect(listing.listGroupFiles).toHaveBeenCalledTimes(1);
    expect(batchSource).toHaveBeenCalledTimes(4);
    expect(plan.quote.calls).toBe(5);
    expect(plan.quote.planKey).toBeTruthy();
    expect(JSON.stringify(plan.quote)).not.toContain('/a/');
    const receipt = await runReportBatch(ports, plan, signal, () => true, jest.fn());
    expect(receipt.byTool).toMatchObject([
      { toolId: 'fresh', planned: 4, dispatched: 3, saved: 2, saveFailed: 1, tooLarge: 1, failed: 0 },
      { toolId: 'scansion', planned: 4, dispatched: 2, saved: 1, saveFailed: 0, tooLarge: 2, failed: 1 }
    ]);
    expect(receipt).toMatchObject({ files: 4, storage: 'project', knownCostUsd: .01, unknownCosts: 1, stopped: false });
    expect(sent).toHaveLength(5);
    expect(saved).toEqual(['fresh one.md', 'fresh three.md', 'scansion three.md']);
    expect(receipt.gaps).toHaveLength(5);
    expect(JSON.stringify(receipt)).not.toMatch(/private|\/a\//);
  });

  it('loses authority after a workspace switch without discarding an accepted save', async () => {
    const { ports, card, saved, sent, replace } = planPorts();
    const plan = await planReportBatch(ports, card, () => undefined, signal);
    const completed = ports.reports.completed;
    ports.reports.completed = async (...args) => { replace(); return completed(...args); };
    const receipt = await runReportBatch(ports, plan, signal, () => true, jest.fn());
    expect(sent).toHaveLength(1);
    expect(saved).toEqual(sent);
    expect(receipt.stopped).toBe(true);
    expect(receipt.byTool.map(row => row.unsent)).toEqual([2, 2]);
  });
});
