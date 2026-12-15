import { readFileSync } from 'fs';
import { join } from 'path';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { completeWorkshopRun, workshopMessageCompletionCopy } from '@/application/services/workshop/WorkshopRunCompletion';
import { parseWorkshopPersistedSession } from '@/application/services/workshop/WorkshopPersistedSession';
import {
  authorizeDraftEditPress, resolveWorkshopReplyDraftEdit, type WorkshopDraftEditFiles
} from '@/application/services/workshop/draftEdit/WorkshopReplyDraftEdit';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import type { AnalysisResult } from '@/domain/models/AnalysisResult';
import { editOfferFrame, fakeFileEditStaging } from '../fileEdits/fileEditFixtures';
import { ScriptedWorkshopRoom } from '../session/ScriptedWorkshopRoom';
import { HARNESS_ROOT, setupCoordinator } from '../session/WorkshopCoordinatorHarness';

const label = 'Chapters/Mirror.md';
const fsPath = '/project/' + label;
const configured = { group: 'chapters', relativePath: label, absolutePath: fsPath };
const source = { kind: 'editor-selection', sourceUri: 'file://' + fsPath, relativePath: label, startLine: 2, endLine: 3 } as const;
const ask = (inner: string) => `<prose-minion-draft-edit-run>${inner}</prose-minion-draft-edit-run>`;
const proof = ask('<pass>proofread</pass><group>excerpt</group>');
const craft = ask(`<pass>craft-flags</pass><group>chapters</group><path>${label}</path><category>gesture</category>`);

function setup(session = new WorkshopSessionService()) {
  session.setExcerpt({ text: 'Secret line\nSecond line', source });
  const list = jest.fn(async () => [configured]);
  const authorize = jest.fn(async () => ({ kind: 'authorized', fsPath }));
  const files: WorkshopDraftEditFiles = {
    getExcerpt: () => session.getExcerpt(),
    intake: {
      workspaceRoots: () => ['/project'],
      toDisplayPath: (path: string) => path.replace(/^\/project\//, ''),
      authorizeExcerptReread: authorize,
      openCatalog: async () => ({ entries: () => [{ ...configured, path: label }] }),
      configuredGroupFiles: { listGroupFiles: list }
    } as unknown as WorkshopDraftEditFiles['intake']
  };
  const log = jest.fn();
  const resolve = (reply: string) => resolveWorkshopReplyDraftEdit(reply, files, new AbortController().signal);
  async function complete(content: string, pricedReply = content) {
    const requestId = 'request';
    session.beginPersonaMessage(requestId, 'Please look.');
    const draftEditRun = await resolve(pricedReply);
    return completeWorkshopRun({
      session, requestId, label: 'Jill', draftEditRun,
      result: { toolName: 'workshop-test', content, conversationId: 'host-conv', timestamp: new Date(0), replySource: 'provider' } as AnalysisResult,
      aborted: false, createsRetainedConversation: false, copy: workshopMessageCompletionCopy('Jill'),
      discardConversation: jest.fn(), readRetainedHistory: jest.fn(() => ({ messageCount: 2, contextSourceCount: 0 })), log,
      events: { streamCompleted: jest.fn(), turnCompleted: jest.fn(), status: jest.fn(), error: jest.fn(), widgetRecommendationRejected: jest.fn() }
    })!;
  }
  return { session, files, list, authorize, log, complete, resolve };
}

describe('a Draft Edit request on a reply', () => {
  it('commits one request, counts the extra and rechecks the configured file each time', async () => {
    const { complete, files, list, log } = setup();
    const turn = await complete(craft + '\n' + proof);
    expect(turn.content).toBe('Asked for a Draft Edit run.');
    expect(turn.trailerOutcomes?.draftEditRun).toEqual({ cards: 1, dropped: [{ reason: 'extra-run', count: 1 }] });
    expect(turn.draftEditRun).toMatchObject({
      pass: 'craft-flags', categories: ['gesture'], file: { kind: 'configured', group: 'chapters', path: label },
      label, lines: { start: 2, end: 3 }, excerptVersion: turn.excerptVersion
    });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Mirror|Secret|project\//);
    expect(JSON.stringify(turn.draftEditRun)).not.toMatch(/Secret|project\//);
    const card = turn.draftEditRun!;
    await expect(authorizeDraftEditPress(card, 'selection', files)).resolves.toMatchObject({
      uri: source.sourceUri, selection: { startLine: 2, endLine: 3, text: 'Secret line\nSecond line' }
    });
    list.mockResolvedValue([]);
    await expect(authorizeDraftEditPress(card, 'document', files)).resolves.toBeUndefined();
    expect(list).toHaveBeenCalledTimes(3);
  });

  it('binds a verified excerpt, even when another selection later has the same source', async () => {
    const { session, complete, files, authorize } = setup();
    const card = (await complete(proof)).draftEditRun!;
    const bound = await authorizeDraftEditPress(card, 'document', files);
    expect(bound?.authorized()).toBe(true);
    expect(authorize).toHaveBeenCalledTimes(2);
    authorize.mockResolvedValue({ kind: 'authorized', fsPath: '/other/Mirror.md' });
    await expect(authorizeDraftEditPress(card, 'document', files)).resolves.toBeUndefined();
    session.setExcerpt({ text: 'Different', source });
    expect(bound?.authorized()).toBe(false);
    await expect(authorizeDraftEditPress(card, 'selection', files)).resolves.toBeUndefined();
  });

  it('never prices a private file under a different display path, including a reloaded excerpt', async () => {
    const { authorize, resolve, files, session } = setup();
    const original = (await resolve(proof))!.card!;
    const privatePath = '/project/notes/private.md';
    const forged = { ...source, sourceUri: 'file://' + privatePath };
    session.setExcerpt({ text: 'Secret', source: forged });
    authorize.mockResolvedValue({ kind: 'authorized', fsPath: privatePath });
    expect((await resolve(proof))?.reason).toBe('excerpt-unreadable');
    const key = require('crypto').createHash('sha256').update(forged.sourceUri).digest('hex');
    await expect(authorizeDraftEditPress({
      ...original, fileKey: key, excerptVersion: session.getExcerpt()!.version
    }, 'document', files)).resolves.toBeUndefined();
  });

  it('accounts for a paste and an extra request once each, with no card or catalog read', async () => {
    const { session, complete, list } = setup();
    session.setExcerpt({ text: 'A paste.', source: { kind: 'manual' } });
    const turn = await complete(proof + '\n' + craft);
    expect(turn.draftEditRun).toBeUndefined();
    expect(turn.trailerOutcomes?.draftEditRun).toEqual({
      cards: 0, dropped: [{ reason: 'extra-run', count: 1 }, { reason: 'pasted-excerpt', count: 1 }]
    });
    expect(list).not.toHaveBeenCalled();
    expect(workshopTrailerWarningView(turn)?.rows[0].kind).toBe('draft-edit-run');
  });

  it('refuses ambiguous or unverified files and context resolved for a different reply', async () => {
    const { list, resolve, complete } = setup();
    list.mockResolvedValueOnce([configured, { ...configured, absolutePath: '/other/' + label }]);
    expect((await resolve(craft))?.reason).toBe('ambiguous-file');
    list.mockRejectedValueOnce(new Error(label));
    expect((await resolve(craft))?.reason).toBe('catalog-unreadable');
    expect((await complete(proof, craft)).draftEditRun).toBeUndefined();
  });

  it('keeps a fixed-format edit offer answer and accounts for every Draft Edit frame as wrong-run', async () => {
    const staging = fakeFileEditStaging();
    const room = new ScriptedWorkshopRoom().start();
    const offer = await room.withStagedReply('Cut the second sentence.\n\n' + editOfferFrame({ kind: 'rewrites' }), staging,
      reply => room.hostMessage('Read the first page.', { reply }));
    const none = '<prose-minion-no-file-edit><why>The chapter already reads well.</why></prose-minion-no-file-edit>';
    const answer = (await room.editOfferPress(offer, 'rewrites', [none, proof, craft].join('\n'), staging))!;
    expect(answer.editOfferAnswer).toMatchObject({ outcome: 'none' });
    expect(answer.trailerOutcomes?.draftEditRun).toEqual({ cards: 0, dropped: [{ reason: 'wrong-run', count: 2 }] });
    expect(answer.draftEditRun).toBeUndefined();
    expect(workshopTrailerWarningView(answer)).toBeUndefined();
  });
});

const bytes = (suffix = '') => readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-image-attachments' + suffix + '.json'));
const named = () => JSON.parse(bytes().toString());
const report = { kind: 'completed', flagged: 1, byCategory: { gesture: 1 }, dropped: 2, rejected: 0, excluded: 0, costUsd: 0.01 } as const;

describe('the exact optional card and claim', () => {
  it('reopens and saves authentic named and rolling sessions predating the field', async () => {
    const before = parseWorkshopPersistedSession(named());
    expect(JSON.stringify(before)).not.toContain('draftEditRun');
    const { fs, store, coordinator } = setupCoordinator();
    const summary = await store.saveNamed(before);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + summary.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    await coordinator.openNamed(before.sessionId);
    await coordinator.saveNamed(before.title, before.sessionId);
    for (const session of [await store.readNamed(before.sessionId), await store.readCurrent()]) {
      expect(session?.schemaVersion).toBe(2);
      expect(session?.workshop.turns).toEqual(before.workshop.turns);
    }
  });

  it.each([{ deliveredWith: 'invented-id' }, { excluded: 1 }])('rejects impossible saved reports %j', async change => {
    const { session, complete } = setup();
    const { id } = await complete(craft);
    session.claimDraftEditRun(id, 'one', 'document');
    const settled = session.settleDraftEditRun(id, 'one', { ...report, ...change })!;
    const saved = named();
    Object.assign(saved.workshop.turns[2], { draftEditRun: settled.draftEditRun, trailerOutcomes: settled.trailerOutcomes });
    expect(() => parseWorkshopPersistedSession(saved)).toThrow();
  });

  it('releases only an unsent claim by id, retains a settled claim and rejects corrupt additions', async () => {
    const { session, complete } = setup();
    const { id } = await complete(craft);
    expect(session.claimDraftEditRun(id, 'one', 'selection')).toBeDefined();
    expect(session.claimDraftEditRun(id, 'two', 'document')).toBeUndefined();
    expect(session.settleDraftEditRun(id, 'two', 'unsent')).toBeUndefined();
    expect(session.settleDraftEditRun(id, 'one', 'unsent')?.draftEditRun?.claim).toBeUndefined();
    const claimed = session.claimDraftEditRun(id, 'two', 'document')!;
    const saved = named();
    const reply = saved.workshop.turns[2];
    reply.draftEditRun = claimed.draftEditRun;
    reply.trailerOutcomes = claimed.trailerOutcomes;
    expect(parseWorkshopPersistedSession(saved).workshop.turns[2].draftEditRun).toEqual(claimed.draftEditRun);
    const settled = session.settleDraftEditRun(id, 'two', report)!;
    expect(session.settleDraftEditRun(id, 'two', 'unsent')).toBeUndefined();
    reply.draftEditRun = settled.draftEditRun;
    expect(parseWorkshopPersistedSession(saved).workshop.turns[2].draftEditRun).toEqual(settled.draftEditRun);
    for (const fields of [
      { pass: 'fix' }, { categories: ['gesture', 'gesture'] }, { running: true }, { fileKey: 'path' },
      { lines: { start: 3, end: 1 } }, { claim: { scope: 'document' } }, { excerptVersion: 9 },
      ...[{ flagged: 10 }, { byCategory: { spelling: 1 } }, { quote: 'private' }, { costUsd: -1 }]
        .map(change => ({ claim: { id: 'two', scope: 'document', result: { ...report, ...change } } }))
    ]) {
      reply.draftEditRun = { ...settled.draftEditRun, ...fields };
      expect(() => parseWorkshopPersistedSession(saved)).toThrow();
    }
  });
});
