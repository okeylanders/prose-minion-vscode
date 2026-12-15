/** The one layer of escaping added by resource.read (ADR 2026-11-05 D6). */
import { decodeXmlCharacterReferences } from '@/utils/xmlCharacterReferences';

const TRANSPORT_ENTITY = /&(?:amp|lt|gt);/gu;
// Keep nested references together: one layer of `&amp;lt;` gives `&lt;`, not `<`.
const TOKENS = /&(?:amp;)*(?:lt;|gt;)?|[\p{L}\p{M}\p{N}]+|\s+|./gu;

export function decodeResourceQuote(quote: string): string {
  return quote.replace(TRANSPORT_ENTITY, decodeXmlCharacterReferences);
}

interface Occurrence {
  readonly index: number;
  readonly written: string;
  readonly decoded: string;
  readonly left: string | undefined;
  readonly right: string | undefined;
}

/** An adjacent word with its exact spacing. Punctuation or another entity stops the read. */
function neighbor(tokens: readonly string[], at: number, step: 1 | -1): string | undefined {
  const next = tokens[at + step];
  const space = /^\s/u.test(next ?? '') ? next : '';
  const word = space ? tokens[at + 2 * step] : next;
  if (!word || !/^[\p{L}\p{N}]/u.test(word)) {
    return undefined;
  }
  return step === 1 ? space + word : word + space;
}

function occurrences(tokens: readonly string[]): Occurrence[] {
  const found: Occurrence[] = [];
  tokens.forEach((written, index) => {
    if (written.startsWith('&') || written === '<' || written === '>') {
      const left = neighbor(tokens, index, -1);
      const right = neighbor(tokens, index, 1);
      if (left || right) {
        found.push({ index, written, decoded: decodeResourceQuote(written), left, right });
      }
    }
  });
  return found;
}

/** Prefer two unchanged neighbors to one. No evidence or a tie means no match. */
function uniqueMatch(from: Occurrence, candidates: readonly Occurrence[]): Occurrence | undefined {
  let best: Occurrence | undefined;
  let score = 0;
  for (const other of candidates) {
    // Already-decoded text competes on equal terms with the escaped spelling.
    if (other.written !== from.written && other.written !== from.decoded && other.decoded !== from.written) {
      continue;
    }
    const matches = Number(!!from.left && from.left === other.left) + Number(!!from.right && from.right === other.right);
    if (matches > score) {
      best = other;
      score = matches;
    } else if (matches === score) {
      best = undefined;
    }
  }
  return best;
}

/**
 * A replacement can introduce literal Markdown entities of the very same
 * kind. Decode only reciprocal, unique matches, never by count or position.
 * At most 500 source escapes (four characters or more) each scan at most
 * the 4,000 replacement and 2,000 quote characters. No alignment table.
 */
export function decodeCopiedEntities(quote: string, replacement: string): string {
  if (!replacement.includes('&')) {
    return replacement;
  }
  const source = occurrences(quote.match(TOKENS) ?? []);
  const result = replacement.match(TOKENS) ?? [];
  const proposed = occurrences(result);
  for (const original of source) {
    if (original.written === original.decoded) {
      continue;
    }
    const candidate = uniqueMatch(original, proposed);
    if (candidate?.written === original.written && uniqueMatch(candidate, source) === original) {
      result[candidate.index] = original.decoded;
    }
  }
  return result.join('');
}
