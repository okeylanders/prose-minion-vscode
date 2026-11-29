/** Decode SSE data records across byte chunks, including CR/CRLF and multiline events. */
export async function* openRouterEventData(reader: ReadableStreamDefaultReader<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '';
  let fragments: string[] = [];

  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    // A CR at the end of a chunk may be the first half of CRLF.
    const endings = done ? /\r\n|\r|\n/g : /\r\n|\r(?!$)|\n/g;
    let cursor = 0;
    for (const ending of buffer.matchAll(endings)) {
      const line = buffer.slice(cursor, ending.index);
      cursor = ending.index + ending[0].length;
      if (!line) {
        if (fragments.length) {
          yield fragments.join('\n');
          fragments = [];
        }
        continue;
      }
      const delimiter = line.indexOf(':');
      const field = delimiter === -1 ? line : line.slice(0, delimiter);
      if (field === 'data') {
        fragments.push(delimiter === -1 ? '' : line.slice(delimiter + 1).replace(/^ /, ''));
      }
    }
    buffer = buffer.slice(cursor);
    if (done) {
      return;
    }
  }
}
