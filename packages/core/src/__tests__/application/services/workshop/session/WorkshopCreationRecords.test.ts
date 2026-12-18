/** Fixtures written by the actual coordinator and store at 5ea1e48c9 before the create alternative. */
import { readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';
import { type WorkshopCreateFileProposal, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR } from '@messages';
import {
  decodeWorkshopPersistedSessionCheckpoint, parseWorkshopPersistedSession
} from '@/application/services/workshop/WorkshopPersistedSession';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { projectWorkshopTranscript } from '@/application/services/workshop/transcript/WorkshopTranscript';
import { renderWorkshopTranscriptMarkdown } from '@/application/services/workshop/export/WorkshopTranscriptMarkdown';
import { renderWorkshopTranscriptJson } from '@/application/services/workshop/export/WorkshopTranscriptJson';
import { renderWorkshopTranscriptHtml } from '@/application/services/workshop/export/WorkshopTranscriptHtml';
import { workshopCheckpointHoldsProjectFile } from '@/application/services/workshop/fileEdits/WorkshopFileEditCheckpoint';
import { setupCoordinator, HARNESS_ROOT } from './WorkshopCoordinatorHarness';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const bytes = (suffix = '') => readFileSync(join(__dirname, '../../../../fixtures/workshop-session-v2-before-creation' + suffix + '.json'));
const original = () => JSON.parse(bytes().toString());
const target = { kind: 'resource', group: 'characters', path: 'characters/Alice.md' } as const;
const body = '# ALICE PRIVATE BODY\r\n';
const attempt = '51a049da-931f-4aca-9aad-83474db9ac59';
const receipt = {
  id: '4f0a2dbc-9aec-4880-b51a-ee566a168027', identity: '1:3:3', parents: ['1:1:1', '1:2:2'], byteLength: Buffer.byteLength(body),
  digest: createHash('sha256').update(body).digest('hex'), retained: 'unproved' as const
};
const pending: WorkshopCreateFileProposal = {
  requested: target, operations: [{ op: 'create', text: body }], why: 'Keep the details about Alice.', state: 'pending',
  creation: { root: '/private', parents: ['1:1:1'], missing: ['characters'] }
};
const creating: WorkshopCreateFileProposal = { ...pending, state: 'creating', creation: { ...pending.creation, attempt } };
const created: WorkshopCreateFileProposal = { ...pending, state: 'created', creation: { ...pending.creation, receipt, retained: 'unproved' } };
const removing: WorkshopCreateFileProposal = { ...created, creation: { ...created.creation, removal: 'removing', attempt } };
const removed: WorkshopCreateFileProposal = { ...created, creation: { ...created.creation, removal: 'removed', attempt } };
const record = (proposal: unknown) => {
  const saved = original();
  const turn = saved.workshop.turns.find((entry: { fileEditProposals?: unknown }) => entry.fileEditProposals);
  turn.fileEditProposals = [proposal];
  return saved;
};

describe('File Edits D19', () => {
  it('reads a named save and its rolling mirror from before creation and saves their cards unchanged', async () => {
    const named = parseWorkshopPersistedSession(original());
    expect(JSON.stringify(named)).toBe(JSON.stringify(original()));
    const { fs, store, coordinator } = setupCoordinator();
    const summary = await store.saveNamed(named);
    const folder = HARNESS_ROOT + '/prose-minion/sessions/';
    await fs.writeFile(folder + summary.fileName, bytes());
    await fs.writeFile(folder + 'current.json', bytes('-rolling'));
    expect((await coordinator.initialize()).restored).toBe(true);
    await coordinator.openNamed(named.sessionId);
    await coordinator.saveNamed(named.title, named.sessionId);
    for (const reopened of [await store.readNamed(named.sessionId), await store.readCurrent()]) {
      expect(reopened?.schemaVersion).toBe(2);
      expect(reopened?.workshop.turns).toEqual(named.workshop.turns);
      expect(JSON.stringify(reopened)).not.toContain('"creation"');
    }
  });
  it('requires the same attempt and body on every durable copy, including current.json after a named write', async () => {
    const { store, coordinator, session } = setupCoordinator();
    const named = parseWorkshopPersistedSession(record(pending));
    await store.saveNamed(named);
    await coordinator.initialize();
    await coordinator.openNamed(named.sessionId);
    const turn = session.readRoomLedger().find(each => each.fileEditProposals)!;
    session.setFileCreationProposal(turn.id, 0, creating);
    const check = (expected: WorkshopCreateFileProposal) => coordinator.checkpointProjectFile(session.readRoomRevision(), turn.id, 0, expected);
    expect(await check({ ...creating, creation: { ...creating.creation, attempt: receipt.id } })).toMatchObject({ ok: false });
    expect(await check(creating)).toEqual({ ok: true });
    for (const saved of [await store.readNamed(named.sessionId), await store.readCurrent()]) {
      expect(workshopCheckpointHoldsProjectFile(saved?.workshop.turns, turn.id, 0, creating)).toBe(true);
      expect(workshopCheckpointHoldsProjectFile(saved?.workshop.turns, turn.id, 0, { ...creating, operations: [{ op: 'create', text: 'Changed.' }] })).toBe(false);
    }
    session.setFileCreationProposal(turn.id, 0, removing);
    expect(await check(removing)).toEqual({ ok: true });
    expect(workshopCheckpointHoldsProjectFile((await store.readCurrent())?.workshop.turns, turn.id, 0, removing)).toBe(true);
  });
  it.each([pending, creating, created, removing, removed, { ...pending, state: 'declined' },
    { ...pending, state: 'refused', reason: 'link' }, { ...pending, state: 'exists' }])('round-trips exact creation %#', card => {
      const value = record(card);
      expect(parseWorkshopPersistedSession(value)).toEqual(value);
    });
  it.each([creating, removing])('preserves in-flight markers on disk and only settles them when reopening %#', card => {
    const saved = record(card);
    const decoded = decodeWorkshopPersistedSessionCheckpoint(saved);
    expect(decoded.normalizations).toEqual([]);
    expect(decoded.session).toEqual(saved);
    const session = new WorkshopSessionService(() => 9000);
    session.hydrateCommittedState(decoded.session.workshop, { host: 'host-conversation' }, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    const reopened = session.readRoomLedger().find(turn => turn.fileEditProposals)!.fileEditProposals![0];
    expect(reopened.creation?.removal ?? reopened.state).toBe('unknown');
    expect(reopened.creation?.retained).toBe('unproved');
    expect(() => parseWorkshopPersistedSession(record(reopened))).not.toThrow();
  });
  it.each([
    { ...pending, class: 'notes' }, { ...pending, landed: [] }, { ...pending, baseline: {} }, { ...pending, intent: 'fixes' },
    { ...pending, requested: { kind: 'excerpt' } }, { ...pending, operations: [{ op: 'create', text: '' }] },
    { ...pending, creation: { ...pending.creation, missing: ['other'] } }, { ...pending, creation: { ...pending.creation, parents: ['a'] } },
    { ...pending, creation: { ...pending.creation, receipt } }, { ...pending, creation: { ...pending.creation, removal: 'removed', attempt } },
    { ...pending, state: 'creating' }, { ...created, state: 'refused', reason: 'link' }, { ...created, creation: { ...created.creation, attempt } },
    { ...created, creation: { ...created.creation, receipt: { ...receipt, digest: 'a'.repeat(64) } } },
    { ...created, creation: { ...created.creation, receipt: { ...receipt, parents: ['1:9:9', '1:2:2'] } } },
    { ...created, creation: { ...created.creation, retained: 'yes' } }, { ...created, reason: 'unbounded' },
    { ...removed, creation: { ...removed.creation, attempt: receipt.id } }
  ])('refuses malformed or mixed records %#', card => {
    expect(() => parseWorkshopPersistedSession(record(card))).toThrow();
  });
  it('holds a new file of exactly the create bound, and refuses one character more', () => {
    const at = (length: number) => record({ ...pending, operations: [{ op: 'create', text: 'a'.repeat(length) }] });
    const { createCharacters } = PROMPT_BUDGETS.workshopFileEdits;
    expect(() => parseWorkshopPersistedSession(at(createCharacters))).not.toThrow();
    expect(() => parseWorkshopPersistedSession(at(createCharacters + 1))).toThrow();
  });
  it.each([renderWorkshopTranscriptJson, renderWorkshopTranscriptHtml, renderWorkshopTranscriptMarkdown])(
    'exports only path, reason and effective state %#', render => {
      const out = render(projectWorkshopTranscript(parseWorkshopPersistedSession(record(removed)).workshop.turns, { title: 'Tea', exportedAt: 0 }));
      for (const display of [target.path, pending.why, 'removed']) { expect(out).toContain(display); }
      for (const secret of ['PRIVATE BODY', '/private', receipt.digest, receipt.id, attempt]) { expect(out).not.toContain(secret); }
    });
});
