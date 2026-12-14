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
    const others = files.filter((file) => /^([A-Za-z0-9]+(?:Diagram|-definition)(?:-v2)?|diagram)-[A-Z0-9]{8}\.mjs$/.test(file)
      && !build.WRITER_DIAGRAM_CHUNKS.some((name) => file.startsWith(`${name}-`) && /^[A-Z0-9]{8}\.mjs$/.test(file.slice(name.length + 1))));
    expect(others.length).toBeGreaterThan(10);
    for (const file of others) expect(build.trimmedMermaidRequest(`./chunks/mermaid.core/${file}`)).toBe(build.STUB);
    expect(others.some((file) => file.startsWith('pieDiagram-'))).toBe(true);
    expect(build.trimmedMermaidRequest('katex')).toBe(build.STUB);
  });

  it("classifies every diagram loader Mermaid's core has, whatever its name (release review P3-2)", () => {
    // The trim's own name pattern can't find a loader named outside it, so read Mermaid's loaders directly.
    const core = fs.readFileSync(path.join(ROOT, 'node_modules', 'mermaid', 'dist', 'mermaid.core.mjs'), 'utf8');
    const loaders = [...core.matchAll(/import\("(\.\/chunks\/mermaid\.core\/[^"]+\.mjs)"\)/g)].map((match) => match[1]);
    expect(loaders.length).toBeGreaterThan(20);
    const kept = (request: string): boolean => build.WRITER_DIAGRAM_CHUNKS.some((name) =>
      new RegExp(`/${name}-[A-Z0-9]{8}\\.mjs$`).test(request));
    const unclassified = loaders.filter((request) => !kept(request) && build.trimmedMermaidRequest(request) !== build.STUB);
    expect(unclassified).toEqual([]);
    expect(new Set(loaders.filter(kept)).size).toBe(build.WRITER_DIAGRAM_CHUNKS.length);
  });

  it("knows every chunk Mermaid's chunks load on demand", () => {
    // Shared layouts and helpers, kept; anything new here is a chunk to classify on purpose.
    const KNOWN = ['dagre', 'cose-bilkent', 'sizeCapture', 'swimlanes'];
    const requests = files.flatMap((file) => [...fs.readFileSync(path.join(CHUNKS, file), 'utf8')
      .matchAll(/import\("([^"]+)"\)/g)].map((match) => match[1]));
    const unknown = requests.filter((request) => request !== 'katex'
      && !KNOWN.some((name) => new RegExp(`^\\./${name}-[A-Z0-9]{8}\\.mjs$`).test(request)));
    expect(unknown).toEqual([]);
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
