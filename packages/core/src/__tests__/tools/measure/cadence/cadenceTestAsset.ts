import { execFileSync } from 'child_process';
import { mkdtemp, readFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

/** A fresh checkout need not have staged resources. Exercise the production build emitter. */
export async function buildCadenceTestAsset(): Promise<Buffer> {
  const directory = await mkdtemp(join(tmpdir(), 'cadence-measures-'));
  try {
    const generator = resolve(__dirname, '../../../../../../../apps/vscode-extension/scripts/generate-cadence-table.mjs');
    execFileSync(process.execPath, [generator, directory]);
    return await readFile(join(directory, 'pronunciations.v2.tsv.gz'));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
