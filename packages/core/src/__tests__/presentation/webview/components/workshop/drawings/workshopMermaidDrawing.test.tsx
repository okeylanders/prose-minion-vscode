/**
 * @jest-environment jsdom
 */

/**
 * A ` ```mermaid ` block (ADR 2026-12-09 D7): Mermaid loads on demand at the
 * strict level with its directives locked; only writer types render; the SVG
 * it returns is sanitized and shown as a host-supplied image, never inserted.
 */

import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';

const mermaid = {
  initialize: jest.fn(),
  detectType: jest.fn(),
  render: jest.fn()
};
jest.mock('mermaid', () => ({ __esModule: true, default: mermaid }));

import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { WORKSHOP_REPLY_FENCED_BLOCKS } from '@components/workshop/drawings/workshopReplyFencedBlocks';
import { drawWorkshopMermaid, renderWorkshopMermaid, WORKSHOP_MERMAID_LOCKED_KEYS } from '@components/workshop/drawings/workshopMermaidDrawing';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const HOSTILE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" id="m" width="100%" viewBox="0 0 120 40" style="max-width: 120px;">' +
  '<style>#m .node rect { fill: #eee; }</style><script>window.__pwned = 1</script>' +
  '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">html label</div></foreignObject>' +
  '<g class="node"><rect width="50" height="20" onclick="alert(1)"/><text>Alice</text></g></svg>';

beforeEach(() => {
  mermaid.detectType.mockReset().mockReturnValue('flowchart-v2');
  mermaid.render.mockReset().mockResolvedValue({ svg: HOSTILE_SVG });
});

describe('renderWorkshopMermaid', () => {
  it('initializes Mermaid once, strict, with plain-text labels and its directives locked', async () => {
    await renderWorkshopMermaid('flowchart LR\n A --> B');
    await renderWorkshopMermaid('flowchart LR\n B --> C');
    expect(mermaid.initialize).toHaveBeenCalledTimes(1);
    const config = mermaid.initialize.mock.calls[0][0];
    expect(config).toMatchObject({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false, flowchart: { htmlLabels: false } });
    expect(config.secure).toBe(WORKSHOP_MERMAID_LOCKED_KEYS);
    expect(config.secure).toEqual(expect.arrayContaining(['securityLevel', 'htmlLabels', 'flowchart', 'themeCSS', 'theme']));
  });

  it('locks the label sanitizer\'s config and every writer type\'s block, where a per-type htmlLabels lives (release review P3-4)', () => {
    expect(WORKSHOP_MERMAID_LOCKED_KEYS).toEqual(expect.arrayContaining([
      'dompurifyConfig', 'flowchart', 'sequence', 'state', 'timeline', 'mindmap', 'quadrantChart', 'journey'
    ]));
  });

  it('falls back after the render wait when Mermaid never answers (release review P3-6)', async () => {
    jest.useFakeTimers();
    try {
      mermaid.render.mockReturnValue(new Promise(() => undefined));
      const settled = jest.fn();
      void renderWorkshopMermaid('flowchart LR\n A --> B').then(settled);
      await jest.advanceTimersByTimeAsync(PROMPT_BUDGETS.workshopDrawings.renderWaitMs - 1);
      expect(settled).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(settled).toHaveBeenCalledWith({ kind: 'not-drawn', reason: 'not-rendered' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('refuses a block over the character bound before loading anything', async () => {
    const result = await renderWorkshopMermaid('x'.repeat(PROMPT_BUDGETS.workshopDrawings.mermaidCharacters + 1));
    expect(result).toEqual({ kind: 'not-drawn', reason: 'too-long-diagram' });
    expect(mermaid.detectType).not.toHaveBeenCalled();
  });

  it('refuses a diagram type a writer build does not ship', async () => {
    mermaid.detectType.mockReturnValue('pie');
    expect(await renderWorkshopMermaid('pie\n "a": 1')).toEqual({ kind: 'not-drawn', reason: 'unsupported-diagram' });
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('says a block it cannot read or render', async () => {
    mermaid.detectType.mockImplementation(() => { throw new Error('No diagram type detected'); });
    expect(await renderWorkshopMermaid('hello')).toEqual({ kind: 'not-drawn', reason: 'unreadable' });
    mermaid.detectType.mockReturnValue('sequence');
    mermaid.render.mockRejectedValue(new Error('Parse error'));
    expect(await renderWorkshopMermaid('sequenceDiagram\n A->>')).toEqual({ kind: 'not-drawn', reason: 'not-rendered' });
  });
});

describe('drawWorkshopMermaid', () => {
  it('sanitizes the rendered SVG into a data: image, sized from its viewBox', async () => {
    const drawing = await drawWorkshopMermaid('flowchart LR\n A --> B');
    expect(drawing.kind).toBe('drawn');
    if (drawing.kind !== 'drawn') return;
    const svg = decodeURIComponent(drawing.image.uri.split(',')[1]);
    expect(svg).not.toMatch(/script|foreignObject|html label|onclick|__pwned/);
    expect(svg).toContain('<style>#m .node rect { fill: #eee; }</style>');
    expect(svg).toContain('width="120"');
    expect(svg).not.toContain('100%');
  });

  it('draws a label with a non-breaking space, which Mermaid writes as an HTML entity (release review P3-8)', async () => {
    mermaid.render.mockResolvedValue({ svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 20"><text>Mad&nbsp;Hatter</text></svg>' });
    const drawing = await drawWorkshopMermaid('flowchart LR\n A["Mad Hatter"]');
    expect(drawing.kind).toBe('drawn');
    if (drawing.kind !== 'drawn') return;
    expect(decodeURIComponent(drawing.image.uri.split(',')[1])).toMatch(/Mad(\u00a0|&#160;|&#xa0;)Hatter/i);
  });
});

describe('a diagram in the bubble', () => {
  it('shows a placeholder, then one host-supplied image and no live SVG', async () => {
    const { container } = render(
      <MarkdownRenderer content={'The beats:\n\n```mermaid\nflowchart LR\n  A --> B\n```'} fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
    );
    expect(screen.getByText('Drawing the diagram…')).toBeTruthy();
    await waitFor(() => expect(container.querySelector('[data-pm-drawing="mermaid"] img')).not.toBeNull());
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.textContent).toContain('The beats:');
  });

  it('shows an unsupported type as the code it was, with the host line', async () => {
    mermaid.detectType.mockReturnValue('gantt');
    const { container } = render(
      <MarkdownRenderer content={'```mermaid\ngantt\n  title Plan\n```'} fencedBlocks={WORKSHOP_REPLY_FENCED_BLOCKS} />
    );
    await waitFor(() => expect(container.querySelector('.pm-ws-drawing-fallback')).not.toBeNull());
    expect(container.querySelector('pre code.language-mermaid')?.textContent).toBe('gantt\n  title Plan');
    expect(container.querySelector('.pm-ws-drawing-note')?.textContent).toMatch(/^Not drawn: Prose Minion draws flowcharts/);
  });
});
