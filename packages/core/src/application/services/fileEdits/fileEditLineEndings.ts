/**
 * Match and apply model text in the live document's line endings (ADR
 * 2026-11-05 D6). Keep the bounded operation on the card in its original
 * line endings, even when the document uses CRLF.
 */
export function fileEditLineEndings(text: string): (value: string) => string {
  return text.includes('\r\n')
    ? value => value.replace(/\r?\n/g, '\r\n')
    : value => value;
}
