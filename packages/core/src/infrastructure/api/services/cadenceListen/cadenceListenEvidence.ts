import type { CadenceDrawingSentence } from '@/application/services/cadence/CadenceSnapshots';
import type { CadenceListenMeasure } from '@messages/cadenceListen';
import { cadenceListenSentence } from '@/application/services/cadence/cadenceListenSentence';

const short = (id: string): string => id.replace(/^F\d+:/, '');

/** Select a witness from the cited rows, in passage order. Only the host writes its figures. */
export function cadenceListenEvidence(measure: CadenceListenMeasure, rows: readonly CadenceDrawingSentence[]): string | undefined {
  switch (measure) {
    case 'twin': {
      const pair = rows.find(s => s.twin && rows.some(other => other.id === s.twin));
      return pair?.twin ? `Twin · ${short(pair.id)} matches ${short(pair.twin)} · ${pair.syllables} ${pair.syllables === 1 ? 'syllable' : 'syllables'} each` : undefined;
    }
    case 'terminal': {
      const row = rows.find(s => s.terminal === 'stressed' || s.terminal === 'weak');
      return row && `Ending · ${row.terminal}`;
    }
    case 'stress': {
      const known = rows.filter(s => /[012]/.test(s.stress));
      return known.length ? 'Stress · ' + known.map(s => `${short(s.id)} ${s.stress}`).join(' · ') : undefined;
    }
    case 'syllables':
      return rows.some(s => s.syllables > 0) ? 'Syllables · ' + rows.map(s => `${short(s.id)} ${s.syllables}`).join(' · ') : undefined;
    case 'breaths': {
      const row = rows.find(s => s.syllables > 0 && s.breaths.length > 0);
      return row && 'Breaths · ' + row.breaths.map(b => b.syllables).join(' · ') + ' syllables';
    }
    case 'sags': {
      const row = rows.find(s => s.sags.length > 0);
      return row && 'Sags · ' + cadenceListenSentence(row).sags.map(sag => sag.over).join(' · ');
    }
    case 'pileups': {
      // Use the largest measured boundary and keep the first when counts tie.
      let best: { left: string; right: string; consonants: number } | undefined;
      for (const row of rows) {
        if (!row.pileups.length) { continue; }
        for (const boundary of cadenceListenSentence(row).pileups) {
          if (!best || boundary.consonants > best.consonants) { best = boundary; }
        }
      }
      return best && `Pileup · ${best.left} + ${best.right} · ${best.consonants} consonants`;
    }
  }
}
