/**
 * Mermaid in the webview build (ADR 2026-12-09 D7): the build ships only the
 * writer diagram types' code. `apps/vscode-extension/scripts/mermaidDiagrams.js`
 * names their chunks and stubs every other diagram chunk and KaTeX; this test
 * holds that list to Mermaid's own files and to `WORKSHOP_MERMAID_DIAGRAM_TYPES`,
 * so a Mermaid upgrade that renames a chunk fails here, not in a writer's room.
 */
import * as fs from 'fs';
import * as path from 'path';
import { WORKSHOP_MERMAID_DIAGRAM_TYPES } from '@shared/constants/workshopDrawings';

const ROOT = path.resolve(__dirname, '..', '..', '..', '..', '..');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const build = require(path.join(ROOT, 'apps', 'vscode-extension', 'scripts', 'mermaidDiagrams.js')) as {
  WRITER_DIAGRAM_CHUNKS: string[];
  trimmedMermaidRequest: (request: string) => string | undefined;
  STUB: string;
};
const CHUNKS = path.join(ROOT, 'node_modules', 'mermaid', 'dist', 'chunks', 'mermaid.core');
const files = fs.readdirSync(CHUNKS).filter((file) => file.endsWith('.mjs'));

/** Each shipped chunk and the type ids Mermaid's detectType gives its diagrams. */
const CHUNK_TYPES: Record<string, string[]> = {
  flowDiagram: ['flowchart', 'flowchart-v2', 'graph'],
  sequenceDiagram: ['sequence'],
  'timeline-definition': ['timeline'],
  'mindmap-definition': ['mindmap'],
  quadrantDiagram: ['quadrantChart'],
  stateDiagram: ['state'],
  'stateDiagram-v2': ['stateDiagram'],
  journeyDiagram: ['journey']
};

describe('the Mermaid build trim', () => {
  it('ships a chunk for each writer type, and every writer type has one', () => {
    expect(Object.keys(CHUNK_TYPES).sort()).toEqual([...build.WRITER_DIAGRAM_CHUNKS].sort());
    expect(Object.values(CHUNK_TYPES).flat().sort()).toEqual([...WORKSHOP_MERMAID_DIAGRAM_TYPES].sort());
  });

  it.each(Object.keys(CHUNK_TYPES))('finds %s in Mermaid and keeps it', (name) => {
    const file = files.find((candidate) => new RegExp(`^${name}-[A-Z0-9]{8}\\.mjs$`).test(candidate));
    expect(file).toBeDefined();
    expect(build.trimmedMermaidRequest(`./chunks/mermaid.core/${file}`)).toBeUndefined();
    expect(build.trimmedMermaidRequest(`./${file}`)).toBeUndefined();
  });

  it('stubs every other diagram chunk, and KaTeX', () => {
    const others = files.filter((file) => /^([A-Za-z0-9]+(?:-v2)?(?:Diagram|-definition)|diagram)-[A-Z0-9]{8}\.mjs$/.test(file)
      && !build.WRITER_DIAGRAM_CHUNKS.some((name) => file.startsWith(`${name}-`) && /^[A-Z0-9]{8}\.mjs$/.test(file.slice(name.length + 1))));
    expect(others.length).toBeGreaterThan(10);
    for (const file of others) expect(build.trimmedMermaidRequest(`./chunks/mermaid.core/${file}`)).toBe(build.STUB);
    expect(others.some((file) => file.startsWith('pieDiagram-'))).toBe(true);
    expect(build.trimmedMermaidRequest('katex')).toBe(build.STUB);
  });

  it('leaves layout and shared chunks alone', () => {
    for (const file of files.filter((candidate) => /^(dagre|cose-bilkent|chunk)-/.test(candidate))) {
      expect(build.trimmedMermaidRequest(`./${file}`)).toBeUndefined();
    }
  });

  it('wires the trim and the on-demand chunks into the webview build', () => {
    const config = fs.readFileSync(path.join(ROOT, 'apps', 'vscode-extension', 'webpack.config.js'), 'utf8');
    expect(config).toContain('trimMermaid');
    expect(config).toContain("publicPath: 'auto'");
    expect(fs.readFileSync(build.STUB, 'utf8')).toMatch(/^throw new Error/m);
  });
});
