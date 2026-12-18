import * as fs from 'node:fs';
import * as vscode from 'vscode';
import { createHash } from 'node:crypto';
import type { ProjectFileReceipt } from '@prose-minion/core';
import { identity, inspectEntry, PathFailure } from './ProjectFilePath';

export const digest = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

/** Compare the complete bounded byte sequence on the held descriptor, including front matter and CRLF. */
export function checkBytes(fd: number, expected: Buffer, id: string, links = 1n): void {
  const stat = fs.fstatSync(fd, { bigint: true });
  if (!stat.isFile() || stat.nlink !== links || stat.size !== BigInt(expected.length) || identity(stat) !== id) {
    throw new PathFailure('changed');
  }
  const bytes = Buffer.alloc(expected.length + 1);
  let offset = 0;
  while (offset < bytes.length) {
    const size = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
    if (!size) { break; }
    offset += size;
  }
  if (!bytes.subarray(0, offset).equals(expected)) { throw new PathFailure('changed'); }
}

export function checkRegular(entry: string, receipt: ProjectFileReceipt): void {
  const observed = inspectEntry(entry);
  if (!observed?.isFile() || observed.nlink !== 1n || identity(observed) !== receipt.identity) {
    throw new PathFailure('changed');
  }
}

function editorAt(absolute: string, fileId?: string): vscode.TextDocument | undefined {
  const key = absolute.normalize('NFC').toLowerCase();
  let found: vscode.TextDocument | undefined;
  for (const doc of vscode.workspace.textDocuments) {
    if (doc.isClosed || doc.uri.authority) { continue; }
    if (doc.uri.scheme === 'untitled' && doc.uri.fsPath.normalize('NFC').toLowerCase() === key) {
      throw new PathFailure('dirty');
    }
    if (doc.uri.scheme !== 'file') { continue; }
    const name = doc.uri.fsPath;
    if (name === absolute) {
      if (found) { throw new PathFailure('dirty'); }
      found = doc;
    } else if (name.normalize('NFC').toLowerCase() === key) {
      throw new PathFailure('dirty');
    } else if (fileId) {
      // A second spelling may stay live and turn dirty even after detachment.
      try {
        if (identity(fs.statSync(name, { bigint: true })) === fileId) { throw new PathFailure('dirty'); }
      } catch (error) {
        if (error instanceof PathFailure || (doc.isDirty && (error as NodeJS.ErrnoException).code !== 'ENOENT')) { throw new PathFailure('dirty'); }
      }
    }
  }
  return found;
}

export function requireNoEditor(absolute: string): void {
  if (editorAt(absolute)) { throw new PathFailure('dirty'); }
}

/** Retain document lifetime and version. A hidden dirty editor blocks even when its text matches. */
export function editorGuard(absolute: string, text: string, fileId: string): () => void {
  const original = editorAt(absolute, fileId);
  const version = original?.version;
  const normalized = (value: string) => value.replace(/\r\n?/gu, '\n');
  return () => {
    const doc = editorAt(absolute, fileId);
    if (doc !== original || doc?.version !== version || doc?.isDirty || (doc && normalized(doc.getText()) !== normalized(text))) {
      throw new PathFailure('dirty');
    }
  };
}
