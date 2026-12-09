import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { dictionary } from 'cmu-pronouncing-dictionary';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const appRequire = createRequire(import.meta.url);
const coreRequire = createRequire(new URL('../../../packages/core/package.json', import.meta.url));

function encodePronunciation(value) {
  const phones = value.split('#', 1)[0].trim().split(/\s+/);
  const vowels = phones.flatMap((phone, index) => /[012]$/.test(phone) ? [index] : []);
  const last = phones[phones.length - 1];
  if (vowels.length === 0) return `:${phones.length}:0:${last}`;
  const stress = vowels.map((index) => phones[index].slice(-1)).join('');
  return `${stress}:${vowels[0]}:${phones.length - 1 - vowels[vowels.length - 1]}:${last}`;
}

export function encodeCadenceDictionary(entries) {
  const byWord = new Map();
  for (const [key, value] of Object.entries(entries)) {
    const suffix = /\((\d+)\)$/.exec(key);
    const word = suffix ? key.slice(0, suffix.index) : key;
    const ordinal = suffix ? Number(suffix[1]) : 1;
    if (!byWord.has(word)) byWord.set(word, []);
    byWord.get(word).push({ ordinal, pronunciation: encodePronunciation(value) });
  }

  const rows = [`PM-CADENCE\t2\t${byWord.size}`];
  for (const word of [...byWord.keys()].sort()) {
    const variants = byWord.get(word).sort((a, b) => a.ordinal - b.ordinal);
    rows.push([word, ...variants.map((variant) => variant.pronunciation)].join('\t'));
  }
  return gzipSync(rows.join('\n') + '\n', { level: 9 });
}

async function stageCadenceAssets(target) {
  const table = encodeCadenceDictionary(dictionary);
  await mkdir(target, { recursive: true });
  await Promise.all([
    writeFile(join(target, 'pronunciations.v2.tsv.gz'), table),
    rm(join(target, 'pronunciations.v1.tsv.gz'), { force: true }),
    // The wrapper's package license covers its code. The derived data also carries CMU's license.
    copyFile(join(scriptDirectory, 'licenses/cmudict.LICENSE'), join(target, 'cmudict.LICENSE')),
    copyFile(join(dirname(appRequire.resolve('cmu-pronouncing-dictionary')), 'license'), join(target, 'cmu-pronouncing-dictionary.LICENSE')),
    copyFile(join(dirname(coreRequire.resolve('syllable')), 'license'), join(target, 'syllable.LICENSE')),
  ]);
  console.log(`[cadence] Staged ${table.length} bytes and three redistribution notices.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await stageCadenceAssets(process.argv[2] ?? join(scriptDirectory, '../resources/cadence'));
}
