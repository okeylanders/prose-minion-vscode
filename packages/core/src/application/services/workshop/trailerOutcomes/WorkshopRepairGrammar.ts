/**
 * The grammar the helper is given for one failed request (ADR 2026-12-04
 * D8, "that trailer's or operation's section of its persona prompt file";
 * PR #417 review P2-3). Pure.
 *
 * A family's prompt file teaches several operations, and the first
 * characters of a long file (recall's is near 19,000) never reach the one
 * that failed. So the section is cut from the file by its own forms:
 *
 * - **The text is read as blocks:** paragraphs split by blank lines, a fenced
 *   block whole, and a form written straight into the text (the contract in
 *   code writes its forms between lines, with no blank line) its own block,
 *   from its opening tag to its closing one.
 * - **An anchor is a block holding the request's own form** (`name="op"` for
 *   a call, `<tag>` for a trailer). Each anchor brings the line that leads
 *   into it (a prose block just before it, not a heading or another form)
 *   and the prose after it, the fields it explains, up to the next form, the
 *   next heading or the line that leads into another form.
 * - **The file's opening heading goes first,** then the anchors' blocks in
 *   the file's order, each block whole, as many as fit within `characters`.
 *   The first anchor is always kept; the helper task cuts its own bound.
 * - **No anchor, no guess:** the file's opening, as it was sent before.
 */

const FORM = /<prose-minion-[a-z-]+[\s>]/;
const FORM_OPEN = /^<prose-minion-[a-z-]+[\s>]/;
const FORM_CLOSE = /<\/prose-minion-[a-z-]+>/;

/** The text as blocks: paragraphs between blank lines, a fenced block (```) whole, an unfenced form whole. */
function blocks(text: string): string[] {
  const out: string[] = [];
  let current: string[] = [];
  let fenced = false;
  let inForm = false;
  const flush = () => {
    if (current.some((line) => line.trim().length > 0)) {
      out.push(current.join('\n').trim());
    }
    current = [];
  };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const trimmed = line.trim();
    if (!inForm && trimmed.startsWith('```')) {
      if (!fenced) {
        flush();
      }
      current.push(line);
      fenced = !fenced;
      if (!fenced) {
        flush();
      }
      continue;
    }
    if (fenced) {
      current.push(line);
      continue;
    }
    if (!inForm && FORM_OPEN.test(trimmed)) {
      flush();
      inForm = true;
    }
    if (!inForm && trimmed.length === 0) {
      flush();
      continue;
    }
    current.push(line);
    if (inForm && FORM_CLOSE.test(trimmed)) {
      inForm = false;
      flush();
    }
  }
  flush();
  return out;
}

const isHeading = (block: string): boolean => block.startsWith('#');
const isForm = (block: string): boolean => FORM.test(block);

/** The marker a call's own form holds. */
export const workshopRepairCallMarker = (operation: string): string => `name="${operation}"`;
/** The marker a trailer's own form holds. */
export const workshopRepairTrailerMarker = (tag: string): string => `<${tag}>`;

/** The blocks of `text` that teach the request `marker` names, within `characters`. */
export function workshopRepairGrammarSection(text: string, marker: string, characters: number): string {
  const all = blocks(text);
  const anchors = all.flatMap((block, index) => (block.includes(marker) ? [index] : []));
  if (anchors.length === 0) {
    return text.slice(0, characters);
  }
  const chosen = new Set<number>();
  for (const anchor of anchors) {
    const lead = all[anchor - 1];
    if (lead !== undefined && !isHeading(lead) && !isForm(lead)) {
      chosen.add(anchor - 1);
    }
    chosen.add(anchor);
    // The prose after it, up to the next form or heading, or the line that leads into another form.
    for (let next = anchor + 1; next < all.length && !isHeading(all[next]) && !isForm(all[next])
      && !(all[next + 1] !== undefined && isForm(all[next + 1])); next += 1) {
      chosen.add(next);
    }
  }
  const opening = isHeading(all[0]) ? [0] : [];
  const ordered = [...opening, ...[...chosen].filter((index) => index !== 0).sort((a, b) => a - b)];
  const kept: string[] = [];
  let length = 0;
  for (const index of ordered) {
    const block = all[index];
    const cost = block.length + (kept.length > 0 ? 2 : 0);
    if (length + cost > characters && index !== anchors[0]) {
      if (index > anchors[0]) {
        break;
      }
      continue;
    }
    kept.push(block);
    length += cost;
  }
  return kept.join('\n\n');
}
