/**
 * The full tabs' follow mode stays readable (#80; ADR 2026-10-19 D2 addendum
 * of 2026-12-10). Follow mode derives the tabs' surfaces from the VS Code
 * theme's editor background with `color-mix` and keeps the brand's status
 * colours, which were drawn for a dark backdrop. This test reads the mixes
 * and the light-theme variants from the stylesheets, computes the surfaces
 * for real theme anchors (Chromium's oklab mix), and holds:
 *
 * - on a light theme, every text-colour variant at 4.5:1 on the backdrop and
 *   its first two surfaces, and each identity colour (dots, rings, bars) at
 *   3:1;
 * - on a dark theme, every text colour at 4.5:1 on the same surfaces;
 * - the theme's text at 4.5:1 on the derived surfaces, so the ramp never
 *   washes out the theme's own foreground;
 * - the primary button's label at 4.5:1, with VS Code's default themes'
 *   button colours and with follow mode's coral fallback;
 * - a link in rendered Markdown at 4.5:1 on every surface that draws one, the
 *   sidebar's result box included, in both palettes.
 */
import * as fs from 'fs';
import * as path from 'path';

const WEBVIEW = path.join(__dirname, '../../presentation/webview');
const read = (file: string) => fs.readFileSync(path.join(WEBVIEW, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

type Rgb = [number, number, number];

const hex = (value: string): Rgb => {
  const digits = /^#([0-9a-f]{6})$/i.exec(value.trim())?.[1];
  if (!digits) throw new Error(`${value} is not a six-digit hex colour`);
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16) / 255) as Rgb;
};
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const toOklab = (rgb: Rgb): Rgb => {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
};
const fromOklab = ([L, a, b]: Rgb): Rgb => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ].map((c) => Math.min(1, Math.max(0, fromLinear(c)))) as Rgb;
};
/** `color-mix(in oklab, a p%, b)`. */
const mixOklab = (a: Rgb, b: Rgb, p: number): Rgb => {
  const [x, y] = [toOklab(a), toOklab(b)];
  return fromOklab(x.map((v, i) => v * p + y[i] * (1 - p)) as Rgb);
};
const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** The declarations of the rule whose selector list starts with `selector`. */
function block(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`no rule for ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries(
    body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const at = d.indexOf(':');
      return [d.slice(0, at).trim(), d.slice(at + 1).trim()];
    })
  );
}

const frame = read('styles/fulltab/tokens.css');
const warmDark = block(frame, '[data-pm-frame="fulltab"] {');
const follow = block(frame, '[data-pm-frame="fulltab"][data-pm-theme="follow"] {');
const followLight = block(frame, 'body.vscode-light [data-pm-frame="fulltab"][data-pm-theme="follow"]');
const workshop = read('styles/workshop/tokens.css');
const identity = block(workshop, '[data-pm-surface="workshop"] {');
const identityLight = block(workshop, 'body.vscode-light [data-pm-surface="workshop"][data-pm-theme="follow"]');
const lightbox = read('styles/lightbox/tokens.css');
const lightboxBase = block(lightbox, '[data-pm-surface="lightbox"] {');
const lightboxLight = block(lightbox, 'body.vscode-light [data-pm-surface="lightbox"][data-pm-theme="follow"]');
const opinion = read('styles/lightbox/opinion.css');
const opinionBase = block(opinion, '[data-pm-surface="lightbox"] {');
const opinionLight = block(opinion, 'body.vscode-light [data-pm-surface="lightbox"][data-pm-theme="follow"]');

/** Follow mode's surfaces for an anchor, from the stylesheet's own mixes. */
function followSurfaces(anchor: Rgb): Record<'bg' | 'surface' | 'surface-2', Rgb> {
  const warm = hex(warmDark['--pm-warm']);
  const share = (token: string): number => {
    const match = /^color-mix\(in oklab, var\(--pm-anchor\) (\d+)%, var\(--pm-warm\)\)$/.exec(follow[token] ?? '');
    if (!match) throw new Error(`${token} is not an oklab mix of the anchor and the warm hue: ${follow[token]}`);
    return Number(match[1]) / 100;
  };
  expect(follow['--pm-bg']).toBe('var(--pm-anchor)');
  return {
    bg: anchor,
    surface: mixOklab(anchor, warm, share('--pm-surface')),
    'surface-2': mixOklab(anchor, warm, share('--pm-surface-2'))
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

// Editor backgrounds and foregrounds of VS Code's own themes.
const LIGHT_THEMES = { 'Light Modern': ['#ffffff', '#3b3b3b'], 'Light+': ['#ffffff', '#000000'], 'Quiet Light': ['#f5f5f5', '#333333'] } as const;
const DARK_THEMES = { 'Dark Modern': ['#1f1f1f', '#cccccc'], 'Dark+': ['#1e1e1e', '#d4d4d4'] } as const;

const TEXT_VARIANTS = [
  ...['--pm-accent-hi', '--pm-amber', '--pm-green', '--pm-red', '--pm-blue', '--pm-pink', '--pm-err', '--pm-warning']
    .map((token) => [token, followLight[token], follow[token] ?? warmDark[token]] as const),
  ['--pm-lb-read', lightboxLight['--pm-lb-read'], lightboxBase['--pm-lb-read']] as const,
  ['--pm-lb-opinion', opinionLight['--pm-lb-opinion'], opinionBase['--pm-lb-opinion']] as const
];

describe('follow mode on a light theme', () => {
  it.each(Object.entries(LIGHT_THEMES))('holds every text-colour variant at 4.5:1 on %s', (_name, [anchor]) => {
    const surfaces = followSurfaces(hex(anchor));
    const short = TEXT_VARIANTS.flatMap(([token, value]) =>
      Object.entries(surfaces)
        .map(([surface, rgb]) => [`${token} on ${surface}`, round(contrast(hex(value), rgb))] as const)
        .filter(([, ratio]) => ratio < 4.5)
    );
    expect(short).toEqual([]);
  });

  it.each(Object.entries(LIGHT_THEMES))('holds each identity colour at 3:1 on %s', (_name, [anchor]) => {
    const surfaces = followSurfaces(hex(anchor));
    const slots = Object.keys(identity).filter((token) => token.startsWith('--pm-identity-'));
    expect(slots).toHaveLength(12);
    const short = slots.flatMap((token) =>
      Object.entries(surfaces)
        .map(([surface, rgb]) => [`${token} on ${surface}`, round(contrast(hex(identityLight[token]), rgb))] as const)
        .filter(([, ratio]) => ratio < 3)
    );
    expect(short).toEqual([]);
  });

  it('turns the light ink of washes dark, and every triplet matches its colour', () => {
    expect(followLight['--pm-hi-rgb']).toBe('0, 0, 0');
    for (const name of ['accent-hi', 'amber', 'green', 'red', 'blue', 'pink']) {
      const triplet = followLight[`--pm-${name}-rgb`].split(',').map((c) => Number(c.trim()) / 255);
      expect(triplet.map((c) => Math.round(c * 255))).toEqual(hex(followLight[`--pm-${name}`]).map((c) => Math.round(c * 255)));
    }
  });
});

describe('follow mode on a dark theme', () => {
  it.each(Object.entries(DARK_THEMES))('holds every text colour at 4.5:1 on %s', (_name, [anchor]) => {
    const surfaces = followSurfaces(hex(anchor));
    const short = TEXT_VARIANTS.flatMap(([token, , dark]) =>
      Object.entries(surfaces)
        .map(([surface, rgb]) => [`${token} on ${surface}`, round(contrast(hex(dark), rgb))] as const)
        .filter(([, ratio]) => ratio < 4.5)
    );
    expect(short).toEqual([]);
  });

  it('changes no warm-dark value: the follow block alone carries the lighter shades', () => {
    expect(warmDark['--pm-pink']).toBe('#e0589e');
    expect(warmDark['--pm-err']).toBe('#e05a4e');
  });
});

describe('the theme’s text on follow mode’s surfaces', () => {
  it.each(Object.entries({ ...LIGHT_THEMES, ...DARK_THEMES }))('holds 4.5:1 on %s', (_name, [anchor, foreground]) => {
    const surfaces = followSurfaces(hex(anchor));
    for (const rgb of Object.values(surfaces)) {
      expect(contrast(hex(foreground), rgb)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the sidebar’s warning colour', () => {
  const css = read('index.css');
  const base = /--pm-warning:\s*(#[0-9a-f]{6});/i.exec(css)?.[1] ?? '';
  const light = block(css, 'body.vscode-light .app-container[data-pm-theme="follow"],\nbody.vscode-high-contrast-light .app-container[data-pm-theme="follow"] { --pm-warning')['--pm-warning'];
  it.each([...Object.entries(LIGHT_THEMES).map(([name, [anchor]]) => [name, anchor, light] as const),
    ...Object.entries(DARK_THEMES).map(([name, [anchor]]) => [name, anchor, base] as const)])('holds 4.5:1 on %s', (_name, anchor, value) => {
    for (const rgb of Object.values(followSurfaces(hex(anchor)))) { expect(contrast(hex(value), rgb)).toBeGreaterThanOrEqual(4.5); }
  });
});

describe('a link in rendered Markdown', () => {
  const sidebarCss = read('index.css');
  const link = /^color-mix\(in oklab, var\(--pm-accent\) (\d+)%, var\(--pm-text\)\)$/
    .exec(block(sidebarCss, '.markdown-content a {').color);
  /** The well a sidebar result sits in: the anchor, toward black. */
  const wellShare = Number(/--pm-inset:\s*color-mix\(in oklab, var\(--pm-anchor\) (\d+)%, #000\)/.exec(sidebarCss)?.[1]) / 100;
  const warmAnchor = /--pm-anchor:\s*(#[0-9a-f]{6});/i.exec(sidebarCss)?.[1] ?? '';
  const warmText = /--pm-text:\s*(#[0-9a-f]{6});/i.exec(sidebarCss)?.[1] ?? '';

  it.each(Object.entries({ ...LIGHT_THEMES, ...DARK_THEMES, 'High Contrast': ['#000000', '#ffffff'], 'High Contrast Light': ['#ffffff', '#292929'], 'the warm-dark palette': [warmAnchor, warmText] }))(
    'holds 4.5:1 on %s', (_name, [anchor, foreground]) => {
      const color = mixOklab(hex(warmDark['--pm-accent']), hex(foreground), Number(link?.[1]) / 100);
      const surfaces = { ...followSurfaces(hex(anchor)), well: mixOklab(hex(anchor), [0, 0, 0], wellShare) };
      const short = Object.entries(surfaces)
        .map(([surface, rgb]) => [surface, round(contrast(color, rgb))] as const)
        .filter(([, ratio]) => !(ratio >= 4.5));
      expect(short).toEqual([]);
    });
});

describe('the primary button in follow mode', () => {
  it('reads the theme’s button, and falls back to coral with the frame’s dark ink', () => {
    expect(follow['--pm-primary']).toBe('var(--vscode-button-background, var(--pm-accent))');
    expect(follow['--pm-primary-text']).toMatch(/^var\(--vscode-button-foreground, #[0-9a-f]{6}\)$/i);
    const fallbackLabel = /, (#[0-9a-f]{6})\)$/i.exec(follow['--pm-primary-text'])![1];
    expect(round(contrast(hex(fallbackLabel), hex(warmDark['--pm-accent'])))).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['Dark Modern', '#0078d4', '#ffffff'],
    ['Light Modern', '#005fb8', '#ffffff'],
    ['Dark+', '#0e639c', '#ffffff'],
    ['Light+', '#007acc', '#ffffff']
  ])('holds 4.5:1 with %s’s button', (_name, fill, label) => {
    expect(contrast(hex(label), hex(fill))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('follow mode on a high-contrast theme', () => {
  const highContrast = block(frame, 'body.vscode-high-contrast [data-pm-frame="fulltab"][data-pm-theme="follow"],');

  it('draws every hairline with the theme’s contrast border and every surface on its backdrop', () => {
    for (const token of ['--pm-border', '--pm-border-soft', '--pm-border-2']) {
      expect(highContrast[token]).toMatch(/^var\(--vscode-contrastBorder,/);
    }
    for (const token of ['--pm-surface', '--pm-surface-2', '--pm-surface-3', '--pm-inset']) {
      expect(highContrast[token]).toBe('var(--pm-anchor)');
    }
  });

  it('rings focus with the theme’s focus border, in dark and light high contrast alike', () => {
    expect(highContrast['--pm-focus']).toMatch(/^var\(--vscode-focusBorder,/);
    expect(frame).toMatch(/body\.vscode-high-contrast \[data-pm-frame="fulltab"\]\[data-pm-theme="follow"\] :focus-visible,\s*body\.vscode-high-contrast-light \[data-pm-frame="fulltab"\]\[data-pm-theme="follow"\] :focus-visible \{\s*outline: 1px solid var\(--pm-focus\);/);
  });
});
