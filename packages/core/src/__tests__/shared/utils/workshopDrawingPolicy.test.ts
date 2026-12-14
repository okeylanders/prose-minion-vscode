import {
  workshopDrawingAlt,
  workshopDrawingAttributeAllowed,
  workshopDrawingBytes,
  workshopDrawingCssLoadsNothing,
  workshopDrawingDataUri,
  workshopDrawingIntrinsicSize,
  workshopDrawingNotDrawnLine,
  workshopDrawingUrlsAreFragments
} from '@shared/utils/workshopDrawingPolicy';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

describe('the drawing policy (ADR 2026-12-09 D2)', () => {
  it('counts UTF-8 bytes', () => {
    expect(workshopDrawingBytes('abc')).toBe(3);
    expect(workshopDrawingBytes('é')).toBe(2);
    expect(workshopDrawingBytes('—')).toBe(3);
    expect(workshopDrawingBytes('🎨')).toBe(4);
  });

  it('accepts only same-document url() references', () => {
    expect(workshopDrawingUrlsAreFragments('url(#g)')).toBe(true);
    expect(workshopDrawingUrlsAreFragments("url( '#g' ) red")).toBe(true);
    expect(workshopDrawingUrlsAreFragments('url(https://attacker.example/x)')).toBe(false);
    expect(workshopDrawingUrlsAreFragments('URL (data:image/png;base64,AA)')).toBe(false);
    expect(workshopDrawingUrlsAreFragments('url(#g) url(x.png)')).toBe(false);
  });

  it.each([
    ['@import "a.css";'],
    ['@font-face { src: local(x) }'],
    ['rect { background: image-set("a.png" 1x) }'],
    ['rect { background: u\\72 l(x) }'],
    ['rect { width: expression(alert(1)) }'],
    ['rect { fill: url(x.svg#a) }']
  ])('refuses CSS that loads something: %s', (css) => {
    expect(workshopDrawingCssLoadsNothing(css)).toBe(false);
  });

  it('keeps CSS that loads nothing', () => {
    expect(workshopDrawingCssLoadsNothing('.a { fill: url(#g); stroke: #333 }')).toBe(true);
  });

  it('checks attributes by name and value', () => {
    expect(workshopDrawingAttributeAllowed('viewBox', '0 0 1 1')).toBe(true);
    expect(workshopDrawingAttributeAllowed('onclick', 'x')).toBe(false);
    expect(workshopDrawingAttributeAllowed('data-x', '1')).toBe(false);
    expect(workshopDrawingAttributeAllowed('href', '#arc')).toBe(true);
    expect(workshopDrawingAttributeAllowed('href', 'https://attacker.example')).toBe(false);
    expect(workshopDrawingAttributeAllowed('xlink:href', 'javascript:alert(1)')).toBe(false);
    expect(workshopDrawingAttributeAllowed('fill', 'url(#g)')).toBe(true);
    expect(workshopDrawingAttributeAllowed('fill', 'url(http://x)')).toBe(false);
    expect(workshopDrawingAttributeAllowed('style', 'fill: red')).toBe(true);
    expect(workshopDrawingAttributeAllowed('style', 'fill: url(http://x)')).toBe(false);
  });

  it('sizes a root from its viewBox only when it has no width', () => {
    expect(workshopDrawingIntrinsicSize(null, '0 0 320 120')).toEqual({ width: '320', height: '120' });
    expect(workshopDrawingIntrinsicSize('100', '0 0 320 120')).toBeUndefined();
    expect(workshopDrawingIntrinsicSize(null, '0 0 0 120')).toBeUndefined();
    expect(workshopDrawingIntrinsicSize(null, 'bad')).toBeUndefined();
  });

  it('takes alt text from the title, one line and bounded', () => {
    expect(workshopDrawingAlt(undefined)).toBe('Drawing');
    expect(workshopDrawingAlt('  ')).toBe('Drawing');
    const long = workshopDrawingAlt('a'.repeat(500));
    expect(long).toHaveLength(PROMPT_BUDGETS.workshopDrawings.altCharacters);
    expect(long.endsWith('…')).toBe(true);
  });

  it('makes a data: URI, never a network address', () => {
    expect(workshopDrawingDataUri('<svg/>')).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E');
  });

  it('words each refusal', () => {
    expect(workshopDrawingNotDrawnLine('too-large')).toBe('Not drawn: this drawing is larger than the 32 KB Prose Minion draws.');
    expect(workshopDrawingNotDrawnLine('unreadable')).toBe("Not drawn: this drawing couldn't be read as SVG.");
  });
});
