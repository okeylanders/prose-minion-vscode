/**
 * Drawings in the styled-HTML transcript (ADR 2026-12-09 D6): the host's
 * `saxes` sanitizer holds a block to the same policy as the bubble, and the
 * page draws it only as a `data:` image under `img-src data:`.
 */

import {
  renderWorkshopTranscriptDrawing,
  sanitizeWorkshopTranscriptSvg
} from '@/application/services/workshop/export/WorkshopTranscriptDrawings';
import { renderWorkshopTranscriptMarkdownHtml } from '@/application/services/workshop/export/WorkshopTranscriptHtml';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const svg = (body: string, attrs = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"${attrs}>${body}</svg>`;

function drawn(source: string): string {
  const drawing = sanitizeWorkshopTranscriptSvg(source);
  if (drawing.kind !== 'drawn') throw new Error(`not drawn: ${drawing.reason}`);
  return drawing.svg;
}

describe('sanitizeWorkshopTranscriptSvg', () => {
  it('re-serializes a plain drawing with its namespace, size and title', () => {
    const drawing = sanitizeWorkshopTranscriptSvg(svg('<title>Alice at the dock</title><rect x="1" y="2" width="3" height="4"/>'));
    expect(drawing).toEqual({
      kind: 'drawn',
      alt: 'Alice at the dock',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">' +
        '<title>Alice at the dock</title><rect x="1" y="2" width="3" height="4"></rect></svg>'
    });
  });

  it('removes script, foreignObject, image, a and animation, with their content', () => {
    const out = drawn(svg([
      '<script>window.__pwned = true</script>',
      '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">Hidden HTML</div></foreignObject>',
      '<image href="https://attacker.example/beacon.png"/>',
      '<a href="https://attacker.example"><text>link</text></a>',
      '<animate attributeName="href" to="javascript:alert(1)"/>',
      '<rect width="5" height="5"/>'
    ].join('')));
    expect(out).not.toMatch(/script|foreignObject|Hidden HTML|<image|<a |<animate|attacker/i);
    expect(out).toContain('<rect');
  });

  it('removes event handlers and attributes outside the allowlist', () => {
    const out = drawn(svg('<rect width="5" onclick="alert(1)" data-x="1" inkscape:label="l" xmlns:inkscape="urn:i"/>', ' onload="alert(2)"'));
    expect(out).not.toMatch(/onclick|onload|alert|data-x|inkscape/);
  });

  it('keeps a fragment href (xlink written as href) and drops one to a URL', () => {
    const out = drawn(svg([
      '<path id="arc" d="M0 0"/>',
      '<text><textPath xlink:href="#arc" xmlns:xlink="http://www.w3.org/1999/xlink">ok</textPath></text>',
      '<text><textPath xlink:href="https://attacker.example/x#p" xmlns:xlink="http://www.w3.org/1999/xlink">bad</textPath></text>'
    ].join('')));
    expect(out).toContain('<textPath href="#arc">ok</textPath>');
    expect(out).not.toContain('attacker.example');
  });

  it('drops CSS that loads anything, in attributes and <style>', () => {
    const out = drawn(svg([
      '<style>@import url(https://attacker.example/a.css);</style>',
      '<style>.beat { fill: #7a3b1d }</style>',
      '<rect fill="url(#g)" style="fill: url(https://attacker.example/s)"/>',
      '<rect fill="url(https://attacker.example/f)"/>'
    ].join('')));
    expect(out).toContain('<style>.beat { fill: #7a3b1d }</style>');
    expect(out).toContain('fill="url(#g)"');
    expect(out).not.toContain('attacker.example');
    expect(out).not.toContain('@import');
  });

  it('escapes text and attribute values', () => {
    const out = drawn(svg('<text x="1" y="2">Alice &amp; &lt;Bob&gt;</text>'));
    expect(out).toContain('<text x="1" y="2">Alice &amp; &lt;Bob&gt;</text>');
  });

  it('refuses a block over the bound, or not well-formed', () => {
    expect(sanitizeWorkshopTranscriptSvg(svg(`<desc>${'x'.repeat(PROMPT_BUDGETS.workshopDrawings.svgBytes)}</desc>`)))
      .toEqual({ kind: 'not-drawn', reason: 'too-large' });
    expect(sanitizeWorkshopTranscriptSvg('<svg><rect></svg>')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
    expect(sanitizeWorkshopTranscriptSvg('<div/>')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
    expect(sanitizeWorkshopTranscriptSvg('<svg>&nbsp;</svg>')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
  });
});

describe('a drawing in the exported page', () => {
  it('draws a top-level svg fence as a data: image, with the prose around it', () => {
    const html = renderWorkshopTranscriptMarkdownHtml(
      `Before.\n\n\`\`\`svg\n${svg('<script>x</script><circle r="4"/>')}\n\`\`\`\n\nAfter [link][r].\n\n[r]: https://example.com`
    );
    expect(html).toMatch(/<figure class="pm-ws-drawing" data-pm-drawing="svg"><img src="data:image\/svg\+xml;charset=utf-8,[^"]+" alt="Drawing"><\/figure>/);
    expect(html).toContain('<p>Before.</p>');
    expect(html).toContain('<a href="https://example.com/"');
    expect(html).not.toMatch(/<svg|<script/);
  });

  it('keeps a block it cannot draw as escaped code with the host line', () => {
    expect(renderWorkshopTranscriptDrawing('<svg><rect></svg>')).toBe(
      '<div class="pm-ws-drawing-fallback"><pre><code class="language-svg">&lt;svg&gt;&lt;rect&gt;&lt;/svg&gt;</code></pre>' +
      '<p class="pm-ws-drawing-note">Not drawn: this drawing couldn&#39;t be read as SVG.</p></div>'.replace('&#39;', "'")
    );
  });

  it('leaves Markdown images and a nested fence as before', () => {
    const html = renderWorkshopTranscriptMarkdownHtml(`![beacon](https://attacker.example/b.png)\n\n- item\n\n  \`\`\`svg\n  <svg/>\n  \`\`\``);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('attacker.example');
    expect(html).toContain('<code class="language-svg">');
  });
});
