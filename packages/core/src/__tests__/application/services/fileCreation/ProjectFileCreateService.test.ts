import { ProjectFileCreateService } from '@/application/services/fileCreation/ProjectFileCreateService';
import type { ProjectFileHost, ProjectFilePress } from '@/application/services/fileCreation/ProjectFileCreate';
import { createFakeSettings } from '../../../mocks/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const proposal = { group: 'characters', path: 'Cast/Alice.md', text: '# Alice\r\n' } as const;
const folders = { parents: ['1:2:3', '1:3:4'], missing: [] };
const stage = { ...proposal, ...folders, root: '/alice' };

function setup() {
  const settings = createFakeSettings();
  const values = new Map<string, string>();
  const memory = {
    get: (key: string) => values.get(key),
    update: jest.fn(async (key: string, value: string | undefined) => {
      if (value === undefined) { values.delete(key); } else { values.set(key, value); }
    })
  };
  const epoch = { current: jest.fn(() => 1) };
  const resolver = { prospective: jest.fn((): { kind: 'matched'; root: string } | { kind: 'ambiguous' } => ({ kind: 'matched', root: '/alice' })) };
  const host: ProjectFileHost = {
    providerLimited: jest.fn(() => false),
    available: jest.fn(() => true),
    inspect: jest.fn(() => ({ kind: 'ready' as const, ...folders })),
    publish: jest.fn((_target, id) => ({ kind: 'created' as const, receipt: { id, parents: folders.parents, identity: '1:4:5', digest: 'a'.repeat(64), byteLength: 9 } })),
    trash: jest.fn(async (_file, _receipt, attempt: string) => ({ kind: 'removed' as const, attempt })),
    open: jest.fn(async () => true),
    reveal: jest.fn(async () => true)
  };
  const press: ProjectFilePress = { current: jest.fn(() => true), checkpoint: jest.fn(async ticket => ticket) };
  const dependencies = { settings, resolver, host, epoch, memory };
  const service = new ProjectFileCreateService(dependencies);
  return { ...dependencies, service, press, values };
}

describe('Project file creation authority', () => {
  it('blocks a disabled provider before resolving a new path or writing a restored proposal', async () => {
    const { service, host, memory, press, resolver } = setup();
    host.providerLimited = () => true;
    const refused = { kind: 'refused', reason: 'provider-limit' };
    expect(service.stage(proposal)).toEqual(refused);
    expect(await service.create(stage, press)).toEqual(refused);
    expect(resolver.prospective).not.toHaveBeenCalled();
    expect(host.inspect).not.toHaveBeenCalled();
    expect(press.checkpoint).not.toHaveBeenCalled();
    expect(memory.update).not.toHaveBeenCalled();
    expect(host.publish).not.toHaveBeenCalled();
  });

  it('rechecks the provider after a durable checkpoint', async () => {
    const { service, host, press } = setup();
    press.checkpoint = async ticket => { host.providerLimited = () => true; return ticket; };
    expect(await service.create(stage, press)).toEqual({ kind: 'refused', reason: 'provider-limit' });
    expect(host.publish).not.toHaveBeenCalled();
  });

  it('requires one root for staging and an existing card, before any write or checkpoint', async () => {
    const { service, press, host, resolver } = setup();
    resolver.prospective.mockReturnValue({ kind: 'ambiguous' });
    expect(service.stage(proposal)).toEqual({ kind: 'refused', reason: 'one-folder' });
    expect(await service.create(stage, press)).toEqual({ kind: 'refused', reason: 'one-folder' });
    expect(host.inspect).not.toHaveBeenCalled();
    expect(press.checkpoint).not.toHaveBeenCalled();
    expect(host.publish).not.toHaveBeenCalled();
  });

  it('stages a complete inert proposal without disk mutation or persistent state', () => {
    const { service, host, memory } = setup();
    expect(service.stage(proposal)).toEqual({ kind: 'staged', file: stage });
    expect(host.publish).not.toHaveBeenCalled();
    expect(memory.update).not.toHaveBeenCalled();
  });

  it.each(['/a.md', './a.md', '../a.md', 'a/../b.md', 'a//b.md', 'a/./b.md', 'a/', '~alice/a.md', 'a\\b.md',
    'C:/b.md', 'file:///a.md', 'A.md:other.md', 'a\u0000b.md', 'a\u0085b.md', 'a\u2028b.md', 'a\u2029b.md',
    ' a.md', 'a.md ', 'a. /x.md', 'con.md', 'NUL/file.md', 'aux.txt', 'com1.md', 'b?.md', 'x\ud800.md'])('refuses a raw path before membership or host access %#', path => {
      const { service, resolver, host } = setup();
      expect(service.stage({ ...proposal, path })).toMatchObject({ kind: 'refused', reason: 'unsafe-path' });
      expect(resolver.prospective).not.toHaveBeenCalled();
      expect(host.inspect).not.toHaveBeenCalled();
    });

  it('refuses mixed, empty and over-budget requests even if passed outside the trailer', () => {
    const { service, host } = setup();
    // A teapot is two UTF-16 code units: the bound counts code units, not characters.
    const teapots = PROMPT_BUDGETS.workshopFileEdits.createCharacters / 2;
    for (const bad of [{ excerpt: true }, { group: 'unknown' }, { path: 'Alice.rtf' }, { path: 'a'.repeat(498) + '.md' },
    { text: '    ' }, { text: '\ud800' }, { text: '🫖'.repeat(teapots + 1) }]) {
      expect(service.stage({ ...proposal, ...bad } as typeof proposal).kind).toBe('refused');
    }
    expect(host.inspect).not.toHaveBeenCalled();
    expect(service.stage({ ...proposal, text: '🫖'.repeat(teapots) }).kind).toBe('staged');
  });

  it('requires a durable acknowledgement of this exact attempt', async () => {
    const { service, host, press } = setup();
    for (const checkpoint of [async () => undefined, async () => { throw Error('Alice'); },
    async () => ({ action: 'create' as const, attempt: 'not-mine' })]) {
      expect(await service.create(stage, { ...press, checkpoint })).toMatchObject({ kind: 'refused', reason: 'checkpoint' });
    }
    expect(host.publish).not.toHaveBeenCalled();
  });

  it.each(['setting', 'epoch', 'generation', 'trust', 'group'])('checks %s again after an await', async fault => {
    const { service, host, press, settings, epoch, resolver } = setup();
    const outcome = await service.create(stage, {
      ...press, checkpoint: async ticket => {
        if (fault === 'setting') { settings.get = (() => 'off') as typeof settings.get; }
        if (fault === 'epoch') { epoch.current.mockReturnValue(2); }
        if (fault === 'generation') { press.current = () => false; }
        if (fault === 'trust') { host.available = () => false; }
        if (fault === 'group') { resolver.prospective.mockReturnValue({ kind: 'matched', root: '/other' }); }
        return ticket;
      }, current: () => press.current()
    });
    expect(outcome.kind).toBe('refused');
    expect(host.publish).not.toHaveBeenCalled();
  });
});

describe('Host proof and attempts', () => {
  it('rejects forged receipts, then retires proof and grants read-only reveal for one attempt', async () => {
    const setupData = setup();
    const { service, host, press } = setupData;
    const created = await service.create(stage, press);
    if (created.kind !== 'created') { throw Error(created.kind); }
    const reopened = new ProjectFileCreateService(setupData);
    const { receipt } = created;
    for (const change of [{ identity: '1:2:5' }, { digest: 'A' }, { parents: ['1:1:1'] }, { retained: 'unproved' as const }]) {
      expect(await reopened.remove(stage, { ...receipt, ...change }, press)).toMatchObject({ kind: 'refused', reason: 'ownership' });
    }
    expect(await service.remove({ ...stage, text: 'Mad Hatter' }, receipt, press)).toMatchObject({ reason: 'ownership' });
    expect(host.trash).not.toHaveBeenCalled();
    const removed = await reopened.remove(stage, receipt, press);
    if (removed.kind !== 'removed') { throw Error(removed.kind); }
    expect(await service.remove(stage, receipt, press)).toMatchObject({ kind: 'refused', reason: 'ownership' });
    expect(host.trash).toHaveBeenCalledTimes(1);
    expect(await service.reveal(stage, receipt, receipt.id, press.current)).toBe(false);
    expect(await service.reveal(stage, receipt, removed.attempt, press.current)).toBe(true);
    expect(host.reveal).toHaveBeenCalledTimes(1);
    expect(host.reveal).toHaveBeenCalledWith(stage, receipt, removed.attempt, expect.any(Function), false, false);
  });

  it('keeps a proved creation when host proof cannot be persisted and denies Remove', async () => {
    const { service, host, memory, press } = setup();
    memory.update.mockRejectedValueOnce(Error('Alice'));
    const created = await service.create(stage, press);
    expect(created).toMatchObject({ kind: 'created', proofUnavailable: true });
    if (created.kind !== 'created') { throw Error(created.kind); }
    expect(await service.remove(stage, created.receipt, press)).toMatchObject({ reason: 'ownership' });
    expect(host.trash).not.toHaveBeenCalled();
  });

  it('keeps a second room out of a pending checkpoint and treats a lost dispatch as unknown', async () => {
    const { service, host, press } = setup();
    host.publish = jest.fn(() => { throw Error('Alice'); });
    const first = service.create(stage, press);
    expect(await service.create(stage, press)).toMatchObject({ kind: 'refused', reason: 'busy' });
    expect(await first).toEqual({ kind: 'unknown', attempt: expect.any(String) });
    expect(host.publish).toHaveBeenCalledTimes(1);
    expect(press.checkpoint).toHaveBeenCalledTimes(1);
  });

  it('refuses removal when authority changes while recording recovery', async () => {
    const { service, host, memory, press, epoch } = setup();
    const created = await service.create(stage, press);
    if (created.kind !== 'created') { throw Error(created.kind); }
    const write = memory.update.getMockImplementation()!;
    memory.update.mockImplementationOnce(async (...args) => { await write(...args); epoch.current.mockReturnValue(2); });
    expect(await service.remove(stage, created.receipt, press)).toMatchObject({ kind: 'refused', reason: 'changed' });
    expect(host.trash).not.toHaveBeenCalled();
  });
});

describe('Removal reservation', () => {
  it('cannot repeat a disputed removal, including through a reopened room', async () => {
    const data = setup();
    const { service, host, press } = data;
    const created = await service.create(stage, press);
    if (created.kind !== 'created') { throw Error(created.kind); }
    host.trash = jest.fn(async (_file, _receipt, attempt: string) => ({ kind: 'unknown' as const, attempt }));
    const outcome = await service.remove(stage, created.receipt, press);
    if (outcome.kind !== 'unknown') { throw Error(outcome.kind); }
    const reopened = new ProjectFileCreateService(data);
    expect(await reopened.reveal(stage, created.receipt, created.receipt.id, press.current)).toBe(false);
    expect(await reopened.reveal({ ...stage, path: 'Cast/Queen.md' }, created.receipt, outcome.attempt, press.current)).toBe(false);
    expect(host.reveal).not.toHaveBeenCalled();
    expect(await reopened.reveal(stage, created.receipt, outcome.attempt, press.current)).toBe(true);
    expect(host.reveal).toHaveBeenCalledWith(stage, created.receipt, outcome.attempt, expect.any(Function), true, false);
    expect(await reopened.remove(stage, created.receipt, press)).toMatchObject({ reason: 'ownership' });
    expect(host.trash).toHaveBeenCalledTimes(1);
  });

  it('a known refusal leaves ownership usable only after a new checkpoint', async () => {
    const { service, host, press } = setup();
    const created = await service.create(stage, press);
    if (created.kind !== 'created') { throw Error(created.kind); }
    host.trash = jest.fn(async () => ({ kind: 'refused' as const, reason: 'dirty' as const }));
    expect((await service.remove(stage, created.receipt, press)).kind).toBe('refused');
    expect(await service.remove(stage, created.receipt, { ...press, checkpoint: async () => undefined })).toMatchObject({ reason: 'checkpoint' });
    expect(host.trash).toHaveBeenCalledTimes(1);
  });
});
