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

/**
 * The full tab's primary button is readable (PR #398 review P2): its label on
 * its fill, resting and hovered, holds WCAG's 4.5:1 for normal text. The
 * frame is pinned, so its tokens resolve to fixed colors here.
 */
describe('the full tab primary button label', () => {
  const frame = read('styles/fulltab/tokens.css');
  const declaration = (token: string): string => {
    const match = new RegExp(`${token}\\s*:\\s*([^;]+);`).exec(frame);
    if (!match) {
      throw new Error(`${token} is not declared on the full-tab frame`);
    }
    return match[1].trim();
  };
  /** A token's value, following var() to a hex color. */
  const color = (token: string): string => {
    const value = declaration(token);
    const reference = /^var\((--pm-[a-z0-9-]+)\)$/.exec(value);
    return reference ? color(reference[1]) : value;
  };
  const luminance = (hex: string): number => {
    const channels = (hex.match(/^#([0-9a-f]{6})$/i)?.[1].match(/../g) ?? []).map((pair) => parseInt(pair, 16) / 255);
    if (channels.length !== 3) {
      throw new Error(`${hex} is not a six-digit hex color`);
    }
    const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string): number => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };

  it('holds 4.5:1 on the fill, resting and hovered', () => {
    const label = color('--pm-primary-text');
    const ratios = {
      resting: Math.round(contrast(label, color('--pm-primary')) * 100) / 100,
      hovered: Math.round(contrast(label, color('--pm-primary-hover')) * 100) / 100
    };
    expect(ratios).toEqual({ resting: 5.32, hovered: 6.6 });
    expect(Math.min(ratios.resting, ratios.hovered)).toBeGreaterThanOrEqual(4.5);
  });
});
