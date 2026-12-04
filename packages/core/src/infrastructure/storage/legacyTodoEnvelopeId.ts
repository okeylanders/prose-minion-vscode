import { TextDecoder } from 'util';
import { isRecord, MAXIMUM_PERSISTED_JSON_DEPTH } from '@/application/services/workshop/persistedValidation';

const decoder = new TextDecoder('utf-8', { fatal: true });

/** Only a bounded, unindexed overflow file reaches this check. Read its envelope identity
 * without parsing the nested room, turns or archive. A claimed id may disqualify a listed
 * session, but never authorizes a read of this file. */
export function legacyTodoEnvelopeId(bytes: Uint8Array): string | undefined {
  const text = decoder.decode(bytes);
  const closers: string[] = [];
  const header: string[] = [];
  let start = 0;
  let inString = false;
  for (let at = 0; at < text.length; at++) {
    const char = text[at];
    if (inString) {
      if (char === '\\') { at++; }
      else if (char === '"') { inString = false; }
    } else if (char === '"') {
      inString = true;
    } else if (char === '{' || char === '[') {
      if (closers.length === 1) {
        // Replace each nested member with null. JSON.parse below sees only the outer
        // scalar fields and preserves its normal escaped-key and duplicate-key semantics.
        header.push(text.slice(start, at), 'null');
      }
      if (closers.length >= MAXIMUM_PERSISTED_JSON_DEPTH) { return undefined; }
      closers.push(char === '{' ? '}' : ']');
    } else if (char === '}' || char === ']') {
      if (closers.pop() !== char) { return undefined; }
      if (closers.length === 1) { start = at + 1; }
    }
  }
  if (inString || closers.length) { return undefined; }
  header.push(text.slice(start));
  const value: unknown = JSON.parse(header.join(''));
  if (!isRecord(value) || (value.schemaVersion !== 1 && value.schemaVersion !== 2)) { return undefined; }
  return typeof value.sessionId === 'string' && value.sessionId.trim() ? value.sessionId : undefined;
}
