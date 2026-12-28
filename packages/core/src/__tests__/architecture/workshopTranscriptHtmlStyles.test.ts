/**
 * The styled-HTML transcript promises to look like the Workshop thread. This
 * witness keeps that promise honest: every mirrored rule must match a
 * top-level rule in its source stylesheet, selector for selector and
 * declaration for declaration. Restyle the thread and this fails until the
 * export's copy follows.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  WORKSHOP_TRANSCRIPT_HTML_CSS,
  WORKSHOP_TRANSCRIPT_MIRRORED_STYLES
} from '@/application/services/workshop/export/WorkshopTranscriptHtmlStyles';

const WEBVIEW_ROOT = path.resolve(__dirname, '..', '..', 'presentation', 'webview');

interface CssRule {
  selector: string;
  declarations: string[];
}

/** Top-level rules only; nested at-rule bodies are skipped, comments removed. */
function topLevelRules(css: string): CssRule[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssRule[] = [];
  let depth = 0;
  let selectorStart = 0;
  let bodyStart = 0;
  let selector = '';
  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (character === '{') {
      if (depth === 0) {
        selector = source.slice(selectorStart, index);
        bodyStart = index + 1;
      }
      depth++;
    } else if (character === '}') {
      depth--;
      if (depth === 0) {
        if (!selector.trim().startsWith('@')) {
          rules.push({
            selector: normalizeSelector(selector),
            declarations: source
              .slice(bodyStart, index)
              .split(';')
              .map((declaration) => declaration.trim().replace(/\s+/g, ' '))
              .filter(Boolean)
          });
        }
        selectorStart = index + 1;
      }
    }
  }
  return rules;
}

function normalizeSelector(selector: string): string {
  return selector
    .split(',')
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .join(', ');
}

describe('styled-HTML transcript stylesheet', () => {
  it.each(WORKSHOP_TRANSCRIPT_MIRRORED_STYLES.map((layer) => [layer.source, layer] as const))(
    'mirrors %s verbatim',
    (_source, layer) => {
      const sourceRules = topLevelRules(
        fs.readFileSync(path.join(WEBVIEW_ROOT, layer.source), 'utf8')
      );
      const mirroredRules = topLevelRules(layer.css);

      expect(mirroredRules.length).toBeGreaterThan(0);
      const drifted = mirroredRules
        .filter((mirrored) => !sourceRules.some((candidate) =>
          candidate.selector === mirrored.selector &&
          JSON.stringify(candidate.declarations) === JSON.stringify(mirrored.declarations)
        ))
        .map((rule) => rule.selector);
      expect(drifted).toEqual([]);
    }
  );

  it('mirrors the stylesheets in the webview cascade order', () => {
    expect(WORKSHOP_TRANSCRIPT_MIRRORED_STYLES.map(({ source }) => source)).toEqual([
      'index.css',
      // The shared full-tab frame precedes the Workshop's own sheets (Lightbox Slice 1).
      'styles/fulltab/tokens.css',
      'styles/fulltab/shell.css',
      'styles/workshop/tokens.css',
      'styles/workshop/shell.css',
      'styles/workshop/session.css',
      'styles/workshop/reactions.css',
      'styles/workshop/drawings.css',
      'components/workshop/standingDirectiveRail.css'
    ]);
  });

  it('mirrors the thread rules that position the reaction footer and writer tapback', () => {
    const css = WORKSHOP_TRANSCRIPT_MIRRORED_STYLES.find(layer => layer.source === 'styles/workshop/reactions.css')?.css ?? '';
    const selectors = topLevelRules(css).map(rule => rule.selector);
    for (const rule of [
      '.pm-ws-reaction-corner',
      '.pm-ws-reaction-cluster',
      '.pm-ws-reaction-item-glyph',
      '.pm-ws-reaction-whole-label',
      '.pm-ws-turn-message-frame > .pm-ws-reaction-corner'
    ]) {
      expect(selectors).toContain(`[data-pm-surface="workshop"] ${rule}`);
    }
  });

  it('mirrors the rules that group one reply and fit its individual bubbles', () => {
    const shell = WORKSHOP_TRANSCRIPT_MIRRORED_STYLES.find(layer => layer.source === 'styles/workshop/shell.css');
    const selectors = topLevelRules(shell?.css ?? '').map(rule => rule.selector);
    expect(selectors).toContain('[data-pm-surface="workshop"] .pm-ws-turn-reply-group');
    expect(selectors).toContain('[data-pm-surface="workshop"] .pm-ws-turn-reply-part');
  });

  // Tailwind's base strips both, so a rule must bring them back on every screen that draws Markdown.
  it('numbers and bullets a list, and underlines a link, in the app and the export', () => {
    const rules = topLevelRules(WORKSHOP_TRANSCRIPT_MIRRORED_STYLES[0].css);
    const declarations = (selector: string) => rules.filter((rule) => rule.selector === selector).flatMap((rule) => rule.declarations);
    expect(declarations('.markdown-content ul')).toContain('list-style: disc');
    expect(declarations('.markdown-content ol')).toContain('list-style: decimal');
    expect(declarations('.markdown-content a')).toContain('text-decoration: underline');
  });

  it('carries the Workshop palette tokens the mirrored rules resolve against', () => {
    // Frame tokens and the Workshop's own tokens are separate layers since Lightbox Slice 1.
    const tokens = WORKSHOP_TRANSCRIPT_MIRRORED_STYLES
      .filter(({ source }) => source.endsWith('tokens.css'))
      .flatMap(({ css }) => topLevelRules(css));
    const used = new Set(
      [...WORKSHOP_TRANSCRIPT_HTML_CSS.matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1])
    );
    const defined = new Set([
      ...tokens.flatMap((rule) => rule.declarations.map((declaration) => declaration.split(':')[0])),
      '--spacing-xs', '--spacing-sm', '--spacing-md', '--spacing-lg', '--spacing-xl',
      // Optional status tokens: every use carries its literal fallback.
      '--pm-ok', '--pm-warn'
    ]);

    expect([...used].filter((token) => !defined.has(token))).toEqual([]);
  });

  it('loads nothing from the network', () => {
    expect(WORKSHOP_TRANSCRIPT_HTML_CSS).not.toMatch(/@import|url\(/i);
  });
});
