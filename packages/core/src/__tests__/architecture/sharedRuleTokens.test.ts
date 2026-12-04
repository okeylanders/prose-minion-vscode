/**
 * The tokens a shared rule reads are defined in both frames (2.18 tech-debt
 * sweep, slice 2). `.settings-button` and the context-paths sheet
 * (`contextPathsSuggestion.css`) draw in the sidebar and inside the
 * Workshop's cards. A `var(--pm-…)` with no fallback that only the sidebar
 * defines resolves to nothing in a full tab: the cards' Estimate, Run, Apply
 * and Decline drew as plain text. Each such token must be declared on the
 * sidebar's root (`index.css`) and on the full-tab frame (`fulltab/tokens.css`).
 */
import * as fs from 'fs';
import * as path from 'path';

const WEBVIEW = path.join(__dirname, '../../presentation/webview');
const read = (file: string) => fs.readFileSync(path.join(WEBVIEW, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The bodies of every rule whose selector list names `.settings-button` alone or with a state. */
function settingsButtonRules(css: string): string {
  return [...css.matchAll(/^(\.settings-button(?::[a-z-]+(?:\([^)]*\))?)*)\s*\{([^}]*)\}/gm)].map((match) => match[2]).join('\n');
}

/** Tokens read with no fallback: `var(--pm-name)`. */
const unguarded = (css: string) => [...new Set([...css.matchAll(/var\((--pm-[a-z0-9-]+)\)/g)].map((match) => match[1]))].sort();
const declared = (css: string, token: string) => new RegExp(`${token}\\s*:`).test(css);

describe('tokens read by rules both frames draw', () => {
  const sidebar = read('index.css');
  const frame = read('styles/fulltab/tokens.css');
  const shared = settingsButtonRules(sidebar) + '\n' + read('styles/contextPathsSuggestion.css');

  it('finds the shared button rules', () => {
    expect(unguarded(settingsButtonRules(sidebar))).toEqual(['--pm-primary', '--pm-primary-hover', '--pm-primary-text', '--pm-r-input']);
  });

  it('are declared on the sidebar root and on the full-tab frame', () => {
    const missing = unguarded(shared).flatMap((token) => [
      ...(declared(sidebar, token) ? [] : [`${token} (sidebar)`]),
      ...(declared(frame, token) ? [] : [`${token} (full tab)`])
    ]);
    expect(missing).toEqual([]);
  });
});
