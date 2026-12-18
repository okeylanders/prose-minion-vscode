import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { FileSystem, ProjectFileAuthority, ProjectFileFault, ProjectFileReceipt, ProjectFileRemoval, StagedProjectFile } from '@prose-minion/core';
import { checkBytes, checkRegular, digest, editorGuard } from './ProjectFileBytes';
import { close, type Directory, identity, inspectEntry, PathFailure, ProjectFilePath, refusal, verify } from './ProjectFilePath';

type PublishExclusive = NonNullable<FileSystem['publishExclusive']>;
const attemptName = (attempt: string) => '.pm-remove-' + attempt;

/** Restore only a detached regular file, and only if its former name remains free. */
function restore(chain: ProjectFilePath, held: string, publishExclusive: PublishExclusive, current: ProjectFileAuthority): boolean {
  try {
    const stat = inspectEntry(held);
    if (!stat?.isFile() || stat.nlink !== 1n) { return false; }
    const id = identity(stat);
    chain.check(current);
    publishExclusive(held, chain.target);
    verify(chain.target, id);
    verify(held, id);
    chain.check(current);
    fs.unlinkSync(held);
    return true;
  } catch { return false; }
}

/** The preview and the first step of Remove share the same bounded file and live editor checks. */
function inspectRemoval(chain: ProjectFilePath, file: StagedProjectFile, receipt: ProjectFileReceipt) {
  chain.root(file.root, file.path);
  chain.walk(file.path, receipt.parents);
  checkRegular(chain.target, receipt);
  const editor = editorGuard(chain.absolute, file.text, receipt.identity);
  editor();
  const bytes = Buffer.from(file.text, 'utf8');
  if (receipt.byteLength !== bytes.length || receipt.digest !== digest(bytes)) { throw new PathFailure('changed'); }
  const readFlags = fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;
  const fd = fs.openSync(chain.target, readFlags);
  try {
    checkRegular(chain.target, receipt);
    checkBytes(fd, bytes, receipt.identity);
    return { fd, bytes, editor };
  } catch (error) { close(fd); throw error; }
}

export function checkRemoval(file: StagedProjectFile, receipt: ProjectFileReceipt, current: ProjectFileAuthority): ProjectFileFault | undefined {
  const chain = new ProjectFilePath();
  try {
    const { fd } = inspectRemoval(chain, file, receipt);
    close(fd);
    chain.check(current);
    return undefined;
  } catch (error) { return refusal(error).reason; } finally { chain.close(); }
}

/** Only the private, verified item may reach VS Code. Never submit a public name or a project folder. */
export async function removeProjectFile(
  file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, publishExclusive: PublishExclusive, current: ProjectFileAuthority
): Promise<ProjectFileRemoval> {
  const chain = new ProjectFilePath();
  let privateDir: Directory | undefined;
  let out: Directory | undefined;
  let fd: number | undefined;
  let held: string | undefined;
  let placeholder: { fd: number; id: string } | undefined;
  let detached = false;
  let dispatched = false;
  let result: ProjectFileRemoval;
  try {
    const opened = inspectRemoval(chain, file, receipt);
    fd = opened.fd;
    const { editor, bytes } = opened;
    privateDir = chain.privateDirectory(chain.workspace, attemptName(attempt), current);
    out = chain.privateDirectory(privateDir, 'out', current);
    held = path.join(out.anchor, chain.basename);
    const uri = vscode.Uri.file(path.join(file.root, attemptName(attempt), 'out', chain.basename));
    // The destination must be a regular file. An empty destination NAME would also accept a populated directory.
    // Reserve our own zero-byte private entry and hold it through rename. Never retry against an absent name.
    chain.check(current);
    const slot = fs.openSync(held, 'wx+', 0o600);
    try {
      placeholder = { fd: slot, id: identity(fs.fstatSync(slot, { bigint: true })) };
    } catch (error) { close(slot); throw error; }
    checkRegular(chain.target, receipt);
    checkBytes(fd, bytes, receipt.identity);
    editor();
    chain.check(current);
    verify(held, placeholder.id);
    checkBytes(placeholder.fd, Buffer.alloc(0), placeholder.id);
    try {
      fs.renameSync(chain.target, held);
      detached = true;
    } catch (error) {
      // A directory cannot displace our regular entry. Only an intact placeholder proves no move took place.
      try { verify(held, placeholder.id); } catch { detached = true; }
      if ((error as NodeJS.ErrnoException).code === 'ENOTDIR') { throw new PathFailure('changed'); }
      throw error;
    }
    close(placeholder.fd);
    placeholder = undefined;
    checkRegular(held, receipt);
    verify(uri.fsPath, receipt.identity);
    checkBytes(fd, bytes, receipt.identity);
    editor();
    chain.check(current);
    dispatched = true;
    await vscode.workspace.fs.delete(uri, { useTrash: true, recursive: false });
    if (inspectEntry(held)) { throw new PathFailure('no-trash'); }
    detached = false;
    result = { kind: 'removed', attempt, ...(receipt.retained && { retained: receipt.retained }) };
  } catch (error) {
    if (detached && (!held || !restore(chain, held, publishExclusive, current))) {
      result = { kind: 'unknown', attempt };
    } else {
      result = dispatched ? { kind: 'refused', reason: 'no-trash' } : refusal(error);
    }
  } finally {
    if (fd !== undefined) { close(fd); }
    try {
      if (placeholder && held && !detached) {
        chain.check(current);
        verify(held, placeholder.id);
        checkBytes(placeholder.fd, Buffer.alloc(0), placeholder.id);
        fs.unlinkSync(held);
      }
      if (out) { chain.releasePrivate(out, current); }
      if (privateDir) { chain.releasePrivate(privateDir, current); }
    } catch {
      if (result!.kind !== 'unknown') { result!.privateCleanupFailed = true; }
    }
    if (placeholder) { close(placeholder.fd); }
    chain.close();
  }
  return result;
}

/** Reveal only a restored or held item from the authenticated attempt. No project mutation. */
export async function revealRecoveredFile(
  file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority,
  interrupted = false, checkOnly = false
): Promise<boolean> {
  const chain = new ProjectFilePath();
  try {
    chain.root(file.root, file.path);
    if (chain.workspace.id !== receipt.parents[0]) { return false; }
    const privateDir = chain.privateDirectory(chain.workspace, attemptName(attempt));
    const out = chain.privateDirectory(privateDir, 'out');
    const held = path.join(out.anchor, chain.basename);
    const uri = vscode.Uri.file(path.join(file.root, attemptName(attempt), 'out', chain.basename));
    const observed = fs.lstatSync(held, { bigint: true });
    if (observed.isFile() && observed.nlink === 1n && identity(observed) === receipt.identity) {
      verify(uri.fsPath, receipt.identity);
      chain.check(current);
      if (!checkOnly) { await vscode.commands.executeCommand('revealFileInOS', uri); }
    } else {
      // A last-instant replacement may have been caught by the move. A blocked rollback leaves it here.
      // Only an interrupted, host-authenticated attempt can reveal the containing folder, never the replacement.
      if (!interrupted) { return false; }
      const directory = vscode.Uri.file(path.dirname(uri.fsPath));
      verify(directory.fsPath, out.id);
      chain.check(current);
      if (!checkOnly) { await vscode.commands.executeCommand('revealFileInOS', directory); }
    }
    return true;
  } catch { return false; } finally { chain.close(); }
}
