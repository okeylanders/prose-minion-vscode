/** Workshop Tabs D9a. Only this adapter can settle a primary rolling writer. */
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { PrimaryRollingGuard } from '@prose-minion/core';

type Binding = { tryLock(fd: number, offset: number, length: number, exclusive: boolean): void };

/** Static paths let webpack externalize only the six pinned builds. A failed load stays copy-only. */
function binding(): Binding | undefined {
  if (!(Number(process.versions.napi) >= 9)) { return; }
  try {
    switch (process.platform + '-' + process.arch) {
      case 'linux-x64': return require('fs-native-extensions/prebuilds/linux-x64/fs-native-extensions.node');
      case 'linux-arm64': return require('fs-native-extensions/prebuilds/linux-arm64/fs-native-extensions.node');
      case 'darwin-x64': return require('fs-native-extensions/prebuilds/darwin-x64/fs-native-extensions.node');
      case 'darwin-arm64': return require('fs-native-extensions/prebuilds/darwin-arm64/fs-native-extensions.node');
      case 'win32-x64': return require('fs-native-extensions/prebuilds/win32-x64/fs-native-extensions.node');
      case 'win32-arm64': return require('fs-native-extensions/prebuilds/win32-arm64/fs-native-extensions.node');
    }
  } catch { return; }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const inUse = new Set<string>();
const invalid = () => new Error('The primary rolling claim changed. Check the open workspace and try again.');
const stat = (file: string) => fs.lstatSync(file, { bigint: true, throwIfNoEntry: false });
const key = (s: fs.BigIntStats) => [s.dev, s.ino, s.birthtimeNs].join('-');

function regular(file: string): fs.BigIntStats {
  const info = stat(file);
  if (!info?.isFile() || info.nlink !== 1n) { throw invalid(); }
  return info;
}

function directory(file: string): fs.BigIntStats {
  const info = stat(file);
  if (!info?.isDirectory()) { throw invalid(); }
  return info;
}

// A first publication must fail if another file arrived. Some local volumes cannot create hard links.
// Check that capability before installing a protocol marker and keep the ordinary provider on those volumes.
function supportsCreate(folder: string): boolean {
  const source = path.join(folder, '.current.json.probe-' + randomUUID());
  const link = source + '.link';
  fs.writeFileSync(source, '', { flag: 'wx', mode: 0o600 });
  try {
    try { fs.linkSync(source, link); }
    catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (['ENOTSUP', 'ENOSYS', 'EOPNOTSUPP', 'EPERM', 'EINVAL', 'EXDEV'].includes(code)) { return false; }
      throw error;
    }
    fs.unlinkSync(link);
    return true;
  } finally { fs.unlinkSync(source); }
}

export function openPrimaryRollingGuard(file: string, current: () => boolean): PrimaryRollingGuard | 'busy' | undefined {
  const native = binding();
  if (!native) { return; }
  const folder = path.dirname(file);
  const stable = path.join(folder, '.current.json.guard');
  if (inUse.has(stable)) { return 'busy'; }
  let fd: number | undefined;
  try {
    for (const dir of [path.dirname(folder), folder]) {
      if (!stat(dir)) {
        try { fs.mkdirSync(dir); } catch { directory(dir); }
      }
      directory(dir);
    }
    if (stat(stable) && regular(stable).size !== 0n) { return 'busy'; }
    fd = fs.openSync(stable, fs.constants.O_RDWR | fs.constants.O_CREAT | (fs.constants.O_NOFOLLOW ?? 0), 0o600);
    try { native.tryLock(fd, 0, 0, true); }
    catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return ['ENOTSUP', 'ENOSYS', 'EINVAL', 'EOPNOTSUPP'].includes(code ?? '') ? undefined : 'busy';
    }
    const held = fd;
    const id = key(fs.fstatSync(held, { bigint: true }));
    let closed = false;
    const check = () => {
      if (closed || !current() || key(regular(stable)) !== id) { throw invalid(); }
    };
    check();
    if (!stat(file) && !supportsCreate(folder)) { return; }
    const result = guarded(file, 'native-2-' + process.platform + '-' + id, check, () => {
      if (closed) { return; }
      closed = true;
      inUse.delete(stable);
      fs.closeSync(held);
    });
    inUse.add(stable);
    fd = undefined;
    return result;
  } finally {
    if (fd !== undefined) { fs.closeSync(fd); }
  }
}

// D9a accepts one interrupted publication only. A random .tmp-UUID, a third name and links
// whose identity the volume cannot establish never supply proof.
function firstPublication(file: string, token: string) {
  const current = stat(file);
  if (!current?.isFile() || current.nlink !== 2n || current.ino === 0n) { return; }
  const stage = file + '.tmp-' + token;
  const alias = stat(stage);
  if (!alias?.isFile() || alias.nlink !== 2n || key(alias) !== key(current)) { return; }
  return { stage, current, evidence: [key(current), current.ctimeNs, current.mtimeNs, current.size].join('/') };
}

function digest(file: string, info: fs.BigIntStats, limit: number, copy?: number): string {
  if (info.size > BigInt(limit)) { throw invalid(); }
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    if (key(fs.fstatSync(descriptor, { bigint: true })) !== key(info)) { throw invalid(); }
    const hash = createHash('sha256');
    const buffer = Buffer.alloc(64 * 1024);
    let bytes = 0;
    while (bytes <= limit) {
      const count = fs.readSync(descriptor, buffer, 0, buffer.length, null);
      if (!count) { break; }
      bytes += count;
      if (bytes > limit || (copy !== undefined && fs.writeSync(copy, buffer, 0, count) !== count)) { throw invalid(); }
      hash.update(buffer.subarray(0, count));
    }
    const end = stat(file);
    if (BigInt(bytes) !== info.size || !end?.isFile() || end.nlink !== info.nlink || key(end) !== key(info)) { throw invalid(); }
    return hash.digest('hex');
  } finally { fs.closeSync(descriptor); }
}

function guarded(file: string, protocol: string, check: () => void, close: () => void): PrimaryRollingGuard {
  const lock = path.join(path.dirname(file), '.current.json.lock');
  const index = path.join(path.dirname(file), 'current.summary.json');
  let confirmedPair: { identity: string; revision: string; limit: number } | undefined;
  const observe = () => {
    check();
    const folder = directory(lock);
    const names = fs.readdirSync(lock);
    const token = names.find(name => uuid.test(name));
    if (names.length !== 2 || !token || !names.includes('owner-' + token + '.json')) { return; }
    const own = path.join(lock, token);
    const marker = path.join(lock, 'owner-' + token + '.json');
    const privateDir = directory(own);
    const owner = regular(marker);
    if (owner.size > 4096n || fs.readdirSync(own).length) { return; }
    const bytes = fs.readFileSync(marker);
    const data = JSON.parse(bytes.toString('utf8'));
    if (data?.token !== token || data?.guard !== protocol || typeof data.at !== 'number' ||
        !Number.isSafeInteger(data.at) || data.at < 0 || Object.keys(data).length !== 3) { return; }
    const ownerId = createHash('sha256').update([protocol, key(folder), key(privateDir), key(owner)].join('/'))
      .update(bytes).digest('hex');
    const pair = firstPublication(file, token);
    const identity = pair ? createHash('sha256').update(ownerId + pair.evidence).digest('hex') : ownerId;
    return { token, at: data.at as number, identity, ownerId, pair };
  };
  const retire = (identity: string) => {
    const claim = observe();
    if (!claim || claim.identity !== identity) { throw invalid(); }
    if (claim.pair) {
      if (!confirmedPair || confirmedPair.identity !== identity) { throw invalid(); }
      const { limit, revision } = confirmedPair;
      const { stage, current } = claim.pair;
      // Detach only the proven alias after both protected copies were verified. A second crash
      // leaves the original pair or two complete independent files and the same stale claim.
      const split = file + '.split-' + randomUUID();
      const descriptor = fs.openSync(split, 'wx', 0o600);
      let detached = false;
      try {
        try {
          if (digest(file, current, limit, descriptor) !== revision) { throw invalid(); }
        } finally { fs.closeSync(descriptor); }
        if (digest(split, regular(split), limit) !== revision || observe()?.identity !== identity) { throw invalid(); }
        fs.renameSync(split, stage);
        detached = true;
      } finally {
        if (!detached) { fs.unlinkSync(split); }
      }
      if (digest(file, regular(file), limit) !== revision || digest(stage, regular(stage), limit) !== revision ||
          observe()?.identity !== claim.ownerId) { throw invalid(); }
    }
    const retired = lock + '.retired-' + randomUUID();
    if (stat(retired)) { throw invalid(); }
    fs.renameSync(lock, retired);
    // Once detached, cleanup can only touch the private retirement. A successor can never be removed.
    try {
      fs.rmdirSync(path.join(retired, claim.token));
      fs.unlinkSync(path.join(retired, 'owner-' + claim.token + '.json'));
      fs.rmdirSync(retired);
    } catch { /* The retired directory is harmless. Never retry at the shared name. */ }
  };
  return {
    protocol, observe, retire, close,
    revision(limit) {
      check();
      confirmedPair = undefined;
      const info = stat(file);
      if (!info) { return 'absent'; }
      if (info.nlink === 1n) { return digest(file, regular(file), limit); }
      const owner = observe();
      if (!owner?.pair) { throw invalid(); }
      const revision = digest(file, owner.pair.current, limit);
      if (observe()?.identity !== owner.identity) { throw invalid(); }
      confirmedPair = { identity: owner.identity, revision, limit };
      return revision;
    },
    install(staged, token) {
      check();
      if (!uuid.test(token) || staged !== lock + '.staged-' + token || stat(lock)) { throw new Error('EEXIST'); }
      directory(staged);
      fs.renameSync(staged, lock);
    },
    publisher(token) {
      const accepted = observe();
      if (!accepted || accepted.token !== token) { throw invalid(); }
      const owns = () => {
        if (observe()?.identity !== accepted.identity) { throw invalid(); }
      };
      const publish = (staged: string, target: string, overwrite: boolean) => {
        const prefix = target + '.tmp-';
        if (!staged.startsWith(prefix) || !uuid.test(staged.slice(prefix.length))) { throw invalid(); }
        regular(staged);
        owns();
        if (overwrite) {
          if (stat(target)) { regular(target); }
          fs.renameSync(staged, target);
        } else {
          const alias = file + '.tmp-' + token;
          if (stat(alias)) { throw invalid(); }
          fs.renameSync(staged, alias);
          fs.linkSync(alias, target);
          fs.unlinkSync(alias);
        }
      };
      return {
        replace: async staged => publish(staged, file, true),
        create: async staged => publish(staged, file, false),
        replaceIndex: async staged => publish(staged, index, true),
        removeIndex: async () => { owns(); if (stat(index)) { regular(index); fs.unlinkSync(index); } },
        release: () => { retire(accepted.identity); return true; }
      };
    }
  };
}
