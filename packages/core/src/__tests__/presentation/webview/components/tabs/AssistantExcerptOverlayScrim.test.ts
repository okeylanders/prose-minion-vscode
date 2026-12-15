/**
 * The Assistant's whole-file overlay is also the scrim over the excerpt box
 * (2.20, the overlay scrim feature, S1–S3). jsdom applies no stylesheet, so
 * these read the rules themselves: the scrim covers the box but never takes
 * a pointer event (typing still edits the excerpt), and High Contrast and
 * forced colors draw it solid, with no blur. The rendered checks live in
 * `docs/pr-reviews/evidence/assistant-excerpt-overlay-scrim/harness.cjs`.
 */
import * as fs from 'fs';
import * as path from 'path';

const css = fs.readFileSync(path.resolve(__dirname, '../../../../../presentation/webview/index.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

/** Every declaration block whose selector list names the overlay, with its selector. */
function overlayRules(): Array<{ selector: string; body: string }> {
  return [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .map((match) => ({ selector: match[1].trim(), body: match[2] }))
    .filter((rule) => /\.assistant-excerpt-file-overlay(?![-\w])/.test(rule.selector));
}

describe('Assistant excerpt overlay scrim', () => {
  it('covers the box with the inset color, blurred, and passes pointer events through', () => {
    const base = overlayRules().find((rule) => rule.selector === '.assistant-excerpt-file-overlay');
    expect(base).toBeDefined();
    expect(base!.body).toMatch(/background-color:\s*color-mix\([^;]*var\(--pm-inset\)/);
    expect(base!.body).toMatch(/(?<![-\w])backdrop-filter:\s*blur\(3px\)/);
    expect(base!.body).toMatch(/pointer-events:\s*none/);
  });

  it('never lets a later rule give the scrim pointer events', () => {
    for (const rule of overlayRules()) {
      const value = rule.body.match(/pointer-events:\s*([^;]+)/)?.[1].trim();
      if (value !== undefined && !/\.assistant-excerpt-file-overlay\s+\S/.test(rule.selector)) {
        expect(value).toBe('none');
      }
    }
  });

  it('draws a solid layer with no blur in High Contrast and forced colors', () => {
    const highContrast = overlayRules().find((rule) => rule.selector.includes('body.vscode-high-contrast '));
    expect(highContrast?.selector).toContain('body.vscode-high-contrast-light');
    expect(highContrast!.body).toMatch(/background-color:\s*var\(--vscode-editor-background,\s*Canvas\)/);
    expect(highContrast!.body).toMatch(/(?<![-\w])backdrop-filter:\s*none/);

    const forced = css.match(/@media \(forced-colors: active\)\s*\{\s*\.assistant-excerpt-file-overlay\s*\{([^}]*)\}/);
    expect(forced?.[1]).toMatch(/background-color:\s*Canvas/);
    expect(forced?.[1]).toMatch(/(?<![-\w])backdrop-filter:\s*none/);
  });
});
