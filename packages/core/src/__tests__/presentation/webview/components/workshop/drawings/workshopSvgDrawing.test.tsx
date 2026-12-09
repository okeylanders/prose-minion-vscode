/**
 * @jest-environment jsdom
 */

/**
 * A persona's ` ```svg ` block in the bubble (ADR 2026-12-09 D2, D3): hostile
 * content is removed, what is left is drawn only as a `data:` image, and a
 * block over the bound or not well-formed stays the code it was with a host
 * line. The Markdown no-images rule is unchanged around it.
 */

import * as React from 'react';
import { render } from '@testing-library/react';
import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { WORKSHOP_REPLY_FENCED_BLOCKS } from '@components/workshop/drawings/workshopReplyFencedBlocks';
import { drawWorkshopSvg } from '@components/workshop/drawings/workshopSvgDrawing';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const decoded = (uri: string): string => decodeURIComponent(uri.replace('data:image/svg+xml;charset=utf-8,', ''));

function drawnSvg(source: string): string {
  const drawing = drawWorkshopSvg(source);
  if (drawing.kind !== 'drawn') throw new Error(`not drawn: ${drawing.reason}`);
  expect(drawing.image.uri.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
  return decoded(drawing.image.uri);
}

const svg = (body: string, attrs = ''): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"${attrs}>${body}</svg>`;

describe('drawWorkshopSvg', () => {
  it('draws a plain drawing as a data: image, sized from its viewBox, with its title as alt text', () => {
    const drawing = drawWorkshopSvg(svg('<title>Alice  walks\nto the dock</title><rect x="10" y="10" width="50" height="20" fill="#336"/>'));
    expect(drawing.kind).toBe('drawn');
    if (drawing.kind !== 'drawn') return;
    expect(drawing.alt).toBe('Alice walks to the dock');
    const out = decoded(drawing.image.uri);
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(out).toContain('width="200"');
    expect(out).toContain('height="100"');
    expect(out).toContain('<rect');
  });

  it('draws an SVG written without xmlns', () => {
    expect(drawnSvg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>')).toContain('<circle');
  });

  it('removes script, foreignObject, image, a and animation, with their content', () => {
    const out = drawnSvg(svg([
      '<script>window.__pwned = true</script>',
      '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">Hidden HTML</div></foreignObject>',
      '<image href="https://attacker.example/beacon.png" width="10" height="10"/>',
      '<a href="https://attacker.example"><text>link</text></a>',
      '<animate attributeName="href" to="javascript:alert(1)"/>',
      '<set attributeName="fill" to="red"/>',
      '<rect width="5" height="5"/>'
    ].join('')));
    expect(out).not.toMatch(/script|foreignObject|Hidden HTML|<image|<a |<animate|<set|attacker/i);
    expect(out).toContain('<rect');
  });

  it('removes event handlers', () => {
    const out = drawnSvg(svg('<rect width="5" height="5" onclick="alert(1)" onload="alert(2)"/>', ' onload="alert(3)"'));
    expect(out).not.toMatch(/onclick|onload|alert/);
  });

  it('keeps href only as a same-document fragment, and drops xlink:href to a URL', () => {
    const out = drawnSvg(svg([
      '<path id="arc" d="M10 80 Q 100 0 190 80"/>',
      '<text><textPath href="#arc">along the arc</textPath></text>',
      '<text><textPath xlink:href="https://attacker.example/x.svg#p" xmlns:xlink="http://www.w3.org/1999/xlink">bad</textPath></text>'
    ].join('')));
    expect(out).toContain('href="#arc"');
    expect(out).not.toContain('attacker.example');
  });

  it('keeps url(#id) but drops a CSS url() that loads anything, in attributes and style', () => {
    const out = drawnSvg(svg([
      '<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs>',
      '<rect width="5" height="5" fill="url(#g)"/>',
      '<rect width="6" height="6" fill="url(https://attacker.example/fill)"/>',
      '<rect width="7" height="7" style="fill: url(https://attacker.example/style)"/>',
      '<rect width="8" height="8" style="fill: #900"/>'
    ].join('')));
    expect(out).toContain('fill="url(#g)"');
    expect(out).toContain('style="fill: #900"');
    expect(out).not.toContain('attacker.example');
  });

  it('removes a <style> element that loads anything, and keeps one that loads nothing', () => {
    const loads = drawnSvg(svg('<style>@import url(https://attacker.example/a.css); rect { fill: red }</style><rect width="5" height="5"/>'));
    expect(loads).not.toContain('<style');
    expect(loads).not.toContain('attacker.example');
    const escaped = drawnSvg(svg('<style>rect { background: u\\72 l(https://attacker.example/b) }</style>'));
    expect(escaped).not.toContain('attacker.example');
    const plain = drawnSvg(svg('<style>.beat { fill: #7a3b1d }</style><rect class="beat" width="5" height="5"/>'));
    expect(plain).toContain('<style>.beat { fill: #7a3b1d }</style>');
  });

  it('refuses a block over the byte bound', () => {
    const big = svg(`<desc>${'x'.repeat(PROMPT_BUDGETS.workshopDrawings.svgBytes)}</desc>`);
    expect(drawWorkshopSvg(big)).toEqual({ kind: 'not-drawn', reason: 'too-large' });
  });

  it('refuses a block that is not well-formed SVG', () => {
    expect(drawWorkshopSvg('<svg><rect></svg>')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
    expect(drawWorkshopSvg('<div>not a drawing</div>')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
    expect(drawWorkshopSvg('<svg xmlns="http://www.w3.org/1999/xhtml"></svg>')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
  });
});

describe('a drawing in the bubble', () => {
  const reply = (block: string): string => `Here is the arc.\n\n\`\`\`svg\n${block}\n\`\`\`\n\nAnd the reason.`;

  it('draws the block as one host-supplied image, never live SVG markup', () => {
    const { container } = render(
      <MarkdownRenderer content={reply(svg('<script>window.__pwned=1</script><circle cx="5" cy="5" r="4"/>'))}
        fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
    );
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute('data-pm-image-kind')).toBe('drawing');
    expect(images[0].getAttribute('src')?.startsWith('data:image/svg+xml')).toBe(true);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('Here is the arc.');
    expect(container.textContent).toContain('And the reason.');
  });

  it('shows a block it cannot draw as the code it was, with the host line', () => {
    const { container } = render(
      <MarkdownRenderer content={reply('<svg><rect></svg>')} fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('pre code.language-svg')?.textContent).toBe('<svg><rect></svg>');
    expect(container.querySelector('.pm-ws-drawing-note')?.textContent).toBe("Not drawn: this drawing couldn't be read as SVG.");
  });

  it('says the bound in KB for a block over it', () => {
    const big = svg(`<desc>${'x'.repeat(PROMPT_BUDGETS.workshopDrawings.svgBytes)}</desc>`);
    const { container } = render(<MarkdownRenderer content={reply(big)} fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />);
    expect(container.querySelector('.pm-ws-drawing-note')?.textContent)
      .toBe('Not drawn: this drawing is larger than the 32 KB Prose Minion draws.');
  });

  it('still strips Markdown images and raw HTML images beside a drawing', () => {
    const { container } = render(
      <MarkdownRenderer
        content={`![beacon](https://attacker.example/md.png)\n\n<img src="https://attacker.example/raw.png">\n\n${reply(svg('<rect width="5" height="5"/>'))}`}
        fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
    );
    const images = Array.from(container.querySelectorAll('img'));
    expect(images.map((image) => image.getAttribute('data-pm-image-kind'))).toEqual(['drawing']);
    expect(container.innerHTML).not.toContain('attacker.example');
  });

  it('leaves a fence nested in a list as code', () => {
    const { container } = render(
      <MarkdownRenderer content={`- a list\n\n  \`\`\`svg\n  ${svg('<rect width="5" height="5"/>')}\n  \`\`\``}
        fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('code')).not.toBeNull();
  });
});
