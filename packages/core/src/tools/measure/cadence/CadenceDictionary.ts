import { promisify, TextDecoder } from 'util';
import { gunzip } from 'zlib';

export interface CadencePronunciation {
  readonly stress: string;
  readonly initial: number;
  readonly final: number;
  /** Absent for a stress-only project reading, whose zero edge counts carry no sound evidence. */
  readonly lastPhoneme?: string;
}

export type CadenceDictionary = ReadonlyMap<string, readonly CadencePronunciation[]>;

const inflate = promisify(gunzip);
const invalid = () => new Error('Invalid cadence pronunciation table.');

function decode(bytes: Uint8Array): CadenceDictionary {
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).split('\n');
  const header = /^PM-CADENCE\t2\t([1-9]\d*)$/.exec(lines[0]);
  if (!header || lines.pop() !== '' || lines.length - 1 !== Number(header[1])) {
    throw invalid();
  }

  const words = new Map<string, CadencePronunciation[]>();
  let previous = '';
  for (let i = 1; i < lines.length; i++) {
    const [word, ...variants] = lines[i].split('\t');
    if (word <= previous || variants.length === 0) {
      throw invalid();
    }
    words.set(word, variants.map((variant) => {
      const fields = /^([012]*):(\d+):(\d+):([A-Z]+[012]?)$/.exec(variant);
      if (!fields) {
        throw invalid();
      }
      const initial = Number(fields[2]);
      const final = Number(fields[3]);
      const stress = fields[1];
      if (!Number.isSafeInteger(initial) || !Number.isSafeInteger(final) || (!stress && final !== 0)) {
        throw invalid();
      }
      // A vowel-free word stores its single consonant run once. Either edge can form a pileup.
      return { stress, initial, final: stress ? final : initial, lastPhoneme: fields[4] };
    }));
    previous = word;
  }
  return words;
}

/** Construct once for the host. The first scan loads the packaged table. */
export function createCadenceDictionaryLoader(read: () => Promise<Uint8Array>): () => Promise<CadenceDictionary> {
  let cached: Promise<CadenceDictionary> | undefined;
  return () => {
    if (!cached) {
      cached = Promise.resolve().then(read).then(bytes => inflate(bytes)).then(decode).catch(error => {
        cached = undefined;
        throw error;
      });
    }
    return cached;
  };
}
