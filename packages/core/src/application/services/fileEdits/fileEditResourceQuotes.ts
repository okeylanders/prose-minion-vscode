/** The one layer of escaping added by resource.read (ADR 2026-11-05 D6). */
import { decodeXmlCharacterReferences } from '@/utils/xmlCharacterReferences';

const TRANSPORT_ENTITY = /&(?:amp|lt|gt);/gu;
const TOKENS = new RegExp(String.raw`${TRANSPORT_ENTITY.source}|[\p{L}\p{M}\p{N}]+|\s+|.`, 'gu');

export function decodeResourceQuote(quote: string): string {
  return quote.replace(TRANSPORT_ENTITY, decodeXmlCharacterReferences);
}

interface Occurrence {
  readonly index: number;
  readonly entity: string;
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
  tokens.forEach((entity, index) => {
    if (entity.startsWith('&') && entity.endsWith(';')) {
      found.push({ index, entity, left: neighbor(tokens, index, -1), right: neighbor(tokens, index, 1) });
    }
  });
  return found;
}

/** Prefer two unchanged neighbors to one. No evidence or a tie means no match. */
function uniqueMatch(from: Occurrence, candidates: readonly Occurrence[]): Occurrence | undefined {
  let best: Occurrence | undefined;
  let score = 0;
  for (const other of candidates) {
    if (other.entity !== from.entity) {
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
 * At most 500 × 1,000 occurrences per direction under the find/replace
 * bounds (the shortest escape takes four characters). No alignment table.
 */
export function decodeCopiedEntities(quote: string, replacement: string): string {
  if (!replacement.includes('&')) {
    return replacement;
  }
  const source = occurrences(quote.match(TOKENS) ?? []);
  const result = replacement.match(TOKENS) ?? [];
  const proposed = occurrences(result);
  const matches = new Map(source.map(original => [original, uniqueMatch(original, proposed)]));
  for (const candidate of proposed) {
    const original = uniqueMatch(candidate, source);
    if (original && matches.get(original) === candidate) {
      result[candidate.index] = decodeXmlCharacterReferences(candidate.entity);
    }
  }
  return result.join('');
}
