import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

/** Reject unbounded wire input before counting Unicode code points in the small remaining case. */
export function isWorkshopFindQueryLengthValid(query: string): boolean {
  const limit = PROMPT_BUDGETS.workshopFindInChat.queryCharacters;
  if (query.length <= limit) { return true; }
  if (query.length > 2 * limit) { return false; }
  return Array.from(query).length <= limit;
}

/** Both the host's parsed HTML and the webview's drawn bubble use this same reading order. */
export interface WorkshopFindTextAdapter<Node> {
  text(node: Node): string | undefined;
  tag(node: Node): string | undefined;
  children(node: Node): Iterable<Node>;
  hasAttribute(node: Node, name: string): boolean;
}

export interface WorkshopFindTextFragment<Node> {
  node: Node;
  /** Original node text, including whitespace, for placing folded ranges across inline elements. */
  text: string;
}

const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'caption', 'dd', 'details', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'td', 'th', 'tr', 'ul'
]);
/** Elements with no drawn text, including subtrees the Markdown renderer removes. Never search their attributes. */
const NO_TEXT = new Set([
  'annotation-xml', 'audio', 'base', 'canvas', 'datalist', 'desc', 'embed', 'foreignobject',
  'head', 'iframe', 'img', 'input', 'link', 'math', 'meta', 'mi', 'mn', 'mo', 'ms', 'mtext',
  'noembed', 'noframes', 'noscript', 'plaintext', 'rp', 'script', 'selectedcontent', 'style',
  'svg', 'template', 'title', 'video', 'xmp'
]);

/** Search inline text as it reads, including across emphasis and links. Block and part boundaries separate runs. */
export function workshopFindTextRuns<Node>(
  roots: Iterable<Node>,
  adapter: WorkshopFindTextAdapter<Node>
): Array<Array<WorkshopFindTextFragment<Node>>> {
  const runs: Array<Array<WorkshopFindTextFragment<Node>>> = [];
  let run: WorkshopFindTextFragment<Node>[] = [];
  const finish = () => {
    if (run.some(({ text }) => text.trim().length > 0)) {
      runs.push(run);
    }
    run = [];
  };
  // Visit iteratively: raw HTML can be arbitrarily deeply nested. A null entry closes a block.
  const pending: Array<{ node: Node } | null> = Array.from(roots, node => ({ node })).reverse();
  while (pending.length > 0) {
    const next = pending.pop();
    if (!next) {
      finish();
      continue;
    }
    const { node } = next;
    const text = adapter.text(node);
    if (text !== undefined) {
      if (text) { run.push({ node, text }); }
      continue;
    }
    const tag = adapter.tag(node);
    if (!tag || NO_TEXT.has(tag) || adapter.hasAttribute(node, 'hidden') ||
        adapter.hasAttribute(node, 'popover') || (tag === 'dialog' && !adapter.hasAttribute(node, 'open'))) {
      continue;
    }
    if (BLOCKS.has(tag)) {
      finish();
      pending.push(null);
    }
    const children = Array.from(adapter.children(node));
    if (tag === 'details' && !adapter.hasAttribute(node, 'open')) {
      const summary = children.find(child => adapter.tag(child) === 'summary');
      if (summary !== undefined) { pending.push({ node: summary }); }
    } else {
      for (let i = children.length - 1; i >= 0; i--) { pending.push({ node: children[i] }); }
    }
  }
  finish();
  return runs;
}
