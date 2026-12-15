import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ProjectFileAuthority, ProjectFilePublication, StagedProjectFile } from '@prose-minion/core';
import { linkExclusive } from '../linkExclusive';
import { checkBytes, digest, requireNoEditor } from './ProjectFileBytes';
import { checkCase, close, type Directory, hasCode, identity, inspectEntry, ProjectFilePath, refusal, verify } from './ProjectFilePath';

/** A single link publishes the already complete bytes. Never write through the public name. */
export function publishProjectFile(file: StagedProjectFile, id: string, current: ProjectFileAuthority): ProjectFilePublication {
  const chain = new ProjectFilePath();
  let privateDir: Directory | undefined;
  let fd: number | undefined;
  let stageId: string | undefined;
  let linked = false;
  let stage: string | undefined;
  let result: ProjectFilePublication;
  try {
    chain.root(file.root, file.path);
    requireNoEditor(chain.absolute);
    chain.walk(file.path, file.parents, { file, current });
    if (inspectEntry(chain.target)) { throw new PublicationCollision(); }
    privateDir = chain.privateDirectory(chain.folder, '.pm-create-' + id, current);
    stage = path.join(privateDir.anchor, 'stage.tmp');
    const bytes = Buffer.from(file.text, 'utf8');
    chain.check(current);
    // O_CREAT | O_EXCL also refuses a pre-existing link on Windows.
    const flags = fs.constants.O_RDWR | fs.constants.O_EXCL | fs.constants.O_CREAT;
    fd = fs.openSync(stage, process.platform === 'win32' ? flags : flags | fs.constants.O_NOFOLLOW, 0o600);
    stageId = identity(fs.fstatSync(fd, { bigint: true }));
    chain.check(current);
    fs.writeFileSync(fd, bytes);
    fs.fsyncSync(fd);
    checkBytes(fd, bytes, stageId);
    checkCase(chain.folder, chain.basename);
    requireNoEditor(chain.absolute);
    verify(stage, stageId);
    chain.check(current);
    try {
      linkExclusive(stage, chain.target);
      linked = true;
    } catch (error) {
      if (hasCode(error, 'EEXIST')) { throw new PublicationCollision(); }
      // If the provider lost an acknowledgement, never infer a clean refusal.
      try { verify(chain.target, stageId); linked = true; } catch { /* No positive match. */ }
      throw error;
    }
    chain.check(current);
    verify(chain.target, stageId);
    checkBytes(fd, bytes, stageId, 2n);
    result = {
      kind: 'created',
      receipt: {
        id, parents: chain.parents, identity: stageId, digest: digest(bytes), byteLength: bytes.length,
        ...(chain.madeFolder && { retained: 'unproved' })
      }
    };
  } catch (error) {
    const retained = chain.madeFolder ? { retained: 'unproved' as const } : {};
    if (linked) { result = { kind: 'unknown', attempt: id, ...retained }; }
    else if (error instanceof PublicationCollision) { result = { kind: 'exists', ...retained }; }
    else { result = { ...refusal(error), ...retained }; }
  } finally {
    if (fd !== undefined) { close(fd); }
    try {
      if (stage && stageId) {
        verify(stage, stageId);
        chain.check(current);
        fs.unlinkSync(stage);
      }
      if (privateDir) { chain.releasePrivate(privateDir, current); }
    } catch {
      result!.privateCleanupFailed = true;
    }
    chain.close();
  }
  return result;
}

class PublicationCollision extends Error { }
