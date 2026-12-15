/** Selection offsets are UTF-16. CRLF is one line break and belongs to the line it ends. */
import { reportDigest, type SavedReportSelection } from '@/infrastructure/storage/SavedReportCodec';

export interface ReportProvenance {
  sha256: string;
  unsaved?: true;
  selection?: SavedReportSelection;
}

function starts(text: string): number[] {
  const lines = [0];
  for (const match of text.matchAll(/\r\n|[\r\n]/g)) { lines.push(match.index! + match[0].length); }
  return lines;
}

function extract(text: string, lines: number[], range: SavedReportSelection): string | undefined {
  const { startLine, endLine, startCharacter, length } = range;
  if (!Number.isSafeInteger(startLine) || !Number.isSafeInteger(endLine)
    || startLine < 1 || startLine > endLine || endLine > lines.length) { return undefined; }
  const begin = lines[startLine - 1] + startCharacter;
  const end = begin + length;
  if (begin >= (lines[startLine] ?? text.length) || end <= lines[endLine - 1] || end > (lines[endLine] ?? text.length)) {
    return undefined;
  }
  return text.slice(begin, end);
}

/** Verify exact whole input, or a unique occurrence within the stated lines. Never guess between matches. */
export function verifyReportText(
  text: string, excerpt: string, range: { startLine?: number; endLine?: number; startUtf16?: number; endUtf16?: number },
  mode: 'auto' | 'selection' | 'file' = 'auto'
): ReportProvenance | undefined {
  if (!excerpt.trim()) { return undefined; }
  const { startLine, endLine } = range;
  if (range.startUtf16 !== undefined && (!Number.isSafeInteger(range.startUtf16) || range.startUtf16 < 0
    || range.endUtf16 !== range.startUtf16 + excerpt.length || text.slice(range.startUtf16, range.endUtf16) !== excerpt)) {
    return undefined;
  }
  if (mode !== 'selection' && text === excerpt && (startLine === undefined || startLine === 1)
      && (endLine === undefined || endLine === starts(text).length
        || (/[\r\n]$/.test(text) && endLine === starts(text).length - 1))) {
    return { sha256: reportDigest(excerpt) };
  }
  if (mode === 'file' || !startLine || !endLine) { return undefined; }
  const lines = starts(text);
  if (lines[startLine - 1] === undefined) { return undefined; }
  const offset = range.startUtf16 ?? text.indexOf(excerpt, lines[startLine - 1]);
  if (offset < lines[startLine - 1]) { return undefined; }
  const selection = { startLine, endLine, startCharacter: offset - lines[startLine - 1], length: excerpt.length };
  if (extract(text, lines, selection) !== excerpt) { return undefined; }
  const second = text.indexOf(excerpt, offset + 1);
  if (range.startUtf16 === undefined && second >= 0 && second < (lines[startLine] ?? text.length)
      && second + excerpt.length <= (lines[endLine] ?? text.length)) { return undefined; }
  return { sha256: reportDigest(excerpt), selection };
}

/** A source snapshot is compared once per listing, even when it has many versions. */
export function reportStanding(text: string | undefined): (report: ReportProvenance) => 'current' | 'earlier' | 'unsaved' | 'unavailable' {
  if (text === undefined) { return () => 'unavailable'; }
  const digest = reportDigest(text);
  let lines: number[] | undefined;
  return ({ sha256, selection, unsaved }) => {
    const mismatch = unsaved ? 'unsaved' : 'earlier';
    if (!selection) { return digest === sha256 ? 'current' : mismatch; }
    const span = extract(text, lines ??= starts(text), selection);
    return span !== undefined && reportDigest(span) === sha256 ? 'current' : mismatch;
  };
}
