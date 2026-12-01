import { createCadenceDictionaryLoader } from '@/tools/measure/cadence/CadenceDictionary';
import { parseCadenceOverrides } from '@/tools/measure/cadence/cadencePronunciations';
import { scanCadenceSource, type CadenceSentence } from '@/tools/measure/cadence/scanCadenceSource';

/** One dictionary per extension window. Each scan captures the project's current pronunciation overrides once. */
export class CadenceService {
  private readonly loadDictionary: ReturnType<typeof createCadenceDictionaryLoader>;

  constructor(readAsset: () => Promise<Uint8Array>, private readonly readWorkspacePronunciations: () => unknown) {
    this.loadDictionary = createCadenceDictionaryLoader(readAsset);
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
