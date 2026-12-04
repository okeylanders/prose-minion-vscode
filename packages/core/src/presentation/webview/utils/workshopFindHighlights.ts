import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { findFoldedMatches, foldSearchQuery } from '@shared/utils/foldedTextSearch';
import { workshopFindTextRuns } from '@shared/utils/workshopFindTextRuns';

export interface WorkshopFindMatches {
  query: string;
  hits: ReadonlyMap<string, number>;
  current?: { turnId: string; occurrence: number };
}

const domAdapter = {
  text: (node: Node) => node.nodeType === Node.TEXT_NODE ? node.nodeValue ?? '' : undefined,
  tag: (node: Node) => node instanceof Element ? node.localName : undefined,
  children: (node: Node) => node.childNodes,
  hasAttribute: (node: Node, name: string) => node instanceof Element && node.hasAttribute(name)
};

export function workshopFindHtmlTextRuns(container: Element) {
  return workshopFindTextRuns<Node>(container.childNodes, domAdapter);
}

/** Map folded matches to DOM ranges without changing React nodes or sanitized Markdown. */
function rangesForBody(body: Element, foldedQuery: string, limit: number): Range[] {
  const ranges: Range[] = [];
  const runs = body.hasAttribute('data-pm-find-writer')
    ? [[{ node: body.firstChild, text: body.textContent ?? '' }]]
    : workshopFindHtmlTextRuns(body);
  for (const run of runs) {
    const matches = findFoldedMatches(run.map(piece => piece.text).join(''), foldedQuery, limit - ranges.length);
    let piece = 0;
    let offset = 0;
    for (const match of matches) {
      while (offset + run[piece].text.length <= match.start) {
        offset += run[piece++].text.length;
      }
      const startNode = run[piece].node;
      const startOffset = match.start - offset;
      while (offset + run[piece].text.length < match.end) {
        offset += run[piece++].text.length;
      }
      const endNode = run[piece].node;
      if (startNode && endNode) {
        const range = body.ownerDocument.createRange();
        range.setStart(startNode, startOffset);
        range.setEnd(endNode, match.end - offset);
        ranges.push(range);
      }
    }
  }
  return ranges;
}

// Only product-owned body roots can participate. A Markdown link's attributes,
// an attachment pill, and markup inside a capability card never become roots.
const BODY_SELECTOR = [
  ':scope > .pm-ws-turn-message-frame > .pm-ws-turn-message > [data-pm-find-writer]',
  ':scope > .pm-ws-find-markdown',
  ':scope > .pm-ws-turn-reply-part > .pm-ws-find-markdown'
].join(', ');

export function workshopFindVisibleRanges(
  root: HTMLElement, query: string, hits: ReadonlyMap<string, number>
): Map<string, Range[]> {
  const found = new Map<string, Range[]>();
  const folded = foldSearchQuery(query, PROMPT_BUDGETS.workshopFindInChat.queryCharacters);
  for (const turn of root.querySelectorAll<HTMLElement>(':scope > [data-turn-id]')) {
    const id = turn.dataset.turnId!;
    const count = hits.get(id);
    if (!count) {
      continue;
    }
    const ranges: Range[] = [];
    for (const body of turn.querySelectorAll(BODY_SELECTOR)) {
      for (const range of rangesForBody(body, folded, count - ranges.length)) {
        ranges.push(range);
      }
    }
    found.set(id, ranges);
  }
  return found;
}
