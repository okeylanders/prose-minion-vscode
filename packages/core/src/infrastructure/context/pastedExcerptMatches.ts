/** Exact substring matching with whitespace runs collapsed. Original offsets are UTF-16;
 * lines are one-based editor lines. Overlapping places count even after the visible rows fill.
 */
export interface PastedExcerptPlace {
  start: number;
  end: number;
  startLine: number;
  endLine: number;
}

const whitespace = /\s/u;

/** Compile the pasted excerpt once. The prefix table lets repeated passages overlap
 * without comparing an entire long excerpt afresh at each possible starting position. */
export function pastedExcerptMatcher(excerpt: string) {
  const query = excerpt.trim().replace(/\s+/gu, ' ');
  const prefix = new Uint32Array(query.length);
  for (let i = 1, matched = 0; i < query.length; i++) {
    while (matched > 0 && query[i] !== query[matched]) { matched = prefix[matched - 1]; }
    if (query[i] === query[matched]) { matched++; }
    prefix[i] = matched;
  }
  return (text: string, rowLimit: number): { totalPlaces: number; places: PastedExcerptPlace[] } => {
    const places: PastedExcerptPlace[] = [];
    let totalPlaces = 0;
    if (!query || text.length < query.length) { return { totalPlaces, places }; }
    // Remember only the span needed to recover a match's start in the original file.
    const starts = new Uint32Array(rowLimit > 0 ? query.length : 0);
    const lines = new Uint32Array(starts.length);
    let index = 0;
    let line = 1;
    let matched = 0;
    let space = false;
    for (let at = 0; at < text.length; at++) {
      const char = text[at];
      const isSpace = whitespace.test(char);
      if (char === '\r' || (char === '\n' && text[at - 1] !== '\r')) { line++; }
      if (space && isSpace) { continue; }
      space = isSpace;
      const folded = isSpace ? ' ' : char;
      if (places.length < rowLimit) {
        starts[index % query.length] = at;
        lines[index % query.length] = line;
      }
      while (matched > 0 && query[matched] !== folded) { matched = prefix[matched - 1]; }
      if (query[matched] === folded) { matched++; }
      index++;
      if (matched === query.length) {
        totalPlaces++;
        if (places.length < rowLimit) {
          const first = (index - query.length) % query.length;
          places.push({ start: starts[first], end: at + 1, startLine: lines[first], endLine: line });
        }
        matched = prefix[matched - 1];
      }
    }
    return { totalPlaces, places };
  };
}
