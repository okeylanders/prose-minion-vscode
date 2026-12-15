/** Real processes load the app adapter's Node-API binding. No renderer or fake lease supplies exclusion. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { randomUUID } from 'node:crypto';
import {
  FileType, type FileSystem, WORKSHOP_NO_ROOM_SEED, WorkshopSessionPersistenceCoordinator,
  WorkshopSessionService, WorkshopSessionStore, WorkshopSessionTimeService
} from '@prose-minion/core';
import { openPrimaryRollingGuard } from '../../../platform/vscode/primaryRollingGuard';

// The host barrel also loads the ESM dictionary scheduler, unused by these local sessions.
jest.mock('p-limit', () => () => (work: () => unknown) => work());

const adapter = require.resolve('../../../platform/vscode/primaryRollingGuard');
const writer = `
  const fs = require('node:fs');
  const path = require('node:path');
  const ts = require('typescript');
  const [adapter,file,token,mode] = process.argv.slice(1);
  require.extensions['.ts'] = (mod, name) => mod._compile(ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText, name);
  const guard = require(adapter).openPrimaryRollingGuard(file, () => true);
  const staged = path.join(path.dirname(file), '.current.json.lock.staged-' + token);
  fs.mkdirSync(path.join(staged, token), {recursive:true});
  fs.writeFileSync(path.join(staged, 'owner-' + token + '.json'), JSON.stringify({token, at:0, guard:guard.protocol}));
  guard.install(staged,token);
  const old = guard.publisher(token);
  const tmp = file + '.tmp-' + token;
  if (mode === 'first') {
    const source = file + '.tmp-' + require('node:crypto').randomUUID();
    fs.writeFileSync(source, fs.readFileSync(file + '.input'));
    const link = fs.linkSync;
    fs.linkSync = (from, to) => {
      link(from, to);
      if (to === file) { process.exit(73); }
    };
    old.create(source).then(() => process.exit(71), () => process.exit(72));
  } else {
    fs.writeFileSync(tmp,'unfinished');
  }
  fs.readFileSync(path.join(path.dirname(file), '.current.json.guard'));
  process.send('acquired');
  process.on('message', async cmd => {
    if (cmd === 'yield') { guard.close(); process.send('released'); }
    if (cmd === 'resume') {
      const next = require(adapter).openPrimaryRollingGuard(file, () => true);
      try { await next.publisher(token).replace(tmp); process.send('published'); }
      catch { process.send('fenced'); } finally { next.close(); }
    }
  });
`;
function launch(file: string, token: string, mode = 'write') {
  return spawn(process.execPath, ['-e', writer, adapter, file, token, mode], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
}

describe('primary rolling guard (Tabs D9a)', () => {
  let root: string;
  let file: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'rolling-guard-'));
    const folder = path.join(root, 'prose-minion', 'sessions');
    fs.mkdirSync(folder, { recursive: true });
    file = path.join(folder, 'current.json');
    fs.writeFileSync(file, 'prior');
  });
  afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

  function harness() {
    let workspace = root;
    let now = Date.now();
    const clock = () => new Date(now);
    const typeOf = (entry: { isDirectory(): boolean }) => entry.isDirectory() ? FileType.Directory : FileType.File;
    const disk: FileSystem = {
      tryPrimaryRollingGuard: target => openPrimaryRollingGuard(target, () => workspace === root),
      readFile: file => fs.promises.readFile(file),
      writeFile: async (file, data) => { await fs.promises.mkdir(path.dirname(file), { recursive: true }); await fs.promises.writeFile(file, data); },
      createDirectory: async folder => { await fs.promises.mkdir(folder, { recursive: true }); },
      readDirectory: async folder => (await fs.promises.readdir(folder, { withFileTypes: true })).map(entry => [entry.name, typeOf(entry)]),
      stat: async file => { const stat = await fs.promises.stat(file); return { type: typeOf(stat), size: stat.size, ctime: stat.ctimeMs, mtime: stat.mtimeMs }; },
      rename: async (from, to, options) => {
        if (!options?.overwrite && await fs.promises.lstat(to).then(() => true, () => false)) {throw new Error('EEXIST');}
        await fs.promises.rename(from, to);
      },
      delete: async (file, options) => {
        if (options?.recursive) {await fs.promises.rm(file, { recursive: true });}
        else if ((await fs.promises.stat(file)).isDirectory()) {await fs.promises.rmdir(file);}
        else {await fs.promises.unlink(file);}
      }
    };

    const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
    function restart() {
      const store = new WorkshopSessionStore(disk, {
        workspaceFolders: () => [{ path: workspace, name: 'Book' }], extensionPath: '/extension',
        asRelativePath: value => value, findFiles: async () => []
      }, log, clock);
      const session = new WorkshopSessionService(() => now);
      type Inputs = ConstructorParameters<typeof WorkshopSessionPersistenceCoordinator>;
      const coordinator = new WorkshopSessionPersistenceCoordinator(
        session, {} as Inputs[1], {
          getWriterProfile: jest.fn(), adoptInstalledPrompts: jest.fn(), installedPromptsMark: jest.fn()
        } as unknown as Inputs[2], new WorkshopSessionTimeService({ now: clock, timezone: 'UTC' }),
        store, WORKSHOP_NO_ROOM_SEED, log, { now: clock }
      );
      type Status = Parameters<Parameters<typeof coordinator.addSessionSaveStatusListener>[0]>[0];
      const changes: Status[] = [];
      coordinator.addSessionSaveStatusListener(event => changes.push(event));
      const edit = async (text: string) => {
        session.setExcerpt({ text, source: { kind: 'manual' } });
        coordinator.markDirty('excerpt');
        await coordinator.flush();
      };
      const latest = () => changes[changes.length - 1];
      return { store, coordinator, session, changes, latest, edit };
    }
    return { disk, log, restart, expire: () => { now += 301_000; }, move: () => { workspace += '-moved'; } };
  }

  const lock = () => path.join(path.dirname(file), '.current.json.lock');
  const copies = () => fs.readdirSync(path.dirname(file)).filter(name => /^current-[a-f0-9-]+\.json$/.test(name));
  const crash = async () => {
    const token = randomUUID();
    const child = launch(file, token);
    const exit = once(child, 'exit');
    try { expect((await once(child, 'message'))[0]).toBe('acquired'); }
    finally { child.kill('SIGKILL'); await exit; }
    return token;
  };
  const damage = (target: string) => {
    const partial = JSON.parse(fs.readFileSync(target, 'utf8'));
    partial.workshop.bookmarks = [{ id: 'bookmark-4-2003', turnId: 'turn-99-assistant-9', createdAt: 2_003 }];
    fs.writeFileSync(target, JSON.stringify(partial));
  };
  const prepare = async (partial = false) => {
    fs.unlinkSync(file);
    const host = harness();
    const original = host.restart();
    await original.coordinator.initialize();
    await original.edit('Before the crash.');
    expect(original.latest()).toMatchObject({ status: 'saved' });
    if (partial) { damage(file); }
    const prior = fs.readFileSync(file);
    const token = await crash();
    const room = host.restart();
    expect(await room.coordinator.initialize()).toMatchObject({ restored: true });
    await room.edit('My newer work.');
    const offer = room.latest().rollingRecovery;
    expect(offer).toMatchObject({ copyOnly: false });
    const confirm = () => room.coordinator.recoverPrimaryRolling(offer!, () => false);
    return { ...host, ...room, prior, token, offer: offer!, confirm };
  };

  const firstSave = async () => {
    fs.unlinkSync(file);
    const host = harness();
    const room = host.restart();
    await room.coordinator.initialize();
    await room.edit('The first checkpoint.');
    const prior = fs.readFileSync(file);
    fs.renameSync(file, file + '.input');
    const token = randomUUID();
    const child = launch(file, token, 'first');
    expect((await once(child, 'exit'))[0]).toBe(73);
    const stage = file + '.tmp-' + token;
    expect(fs.statSync(file).nlink).toBe(2);
    expect(fs.readFileSync(stage)).toEqual(prior);
    const reopened = host.restart();
    await reopened.coordinator.initialize();
    await reopened.edit('My work after reload.');
    const offer = reopened.latest().rollingRecovery!;
    expect(offer).toMatchObject({ copyOnly: false });
    const confirm = () => reopened.coordinator.recoverPrimaryRolling(offer, () => false);
    return { ...host, ...reopened, prior, stage, confirm };
  };

  it('recovers a process killed inside the first create only after confirmation and preserves the stage', async () => {
    const { prior, stage, confirm } = await firstSave();
    expect(copies()).toEqual([]);
    expect(fs.statSync(file).nlink).toBe(2);
    expect(fs.existsSync(lock())).toBe(true);
    await expect(confirm()).resolves.toContain('resumed');
    expect(fs.existsSync(lock())).toBe(false);
    expect(fs.statSync(stage).nlink).toBe(1);
    expect(fs.readFileSync(stage)).toEqual(prior);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).workshop.excerpt.text).toBe('My work after reload.');
    expect(copies()).toHaveLength(1);
  });

  it('keeps both originals after a second interruption and requires fresh confirmation to finish', async () => {
    const { prior, stage, confirm, restart } = await firstSave();
    const rename = fs.renameSync;
    const stop = jest.spyOn(require('node:fs'), 'renameSync').mockImplementation((from, to) => {
      if (from === lock()) { throw new Error('retirement interrupted'); }
      return rename(from as string, to as string);
    });
    try { await expect(confirm()).rejects.toThrow(); } finally { stop.mockRestore(); }
    for (const target of [stage, file]) {
      expect(fs.readFileSync(target)).toEqual(prior);
      expect(fs.statSync(target).nlink).toBe(1);
    }
    expect(fs.existsSync(lock())).toBe(true);
    await expect(confirm()).rejects.toThrow();
    const room = restart();
    await room.coordinator.initialize();
    await room.edit('The next edit.');
    expect(fs.existsSync(lock())).toBe(true);
    await room.coordinator.recoverPrimaryRolling(room.latest().rollingRecovery!, () => false);
    expect(fs.readFileSync(stage)).toEqual(prior);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).workshop.excerpt.text).toBe('The next edit.');
  });

  it.each(['unrelated', 'third link'])('requires copy-only recovery for an ambiguous link (%s)', async kind => {
    const { stage, prior, edit, latest, coordinator, confirm } = await firstSave();
    const foreign = file + '.tmp-' + randomUUID();
    if (kind === 'unrelated') { fs.renameSync(stage, foreign); }
    else { fs.linkSync(stage, foreign); }
    await expect(confirm()).rejects.toThrow();
    await edit('After the foreign link.');
    expect(latest().rollingRecovery).toMatchObject({ copyOnly: true });
    await coordinator.recoverPrimaryRolling(latest().rollingRecovery!, () => false);
    expect(fs.existsSync(lock())).toBe(true);
    expect(fs.readFileSync(file)).toEqual(prior);
    expect(fs.readFileSync(foreign)).toEqual(prior);
  });

  it('recovers after process death, protects both cuts, retries and reloads the next autosave', async () => {
    const { token, prior, confirm, restart, edit, latest, store } = await prepare();
    expect(fs.readFileSync(file)).toEqual(prior);
    expect(copies()).toEqual([]);
    const result = await Promise.allSettled([confirm(), confirm()]);
    expect(result.map(entry => entry.status)).toEqual(['fulfilled', 'rejected']);
    expect(latest()).toMatchObject({ status: 'saved' });
    expect(fs.existsSync(lock())).toBe(false);
    expect(fs.readFileSync(file + '.tmp-' + token, 'utf8')).toBe('unfinished');
    expect(copies()).toHaveLength(1);
    const checkpoint = JSON.parse(fs.readFileSync(file, 'utf8'));
    const copy = JSON.parse(fs.readFileSync(path.join(path.dirname(file), copies()[0]), 'utf8'));
    expect(checkpoint.workshop.excerpt.text).toBe('My newer work.');
    expect(copy.workshop.excerpt.text).toBe('Before the crash.');
    expect(copy.sessionId).not.toBe(checkpoint.sessionId);
    expect(await store.forRoom(copies()[0].slice(8, -5)).readCurrent()).toMatchObject({ sessionId: copy.sessionId });
    await edit('The next autosave.');
    const reopened = restart();
    await reopened.coordinator.initialize();
    expect(reopened.session.getExcerpt()?.text).toBe('The next autosave.');
  });

  it.each(['owner', 'bytes', 'private directory', 'busy', 'root', 'expiry', 'new edit', 'local copy'])(
    'refuses a stale confirmation after a change to %s', async change => {
      const host = await prepare();
      const { token, prior, confirm, coordinator, offer } = host;
      await expect(coordinator.recoverPrimaryRolling(offer, () => true)).rejects.toThrow(/Wait/);
      await expect(coordinator.recoverPrimaryRolling({ ...offer, roomRevision: offer.roomRevision + 1 }, () => false))
        .rejects.toThrow(/changed/);
      const marker = path.join(lock(), 'owner-' + token + '.json');
      const held = change === 'busy' ? take() : undefined;
      if (change === 'owner') { fs.appendFileSync(marker, ' '); }
      if (change === 'bytes') { fs.appendFileSync(file, ' '); }
      if (change === 'private directory') { fs.writeFileSync(path.join(lock(), token, 'foreign'), 'work'); }
      if (change === 'root') { host.move(); }
      if (change === 'expiry') { host.expire(); }
      if (change === 'new edit') { await host.edit('An even later edit.'); }
      if (change === 'local copy') {
        const name = fs.readdirSync(path.dirname(file)).find(name =>
          !name.startsWith('current') && !name.startsWith('.') && name.endsWith('.json') && !name.endsWith('.summary.json'));
        fs.unlinkSync(path.join(path.dirname(file), name!));
      }
      try { await expect(confirm()).rejects.toThrow(); } finally { held?.close(); }
      expect(fs.existsSync(marker)).toBe(true);
      expect(fs.readFileSync(file)).toEqual(change === 'bytes' ? Buffer.concat([prior, Buffer.from(' ')]) : prior);
      expect(coordinator.hasPendingWrite()).toBe(true);
    }
  );

  it.each(['undecodable', 'partially recovered'])('protects an %s original during ordinary autosave', async kind => {
    fs.unlinkSync(file);
    const { restart } = harness();
    const room = restart();
    await room.coordinator.initialize();
    await room.edit('Original checkpoint.');
    const valid = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (kind === 'undecodable') { fs.writeFileSync(file, '{'); }
    else { damage(file); }
    const prior = fs.readFileSync(file);
    const next = restart();
    if (kind === 'undecodable') { await expect(next.store.readCurrent()).rejects.toThrow(); }
    else { expect(await next.store.readCurrent()).toMatchObject({ sessionId: valid.sessionId }); }
    await expect(next.store.writeCurrent(valid)).rejects.toThrow();
    expect(fs.readFileSync(file)).toEqual(prior);
  });

  it.each(['checkpoint', 'live copy', 'previous copy'])(
    'keeps the original claim and bytes if decoding the %s discards work', async target => {
      const { prior, confirm, coordinator, disk } = await prepare(target === 'checkpoint');
      let damagedCopy: { path: string; bytes: Buffer } | undefined;
      if (target === 'live copy') {
        const name = fs.readdirSync(path.dirname(file)).find(name =>
          !name.startsWith('current') && !name.startsWith('.') && name.endsWith('.json') && !name.endsWith('.summary.json'));
        const copy = path.join(path.dirname(file), name!);
        damage(copy);
        damagedCopy = { path: copy, bytes: fs.readFileSync(copy) };
      }
      if (target === 'previous copy') {
        const rename = disk.rename.bind(disk);
        disk.rename = async (from, to, options) => {
          await rename(from, to, options);
          if (copies().includes(path.basename(to))) { damage(to); }
        };
      }
      await expect(confirm()).rejects.toThrow(/verify|previous checkpoint/);
      expect(fs.existsSync(lock())).toBe(true);
      expect(fs.readFileSync(file)).toEqual(prior);
      await coordinator.flush();
      expect(coordinator.hasPendingWrite()).toBe(true);
      expect(fs.readFileSync(file)).toEqual(prior);
      if (damagedCopy) { expect(fs.readFileSync(damagedCopy.path)).toEqual(damagedCopy.bytes); }
    }
  );

  it('rechecks a run that starts after the protected copy is written and before retirement', async () => {
    const { disk, coordinator, offer, prior, confirm } = await prepare();
    const rename = disk.rename.bind(disk);
    let running = false;
    disk.rename = async (from, to, options) => {
      await rename(from, to, options);
      if (copies().includes(path.basename(to))) { running = true; }
    };
    await expect(coordinator.recoverPrimaryRolling(offer, () => running)).rejects.toThrow();
    expect(copies()).toHaveLength(1);
    expect(fs.existsSync(lock())).toBe(true);
    expect(fs.readFileSync(file)).toEqual(prior);
    await expect(confirm()).resolves.toContain('resumed');
    expect(copies()).toHaveLength(1);
  });

  it('keeps the lock after a failed copy and reuses a verified copy on retry', async () => {
    const { disk, confirm, prior } = await prepare();
    const rename = disk.rename.bind(disk);
    let fail = true;
    disk.rename = async (from, to, options) => {
      if (fail && path.basename(to).startsWith('current-')) { throw new Error('volume full'); }
      return rename(from, to, options);
    };
    await expect(confirm()).rejects.toThrow(/copy/);
    expect(copies()).toHaveLength(0);
    expect(fs.readFileSync(file)).toEqual(prior);
    expect(fs.existsSync(lock())).toBe(true);
    fail = false;
    const read = disk.readFile.bind(disk);
    let reject = true;
    disk.readFile = async target => {
      if (reject && path.basename(target).startsWith('current-')) { throw new Error('connection lost'); }
      return read(target);
    };
    await expect(confirm()).rejects.toThrow(/copy/);
    expect(copies()).toHaveLength(1);
    const saved = copies()[0];
    expect(fs.existsSync(lock())).toBe(true);
    reject = false;
    await expect(confirm()).resolves.toContain('resumed');
    expect(copies()).toEqual([saved]);
  });

  it('settles a first save with no checkpoint only after protecting the live changes', async () => {
    fs.unlinkSync(file);
    const { restart } = harness();
    await crash();
    const room = restart();
    await room.coordinator.initialize();
    await room.edit('A first draft.');
    expect(fs.existsSync(file)).toBe(false);
    await room.coordinator.recoverPrimaryRolling(room.latest().rollingRecovery!, () => false);
    expect(copies()).toHaveLength(0);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).workshop.excerpt.text).toBe('A first draft.');
  });

  it('retries a blocked named mirror and preserves the verified named checkpoint', async () => {
    fs.unlinkSync(file);
    const room = harness().restart();
    await room.coordinator.initialize();
    await room.edit('Named once.');
    await crash();
    const named = await room.coordinator.saveNamed('Alice');
    const offer = room.latest().rollingRecovery!;
    expect(offer).toMatchObject({ copyOnly: false });
    await room.coordinator.recoverPrimaryRolling(offer, () => false);
    expect(room.latest()).toMatchObject({ status: 'saved' });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).sessionId).toBe(named.sessionId);
    expect(copies()).toHaveLength(1);
  });

  it.each(['legacy', 'unsupported'])('keeps a copy but leaves the %s writer untouched', async kind => {
    const { disk, prior, token, edit, coordinator, latest } = await prepare();
    const marker = path.join(lock(), 'owner-' + token + '.json');
    if (kind === 'legacy') { fs.writeFileSync(marker, JSON.stringify({ token, at: 0 })); }
    else { disk.tryPrimaryRollingGuard = undefined; }
    const held = fs.readFileSync(marker);
    await edit('One more change.');
    expect(latest().rollingRecovery).toMatchObject({ copyOnly: true });
    await coordinator.recoverPrimaryRolling(latest().rollingRecovery!, () => false);
    expect(copies()).toHaveLength(1);
    expect(fs.readFileSync(file)).toEqual(prior);
    expect(fs.readFileSync(marker)).toEqual(held);
    expect(coordinator.hasPendingWrite()).toBe(true);
    expect(latest().rollingRecovery).toBeUndefined();
  });

  it('reports a retry that failed after settlement without losing either copy', async () => {
    const { disk, confirm, coordinator, latest, prior } = await prepare();
    const write = disk.writeFile.bind(disk);
    disk.writeFile = async (target, bytes) => {
      if (target.startsWith(file + '.tmp-')) { throw new Error('disk full'); }
      await write(target, bytes);
    };
    await expect(confirm()).rejects.toThrow(/still needs attention/);
    expect(fs.existsSync(lock())).toBe(false);
    expect(fs.readFileSync(file)).toEqual(prior);
    expect(copies()).toHaveLength(1);
    expect(latest().status).toBe('error');
    expect(coordinator.hasPendingWrite()).toBe(true);
    disk.writeFile = write;
    await coordinator.flush();
    expect(latest().status).toBe('saved');
  });

  it('uses ordinary first-write autosave when a local volume has no hard links', async () => {
    fs.unlinkSync(file);
    const links = jest.spyOn(require('node:fs'), 'linkSync').mockImplementation(() => {
      throw Object.assign(new Error('Links disabled'), { code: 'ENOTSUP' });
    });
    try {
      const room = harness().restart();
      await room.coordinator.initialize();
      await room.coordinator.flush();
      expect(links).toHaveBeenCalled();
      expect(room.latest()).toMatchObject({ status: 'saved' });
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).schemaVersion).toBe(2);
      expect(fs.readdirSync(path.dirname(file)).some(name => name.includes('.probe-'))).toBe(false);
    } finally { links.mockRestore(); }
  });

  it('keeps ordinary first-write autosave available without native guard support', async () => {
    fs.unlinkSync(file);
    const host = harness();
    host.disk.tryPrimaryRollingGuard = undefined;
    const room = host.restart();
    await room.coordinator.initialize();
    await room.edit('Untouched fallback.');
    expect(room.latest()).toMatchObject({ status: 'saved' });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).workshop.excerpt.text).toBe('Untouched fallback.');
    expect(fs.existsSync(lock())).toBe(false);
  });

  const take = () => {
    const held = openPrimaryRollingGuard(file, () => true);
    if (!held || held === 'busy') { throw new Error('Missing native rolling exclusion'); }
    return held;
  };

  it('excludes a suspended publisher and permits recovery after a crash with the same guard and temporary intact', async () => {
    const token = randomUUID();
    const child = launch(file, token);
    const exit = once(child, 'exit');
    const stable = path.join(path.dirname(file), '.current.json.guard');
    let id: number;
    try {
      expect((await once(child, 'message'))[0]).toBe('acquired');
      id = fs.statSync(stable).ino;
      if (process.platform !== 'win32') { child.kill('SIGSTOP'); }
      expect(openPrimaryRollingGuard(file, () => true)).toBe('busy');
    } finally { child.kill('SIGKILL'); await exit; }
    const guard = take();
    try {
      expect(fs.statSync(stable).ino).toBe(id);
      expect(openPrimaryRollingGuard(file, () => true)).toBe('busy');
      const observed = guard.observe()!;
      expect(observed).toMatchObject({ token, at: 0 });
      guard.retire(observed.identity);
      expect(fs.readFileSync(file, 'utf8')).toBe('prior');
      expect(fs.readFileSync(file + '.tmp-' + token, 'utf8')).toBe('unfinished');
    } finally { guard.close(); }
  });

  it('fences an owner suspended outside the guard and preserves a successor and index', async () => {
    const child = launch(file, randomUUID());
    const exit = once(child, 'exit');
    const index = path.join(path.dirname(file), 'current.summary.json');
    const lock = path.join(path.dirname(file), '.current.json.lock');
    const token = randomUUID();
    try {
      await once(child, 'message');
      child.send('yield');
      await once(child, 'message');
      if (process.platform !== 'win32') { child.kill('SIGSTOP'); }
      const guard = take();
      try {
        const old = guard.observe()!;
        guard.retire(old.identity);
        const staged = lock + '.staged-' + token;
        fs.mkdirSync(path.join(staged, token), { recursive: true });
        fs.writeFileSync(path.join(staged, 'owner-' + token + '.json'), JSON.stringify({ token, at: 1, guard: guard.protocol }));
        guard.install(staged, token);
        const live = guard.publisher(token);
        for (const target of [file, index]) {
          const tmp = target + '.tmp-' + token;
          fs.writeFileSync(tmp, 'successor');
          await (target === file ? live.replace(tmp) : live.replaceIndex!(tmp));
        }
        expect(() => guard.retire(old.identity)).toThrow();
      } finally { guard.close(); }
      if (process.platform !== 'win32') { child.kill('SIGCONT'); }
      child.send('resume');
      expect((await once(child, 'message'))[0]).toBe('fenced');
      expect(fs.readFileSync(file, 'utf8')).toBe('successor');
      expect(fs.readFileSync(index, 'utf8')).toBe('successor');
      expect(fs.existsSync(path.join(lock, token))).toBe(true);
    } finally { child.kill('SIGKILL'); await exit; }
  });
});
