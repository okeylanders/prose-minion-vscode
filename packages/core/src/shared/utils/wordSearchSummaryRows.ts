import type { WordSearchResult } from '@messages';

interface PersonaTable {
  /** Map the measurement's local source IDs back to their display labels. */
  readonly labels?: ReadonlyMap<string, string>;
  readonly field: (value: string) => string;
}

/** The sidebar's Summary cells in target then file order. Only the persona adds the available gap. */
export function wordSearchSummaryRows(result: WordSearchResult, persona?: PersonaTable): string[] {
  const rows: string[] = [];
  const label = (id: string) => persona?.labels?.get(id) ?? id;
  for (const target of result.targets) {
    const files = target.perFile ?? [];
    // WordSearchService sorts by relative label. F10 and F2 are aliases, so restore the label order here.
    const ordered = persona?.labels
      ? [...files].sort((a, b) => label(a.relative).localeCompare(label(b.relative)))
      : files;
    for (const file of ordered) {
      const word = target.target || '—';
      const name = persona ? label(file.relative) : file.relative || file.file || '—';
      const cells = [
        persona ? persona.field(name) : name,
        `\`${persona ? persona.field(word) : word}\``,
        file.count ?? 0, file.clusters?.length ?? 0
      ];
      if (persona) {
        cells.push(typeof file.averageGap === 'number' ? `${file.averageGap} words` : '—');
      }
      rows.push('| ' + cells.join(' | ') + ' |');
    }
  }
  return rows;
}
