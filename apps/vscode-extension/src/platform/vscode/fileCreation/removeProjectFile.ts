import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import type { ProjectFileAuthority, ProjectFileReceipt, ProjectFileRemoval, StagedProjectFile } from '@prose-minion/core';
import { linkExclusive } from '../linkExclusive';
import { checkBytes, checkRegular, digest, editorGuard } from './ProjectFileBytes';
import { close, type Directory, identity, inspectEntry, PathFailure, ProjectFilePath, refusal, verify } from './ProjectFilePath';

const attemptName = (attempt: string) => '.pm-remove-' + attempt;

/** Restore only a detached regular file, and only if its former name remains free. */
function restore(chain: ProjectFilePath, held: string, current: ProjectFileAuthority): boolean {
  try {
    const stat = inspectEntry(held);
    if (!stat?.isFile() || stat.nlink !== 1n) { return false; }
    const id = identity(stat);
    chain.check(current);
    linkExclusive(held, chain.target);
    verify(chain.target, id);
    verify(held, id);
    chain.check(current);
    fs.unlinkSync(held);
    return true;
  } catch { return false; }
}

/** Only the private, verified item may reach VS Code. Never submit a public name or a project folder. */
export async function removeProjectFile(
  file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority
): Promise<ProjectFileRemoval> {
  const chain = new ProjectFilePath();
  let privateDir: Directory | undefined;
  let out: Directory | undefined;
  let fd: number | undefined;
  let held: string | undefined;
  let detached = false;
  let dispatched = false;
  let result: ProjectFileRemoval;
  try {
    chain.root(file.root, file.path);
    chain.walk(file.path, receipt.parents);
    checkRegular(chain.target, receipt);
    const editor = editorGuard(chain.absolute, file.text, receipt.identity);
    editor();
    const bytes = Buffer.from(file.text, 'utf8');
    if (receipt.byteLength !== bytes.length || receipt.digest !== digest(bytes)) { throw new PathFailure('changed'); }
    const readFlags = process.platform === 'win32' ? fs.constants.O_RDONLY :
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK;
    fd = fs.openSync(chain.target, readFlags);
    checkRegular(chain.target, receipt);
    checkBytes(fd, bytes, receipt.identity);
    privateDir = chain.privateDirectory(chain.workspace, attemptName(attempt), current);
    out = chain.privateDirectory(privateDir, 'out', current);
    held = path.join(out.anchor, chain.basename);
    const uri = vscode.Uri.file(path.join(file.root, attemptName(attempt), 'out', chain.basename));
    if (inspectEntry(held)) { throw new PathFailure('changed'); }
    checkRegular(chain.target, receipt);
    checkBytes(fd, bytes, receipt.identity);
    editor();
    chain.check(current);
    fs.renameSync(chain.target, held);
    detached = true;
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
    if (detached && (!held || !restore(chain, held, current))) {
      result = { kind: 'unknown', attempt };
    } else {
      result = dispatched ? { kind: 'refused', reason: 'no-trash' } : refusal(error);
    }
  } finally {
    if (fd !== undefined) { close(fd); }
    try {
      if (out) { chain.releasePrivate(out, current); }
      if (privateDir) { chain.releasePrivate(privateDir, current); }
    } catch {
      if (result!.kind === 'removed') { result!.privateCleanupFailed = true; }
    }
    chain.close();
  }
  return result;
}

/** Reveal only a restored or held item from the authenticated attempt. No project mutation. */
export async function revealRecoveredFile(
  file: StagedProjectFile, receipt: ProjectFileReceipt, attempt: string, current: ProjectFileAuthority
): Promise<boolean> {
  const chain = new ProjectFilePath();
  try {
    chain.root(file.root, file.path);
    if (chain.workspace.id !== receipt.parents[0]) { return false; }
    const privateDir = chain.privateDirectory(chain.workspace, attemptName(attempt));
    const out = chain.privateDirectory(privateDir, 'out');
    const held = path.join(out.anchor, chain.basename);
    const uri = vscode.Uri.file(path.join(file.root, attemptName(attempt), 'out', chain.basename));
    checkRegular(held, receipt);
    verify(uri.fsPath, receipt.identity);
    chain.check(current);
    await vscode.commands.executeCommand('revealFileInOS', uri);
    return true;
  } catch { return false; } finally { chain.close(); }
}
