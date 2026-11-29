/**
 * Formats a gap value (average distance between word occurrences)
 * @param value The gap value to format
 * @returns Formatted string like "5.2 words" or "—" if invalid
 */
export function formatGap(value: unknown): string {
  if (value == null || Number.isNaN(value)) return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const s = n.toFixed(1);
  return `${s} word${s === '1.0' ? '' : 's'}`;
}

/**
 * Escapes pipe characters in text for markdown tables
 * @param text Text to escape
 * @returns Text with pipes escaped
 */
export function escapePipes(text: string): string {
  return (text || '').replace(/\|/g, '\\|');
}
