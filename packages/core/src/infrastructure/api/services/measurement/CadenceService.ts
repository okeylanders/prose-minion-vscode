import { createHash } from 'node:crypto';
import { createCadenceDictionaryLoader, type CadencePronunciation } from '@/tools/measure/cadence/CadenceDictionary';
import { parseCadenceOverrides } from '@/tools/measure/cadence/cadencePronunciations';
import { scanCadenceSource, type CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';

/** Host-held pronunciations captured for one sidebar measurement and its suggested readings. */
export interface CadenceBasis {
  readonly revision: string;
  readonly overrides: ReadonlyMap<string, CadencePronunciation>;
}

/** One dictionary per extension window. Each scan captures the project's current pronunciation overrides once. */
export class CadenceService {
  private readonly loadDictionary: ReturnType<typeof createCadenceDictionaryLoader>;

  constructor(readAsset: () => Promise<Uint8Array>, private readonly readWorkspacePronunciations: () => unknown) {
    this.loadDictionary = createCadenceDictionaryLoader(readAsset);
  }

  captureBasis(): CadenceBasis {
    try {
      const overrides = parseCadenceOverrides(this.readWorkspacePronunciations());
      const entries = [...overrides.keys()].sort().map(key => [key, overrides.get(key)]);
      const revision = createHash('sha256').update(JSON.stringify(entries)).digest('hex');
      return { revision, overrides };
    } catch {
      throw new Error('Cadence measurements are unavailable.');
    }
  }

  currentRevision(): string {
    return this.captureBasis().revision;
  }

  async scanWithBasis(text: string, basis: CadenceBasis): Promise<readonly CadenceSentence[]> {
    try {
      return scanCadenceSource(text, 1, await this.loadDictionary(), basis.overrides);
    } catch {
      throw new Error('Cadence measurements are unavailable.');
    }
  }

  async measureSuggestedLine(text: string, basis: CadenceBasis): Promise<CadenceSentence | undefined> {
    const sentences = await this.scanWithBasis(text, basis);
    return sentences.length === 1 && sentences[0].words.length ? sentences[0] : undefined;
  }

  /** Results stay in input order, with sentence IDs and adjacency local to each source. */
  async scan(sources: readonly { readonly text: string }[], signal?: AbortSignal): Promise<readonly (readonly CadenceSentence[])[]> {
    const result: (readonly CadenceSentence[])[] = [];
    try {
      if (signal?.aborted) {
        throw new Error('Cadence scan cancelled.');
      }
      const overrides = parseCadenceOverrides(this.readWorkspacePronunciations());
      const dictionary = await this.loadDictionary();
      for (const [index, source] of sources.entries()) {
        if (index > 0) {
          // Give the extension host a chance to deliver a stop between synchronous tagger passes.
          await new Promise<void>(resolve => setImmediate(resolve));
        }
        if (signal?.aborted) {
          throw new Error('Cadence scan cancelled.');
        }
        result.push(scanCadenceSource(source.text, index + 1, dictionary, overrides));
      }
      return result;
    } catch {
      // File errors can name the install path, and a tagger error can contain writer text.
      throw new Error(signal?.aborted ? 'Cadence scan cancelled.' : 'Cadence measurements are unavailable.');
    }
  }
}
