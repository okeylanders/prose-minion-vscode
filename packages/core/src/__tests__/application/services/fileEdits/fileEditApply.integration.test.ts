/**
 * Slice 4a's acceptance (ADR 2026-11-05 D7, D8, D10; PR #226 F-04 and its
 * re-review): the file-edit handler over the real session, the real
 * persistence coordinator and store (in memory), the real staging, gateway
 * and applier (over `FakeDocuments`). Each case writes the document at most
 * once, or not at all, and leaves one truthful card, with a control beside
 * it. Then one round trip, the combined integration gate's Apply: stage,
 * reply, Apply, a card `applied` with what landed, saved and reopened.
 * Made-up paths and text: *Alice*.
 */
import { DraftEditApplier } from '@/application/services/draftEdit/DraftEditApplier';
import { FileEditStagingService } from '@/application/services/fileEdits/FileEditStagingService';
import { ProjectFileEditGateway } from '@/application/services/fileEdits/ProjectFileEditGateway';
import { resolveWorkshopReplyFileEdits } from '@/application/services/workshop/fileEdits/WorkshopReplyFileEditProposals';
import { WorkshopFileEditHandler } from '@handlers/domain/workshop/WorkshopFileEditHandler';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  MessageType,
  type WorkshopFileEditAction,
  type WorkshopFileEditResultPayload,
  type WorkshopFileEditsMode,
  type WorkshopTurn
} from '@messages';
import { fileEditFrame } from '@/__tests__/application/services/workshop/fileEdits/fileEditFixtures';
import { ScriptedWorkshopRoom } from '../workshop/session/ScriptedWorkshopRoom';
import { HARNESS_ROOT, scriptedCheckpoint, setupCoordinator } from '../workshop/session/WorkshopCoordinatorHarness';
import { applyAll, applyTicked, FakeDocuments, firstThen, writerTypes, type HostBehavior } from '../draftEdit/fakeDocuments';
import { candidate, hostFakes, ports, uriOf } from './fileEditFixtures';

const NOTE = `${HARNESS_ROOT}/characters/alice.md`;
const NOTE_TEXT = '---\ntitle: Alice\n---\n\nAlice is seven.\n\nShe follows the White Rabbit.\n';
const REPLACE = fileEditFrame({ group: 'characters', path: 'characters/alice.md' });
const REPLACE_AND_APPEND = fileEditFrame({
  group: 'characters',
  path: 'characters/alice.md',
  body: ['<find>Alice is seven.</find>', '<replace-with>Alice is ten.</replace-with>', '<append>She is late.</append>']
});

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

interface Options {
  text?: string;
  frame?: string;
  host?: HostBehavior;
  named?: boolean;
  /** Hold the gateway's catalog read, or its open, until released. */
  pause?: 'catalog' | 'open';
  /** Fail the gateway's first catalog reads, this many. */
  catalogFailures?: number;
}

async function harness(options: Options = {}) {
  const coordinated = setupCoordinator();
  const documents = new FakeDocuments(options.text ?? NOTE_TEXT, uriOf(NOTE), 'markdown', 1, options.host ?? applyAll);
  const fakes = hostFakes({ roots: [HARNESS_ROOT], candidates: [candidate('characters', 'characters/alice.md', HARNESS_ROOT)] });
  const hostPorts = ports(fakes);

  // A persona's reply, staged for real and recorded on its turn.
  const scripted = new ScriptedWorkshopRoom().start();
  scripted.hostMessage('Read Alice.');
  const reply = `Her age changes.\n\n${options.frame ?? REPLACE}`;
  scripted.fileEdits = await resolveWorkshopReplyFileEdits({
    reply, open: true, staging: new FileEditStagingService({ ...hostPorts, documents })
  });
  scripted.hostMessage('Change her age.', { reply });
  if (options.named) {
    await coordinated.store.saveNamed(scriptedCheckpoint('alice', scripted));
    await coordinated.coordinator.initialize();
    await coordinated.coordinator.openNamed('alice');
  } else {
    await coordinated.store.writeCurrent(scriptedCheckpoint('rolling', scripted));
    await coordinated.coordinator.initialize();
  }
  const { session, coordinator, store } = coordinated;
  const turn = session.readRoomLedger().find((each) => each.fileEditProposals?.length) as WorkshopTurn;
  expect(turn.fileEditProposals?.[0]).toMatchObject({ state: 'pending', class: 'notes' });

  const gates = { catalog: deferred(), open: deferred() };
  const reached = { catalog: deferred(), open: deferred() };
  const epoch = { value: 0 };
  let catalogFailures = options.catalogFailures ?? 0;
  const gateway = new ProjectFileEditGateway({
    ...hostPorts,
    candidates: {
      listCandidates: async () => {
        if (options.pause === 'catalog') {
          reached.catalog.resolve();
          await gates.catalog.promise;
        }
        if (catalogFailures > 0) {
          catalogFailures -= 1;
          throw new Error('the catalog could not be listed');
        }
        return hostPorts.candidates.listCandidates();
      }
    },
    documents: {
      open: async (uri) => {
        if (options.pause === 'open') {
          reached.open.resolve();
          await gates.open.promise;
        }
        return documents.open(uri);
      },
      reveal: (uri) => documents.reveal(uri)
    },
    applier: new DraftEditApplier(documents),
    epoch: { current: () => epoch.value }
  });
  const gate = { run: false, mode: 'ask' as WorkshopFileEditsMode };
  const posted: Array<{ type: MessageType; payload: any }> = [];
  const handler = new WorkshopFileEditHandler(
    session,
    gateway,
    coordinator,
    { isRoomRunActive: () => gate.run, fileEditsMode: () => gate.mode },
    { postSessionState: () => undefined, markDirty: (reason) => coordinator.markDirty(reason), reportError: jest.fn() },
    async (message) => { posted.push(message as never); },
    { appendLine: () => undefined, show: () => undefined, clear: () => undefined }
  );
  const act = (action: WorkshopFileEditAction, requestId: string, roomRevision = session.readRoomRevision()) => handler.handleAction({
    type: MessageType.WORKSHOP_FILE_EDIT_ACTION,
    source: 'webview.workshop',
    payload: { requestId, roomRevision, turnId: turn.id, index: 0, action },
    timestamp: 0
  } as never);
  const card = () => session.readRoomLedger().find((each) => each.id === turn.id)?.fileEditProposals?.[0];
  const results = () => posted.filter((each) => each.type === MessageType.WORKSHOP_FILE_EDIT_RESULT).map((each) => each.payload as WorkshopFileEditResultPayload);
  const savedCard = async (where: 'current' | 'named' = 'current') => {
    const saved = where === 'current' ? await store.readCurrent() : await store.readNamed('alice');
    return saved?.workshop.turns.find((each) => each.id === turn.id)?.fileEditProposals?.[0];
  };
  return { ...coordinated, documents, gateway, gate, gates, reached, epoch, handler, act, card, results, savedCard, turn };
}

describe('whole-note rewrite headroom', () => {
  const { frameCharacters, rewritePromptCharacters, rewriteCharacters } = PROMPT_BUDGETS.workshopFileEdits;
  it.each([frameCharacters, frameCharacters + 1, rewritePromptCharacters, rewriteCharacters])('preserves all %i characters through review, save and Apply', async length => {
    const replacement = 'a'.repeat(length - 4) + ' END';
    const frame = fileEditFrame({ why: 'w'.repeat(200), body: [`<rewrite>${replacement}</rewrite>`] });
    const fixture = await harness({ frame, named: true });
    expect((await fixture.savedCard('named'))?.operations).toEqual([{ op: 'rewrite', text: replacement }]);
    await fixture.act('apply', 'r1');
    expect(fixture.card()?.state).toBe('applied');
    expect(fixture.documents.text).toBe(`---\ntitle: Alice\n---\n\n${replacement}\n`);
  });
});

describe('quotes copied from resource.read', () => {
  const frame = fileEditFrame({ body: [
    '<find>**Coat &amp; hat:** red</find><replace-with>**Coat &amp; hat:** blue</replace-with>',
    '<find>Alice is seven.</find><replace-with>Alice is ten.</replace-with>'
  ] });

  it('shows, saves and applies the same unescaped text alongside the other replacements', async () => {
    const fixture = await harness({ frame, text: '**Coat & hat:** red\nAlice is seven.' });
    expect(fixture.card()?.operations[0]).toEqual({ op: 'replace', find: '**Coat & hat:** red', with: '**Coat & hat:** blue' });
    expect((await fixture.savedCard())?.operations).toEqual(fixture.card()?.operations);
    await fixture.act('apply', 'r1');
    expect(fixture.documents.text).toBe('**Coat & hat:** blue\nAlice is ten.');
  });

  it('preserves an exact literal entity when both forms exist', async () => {
    const fixture = await harness({ frame, text: '**Coat &amp; hat:** red\n**Coat & hat:** red\nAlice is seven.' });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.text).toBe('**Coat &amp; hat:** blue\n**Coat & hat:** red\nAlice is ten.');
  });

  const multiline = fileEditFrame({ body: ['<find>Coat &amp; hat\nRed</find><replace-with>Coat &amp; hat\nBlue</replace-with>'] });
  const literal = 'Coat &amp; hat\r\nRed';
  const decoded = 'Coat & hat\r\nRed';

  it('saves and reopens a decoded LF quote, then applies it with CRLF', async () => {
    const fixture = await harness({ frame: multiline, text: decoded, named: true });
    const operations = [{ op: 'replace', find: 'Coat & hat\nRed', with: 'Coat & hat\nBlue' }];
    expect((await fixture.savedCard('named'))?.operations).toEqual(operations);
    expect(fixture.card()?.operations).toEqual(operations);
    await fixture.act('apply', 'r1');
    expect(fixture.card()?.state).toBe('applied');
    expect(fixture.documents.text).toBe('Coat & hat\r\nBlue');
  });

  it('prefers a multiline literal over the unique decoded quote on CRLF', async () => {
    const fixture = await harness({ frame: multiline, text: [literal, decoded].join('\r\n') });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.text).toBe(`Coat &amp; hat\r\nBlue\r\n${decoded}`);
  });

  const ambiguous = [{ form: 'literal', lines: [literal, literal, decoded] }, { form: 'decoded', lines: [decoded, decoded] }];
  it.each(ambiguous)('keeps an ambiguous $form CRLF quote stale', async ({ lines }) => {
    const fixture = await harness({ frame: multiline, text: lines.join('\r\n') });
    expect(fixture.card()?.operations[0]).toMatchObject({ find: 'Coat &amp; hat\nRed' });
    await fixture.act('apply', 'r1');
    expect(fixture.card()?.state).toBe('stale');
    expect(fixture.documents.applyCalls).toHaveLength(0);
  });

  const example = 'Tea & cake (HTML: Tea &amp; cake)';
  it.each([
    ['Tea &amp; cake', 'Tea &amp;amp; cake', 'Tea &amp;amp; cake &lt;today&gt;. Write &amp; here.', 'Tea &amp; cake &lt;today&gt;. Write &amp; here.'],
    ['Tea & cake', 'Tea &amp; cake', example, example]
  ])('preserves new literals beside %s through save, reopen and Apply', async (text, find, proposed, expected) => {
    const escaped = fileEditFrame({ body: [`<find>${find}</find><replace-with>${proposed}</replace-with>`] });
    const fixture = await harness({ frame: escaped, text, named: true });
    const operations = [{ op: 'replace', find: text, with: expected }];
    expect((await fixture.savedCard('named'))?.operations).toEqual(operations);
    expect(fixture.card()?.operations).toEqual(operations);
    await fixture.act('apply', 'r1');
    expect(fixture.documents.text).toBe(expected);
  });

  it('leaves the whole card unapplied when the decoded quote is ambiguous', async () => {
    const fixture = await harness({ frame, text: '**Coat & hat:** red\n**Coat & hat:** red\nAlice is seven.' });
    await fixture.act('apply', 'r1');
    expect(fixture.card()?.state).toBe('stale');
    expect(fixture.documents.applyCalls).toHaveLength(0);
  });
});

describe('Apply lands at most once (F-04)', () => {
  it('double Apply, with the same and with different request ids: one write, one outcome for each', async () => {
    const fixture = await harness({ pause: 'catalog' });
    const first = fixture.act('apply', 'r1');
    const again = fixture.act('apply', 'r1');
    const other = fixture.act('apply', 'r2');
    await fixture.reached.catalog.promise;
    fixture.gates.catalog.resolve();
    await Promise.all([first, again, other]);

    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.documents.text).toBe(NOTE_TEXT.replace('Alice is seven', 'Alice is ten'));
    expect(fixture.results().map(({ requestId, state }) => [requestId, state])).toEqual([['r1', 'applied'], ['r1', 'applied'], ['r2', 'applied']]);
    expect(fixture.card()).toMatchObject({ state: 'applied', outcomes: ['landed'] });
  });

  it('Apply racing Decline: Decline is held while the Apply runs; the Apply lands once', async () => {
    const fixture = await harness({ pause: 'open' });
    const applying = fixture.act('apply', 'r1');
    await fixture.reached.open.promise;
    await fixture.act('decline', 'r2');
    fixture.gates.open.resolve();
    await applying;
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.card()?.state).toBe('applied');
    expect(fixture.results()[0]).toMatchObject({ requestId: 'r2', answer: 'held', state: 'applying' });
  });

  it('the durable checkpoint: while the write is out, current.json holds the card applying (control for the refusals below)', async () => {
    const fixture = await harness({ pause: 'open' });
    const applying = fixture.act('apply', 'r1');
    await fixture.reached.open.promise;
    expect(await fixture.savedCard()).toMatchObject({ state: 'applying' });
    fixture.gates.open.resolve();
    await applying;
    await fixture.coordinator.flush();
    expect(await fixture.savedCard()).toMatchObject({ state: 'applied' });
  });

  it('a named room: the named file and current.json both hold applying before the write', async () => {
    const fixture = await harness({ named: true, pause: 'open' });
    const applying = fixture.act('apply', 'r1');
    await fixture.reached.open.promise;
    expect(await fixture.savedCard('named')).toMatchObject({ state: 'applying' });
    expect(await fixture.savedCard('current')).toMatchObject({ state: 'applying' });
    fixture.gates.open.resolve();
    await applying;
    expect(fixture.documents.applyCalls).toHaveLength(1);
  });

  it.each<[string, (fixture: Awaited<ReturnType<typeof harness>>) => void, string]>([
    ['current.json fails to write', ({ store }) => { jest.spyOn(store, 'writeCurrent').mockRejectedValueOnce(new Error('EIO')); }, 'checkpoint-failed'],
    ['a reply is running (autosave defers capture)', ({ session }) => { session.beginPersonaMessage('run-1', 'Another question.', []); }, 'run-active']
  ])('a checkpoint that fails or defers (%s) writes nothing; the card is pending', async (_label, arrange, reason) => {
    const fixture = await harness();
    arrange(fixture);
    await fixture.act('apply', 'r1');
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.documents.opened).toEqual([]);
    expect(fixture.card()?.state).toBe('pending');
    expect(fixture.results()[0]).toMatchObject({ answer: 'refused', state: 'pending', reason });
  });

  it('a named room whose current.json mirror fails writes nothing', async () => {
    const fixture = await harness({ named: true });
    jest.spyOn(fixture.store, 'writeCurrent').mockRejectedValueOnce(new Error('EIO'));
    await fixture.act('apply', 'r1');
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.results()[0]).toMatchObject({ answer: 'refused', reason: 'mirror-failed' });
  });

  it.each(['catalog', 'open'] as const)('the room replaced while the gateway\'s %s is paused: no write, the outcome dropped', async (pause) => {
    const fixture = await harness({ pause });
    const applying = fixture.act('apply', 'r1');
    await fixture.reached[pause].promise;
    await fixture.coordinator.resetSession({ start: 'empty' });
    fixture.gates[pause].resolve();
    await applying;
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.documents.text).toBe(NOTE_TEXT);
    expect(fixture.results()[0]).toMatchObject({ answer: 'room-changed' });
  });

  it('the room replaced while the checkpoint is paused: no write', async () => {
    const fixture = await harness();
    const held = deferred();
    const reached = deferred();
    const write = fixture.store.writeCurrent.bind(fixture.store);
    jest.spyOn(fixture.store, 'writeCurrent').mockImplementationOnce(async (...args) => {
      reached.resolve();
      await held.promise;
      return write(...args);
    });
    const applying = fixture.act('apply', 'r1');
    await reached.promise;
    // A replacement is ordered behind the checkpoint, so it lands as the checkpoint settles; the generation it mints refuses the write.
    const replacing = fixture.coordinator.resetSession({ start: 'empty' });
    held.resolve();
    await Promise.all([applying, replacing]);
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.results()[0]).toMatchObject({ answer: 'room-changed' });
  });

  it('the generation moved inside the checkpoint: the checkpoint refuses, and the document is never opened', async () => {
    const fixture = await harness();
    const saved = fixture.session.exportCommittedState();
    const write = fixture.store.writeCurrent.bind(fixture.store);
    jest.spyOn(fixture.store, 'writeCurrent').mockImplementationOnce(async (...args) => {
      // The same session installed again under the write: same ids, a new generation.
      fixture.session.hydrateCommittedState(saved, {}, fixture.session.getConversationBehavior());
      return write(...args);
    });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.opened).toEqual([]);
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.results()[0]).toMatchObject({ answer: 'room-changed' });
  });

  it('the same session reopened while an old action is paused: zero writes, and the reopened card reads unknown with no Apply', async () => {
    const fixture = await harness({ named: true, pause: 'open' });
    const applying = fixture.act('apply', 'r1');
    await fixture.reached.open.promise;
    // The named file holds `applying` (the durable checkpoint). Reopen it: same session, same turn and card ids, a new generation.
    await fixture.coordinator.openNamed('alice');
    fixture.gates.open.resolve();
    await applying;

    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.results()[0]).toMatchObject({ requestId: 'r1', answer: 'room-changed' });
    expect(fixture.card()).toMatchObject({ state: 'unknown', reason: 'applying-on-reopen' });
    await fixture.act('apply', 'r2');
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.results()[1]).toMatchObject({ answer: 'replayed', state: 'unknown' });
  });

  it('retry authority lost: the setting turned off between the first attempt and its retry makes no second attempt', async () => {
    const quote = 'Alice is seven.';
    const fixture = await harness({
      host: (edits, review, document) => {
        fixture.gate.mode = 'off';
        return writerTypes([{ offset: document.text.length, length: 0, text: 'More.\n' }])(edits, review, document);
      }
    });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.documents.text).toContain(quote);
    // Lost at the boundary before the retry: nothing landed, so the card is pending again.
    expect(fixture.card()?.state).toBe('pending');
  });

  it('control: with authority held, the retry lands', async () => {
    const fixture = await harness({ host: firstThen(writerTypes([{ offset: NOTE_TEXT.length, length: 0, text: 'More.\n' }]), applyAll) });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.applyCalls).toHaveLength(2);
    expect(fixture.card()?.state).toBe('applied');
  });

  it('a review with an entry unticked: partial, by operation, with a record for what landed', async () => {
    const fixture = await harness({ frame: REPLACE_AND_APPEND, host: applyTicked((edit) => edit.newText.includes('ten')) });
    await fixture.act('review', 'r1');
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.card()).toMatchObject({
      state: 'partial',
      outcomes: ['landed', 'not-applied'],
      landed: [{ operation: 0, before: 'Alice is seven.', after: 'Alice is ten.', versionAfter: 2 }]
    });
  });

  it('the document closed during review: unknown, with no Apply offered again', async () => {
    const fixture = await harness({ host: (_edits, _review, document) => { document.close(); return { kind: 'submitted' }; } });
    await fixture.act('review', 'r1');
    expect(fixture.card()).toMatchObject({ state: 'unknown', outcomes: ['unknown'] });
    await fixture.act('apply', 'r2');
    expect(fixture.documents.applyCalls).toHaveLength(1);
  });

  it('a card saved applying and reopened reads unknown, with no Apply', async () => {
    const fixture = await harness({ named: true, pause: 'open' });
    const applying = fixture.act('apply', 'r1');
    await fixture.reached.open.promise;
    const saved = await fixture.store.readNamed('alice');
    fixture.gates.open.resolve();
    await applying;

    const reopened = setupCoordinator();
    await reopened.store.saveNamed(saved!);
    await reopened.coordinator.initialize();
    await reopened.coordinator.openNamed('alice');
    const card = reopened.session.readRoomLedger().find((each) => each.id === fixture.turn.id)?.fileEditProposals?.[0];
    expect(card).toMatchObject({ state: 'unknown', reason: 'applying-on-reopen', outcomes: ['unknown'] });
  });
});

describe('a transient refusal returns the card to pending; a possible landing never does (D8, amended 2026-11-06)', () => {
  it('the catalog unreadable at Apply: pending with its reason, saved pending, then a second Apply lands once', async () => {
    const fixture = await harness({ catalogFailures: 1 });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.applyCalls).toEqual([]);
    expect(fixture.card()?.state).toBe('pending');
    expect(fixture.results()[0]).toMatchObject({ answer: 'settled', state: 'pending', reason: 'catalog-unreadable' });
    // The durable `applying` is replaced by the next flush.
    await fixture.coordinator.flush();
    expect((await fixture.savedCard())?.state).toBe('pending');

    await fixture.act('apply', 'r2');
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.card()).toMatchObject({ state: 'applied', outcomes: ['landed'] });
    expect(fixture.documents.text.match(/Alice is ten\./g)).toHaveLength(1);
  });

  it('an exception after applyEdits: unknown, with no Apply, through save and reopen', async () => {
    const fixture = await harness({
      host: (edits, _review, document) => {
        document.edit(edits.map((edit) => ({ offset: edit.start, length: edit.end - edit.start, text: edit.newText })));
        throw new Error('the editor fell over after writing');
      }
    });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.card()).toMatchObject({ state: 'unknown', reason: 'outcome-unknown', outcomes: ['unknown'] });
    await fixture.act('apply', 'r2');
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.results()[1]).toMatchObject({ answer: 'replayed', state: 'unknown' });

    await fixture.coordinator.flush();
    const saved = await fixture.store.readCurrent();
    const reopened = setupCoordinator();
    await reopened.store.writeCurrent(saved!);
    await reopened.coordinator.initialize();
    const card = reopened.session.readRoomLedger().find((each) => each.id === fixture.turn.id)?.fileEditProposals?.[0];
    expect(card).toMatchObject({ state: 'unknown', reason: 'outcome-unknown', outcomes: ['unknown'] });
  });
});

describe('a reveal failure after a settled landing (PR #236 N-01)', () => {
  it('the card stays applied with what landed, offers no Apply, and is still applied after save and reopen', async () => {
    const fixture = await harness();
    jest.spyOn(fixture.documents, 'reveal').mockRejectedValueOnce(new Error('the tab could not open'));
    await fixture.act('apply', 'r1');
    expect(fixture.card()).toMatchObject({ state: 'applied', outcomes: ['landed'], landed: [{ operation: 0, after: 'Alice is ten' }] });
    await fixture.act('apply', 'r2');
    expect(fixture.documents.applyCalls).toHaveLength(1);
    expect(fixture.results()[1]).toMatchObject({ answer: 'replayed', state: 'applied' });

    await fixture.coordinator.flush();
    const reopened = setupCoordinator();
    await reopened.store.writeCurrent((await fixture.store.readCurrent())!);
    await reopened.coordinator.initialize();
    expect(reopened.session.readRoomLedger().find((each) => each.id === fixture.turn.id)?.fileEditProposals?.[0])
      .toMatchObject({ state: 'applied', outcomes: ['landed'] });
  });
});

describe('the combined integration gate: one Apply round trip', () => {
  it('stage, reply, Apply: the card is applied with what landed, and survives save and reopen', async () => {
    const fixture = await harness({ frame: REPLACE_AND_APPEND });
    await fixture.act('apply', 'r1');
    expect(fixture.documents.text).toBe('---\ntitle: Alice\n---\n\nAlice is ten.\n\nShe follows the White Rabbit.\n\nShe is late.\n');
    const landed = {
      state: 'applied',
      outcomes: ['landed', 'landed'],
      landed: [
        { operation: 0, before: 'Alice is seven.', after: 'Alice is ten.', contextBefore: '---\ntitle: Alice\n---\n\n', contextAfter: '\n\nShe follows the White Rabbit.\n\nShe is late.\n', versionAfter: 2 },
        { operation: 1, before: '', after: '\n\nShe is late.', contextBefore: expect.stringMatching(/White Rabbit\.$/), contextAfter: '\n', versionAfter: 2 }
      ]
    };
    expect(fixture.card()).toMatchObject(landed);
    expect(fixture.documents.revealed).toHaveLength(1);

    await fixture.coordinator.flush();
    const saved = await fixture.store.readCurrent();
    const reopened = setupCoordinator();
    await reopened.store.writeCurrent(saved!);
    await reopened.coordinator.initialize();
    const card = reopened.session.readRoomLedger().find((each) => each.id === fixture.turn.id)?.fileEditProposals?.[0];
    expect(card).toMatchObject(landed);
    expect(card?.target?.documentUri).toBe(uriOf(NOTE));
  });
});
