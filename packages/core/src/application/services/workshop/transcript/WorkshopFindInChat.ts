import { Marked } from 'marked';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import type { WorkshopFindInChatHit, WorkshopTurn } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { countFoldedMatches, foldSearchQuery } from '@shared/utils/foldedTextSearch';
import {
  isWorkshopFindQueryLengthValid, workshopFindTextRuns, type WorkshopFindTextAdapter
} from '@shared/utils/workshopFindTextRuns';
import { workshopReplyParts } from '@/utils/workshopReplyParts';
import { projectWorkshopTranscriptTurn } from '@/application/services/workshop/transcript/WorkshopTranscript';

// Match MarkdownRenderer's GFM and line breaks without changing marked's global options.
// parse5 supplies inert HTML nodes on the host; the webview walks its existing DOM.
const markdown = new Marked({ gfm: true, breaks: true });
// The HTML-only Markdown sanitizer unwraps unknown/forbidden elements while retaining
// their children. Only a wrapper it preserves may hide that fallback text with an attribute.
const retainedHtml = new Set((
  'a abbr acronym address area article aside audio b bdi bdo big blink blockquote body br button canvas caption center ' +
  'cite code col colgroup content data datalist dd decorator del details dfn dialog dir div dl dt element em fieldset ' +
  'figcaption figure font footer h1 h2 h3 h4 h5 h6 head header hgroup hr html i ins kbd label legend li main map ' +
  'mark marquee menu menuitem meter nav nobr ol optgroup option output p picture pre progress q rp rt ruby s samp ' +
  'search section select shadow slot small source spacer span strike strong sub summary sup table tbody td template ' +
  'textarea tfoot th thead time tr track tt u ul var video wbr'
).split(' '));
const htmlAdapter: WorkshopFindTextAdapter<DefaultTreeAdapterTypes.Node> = {
  text: node => 'value' in node ? node.value : undefined,
  tag: node => 'tagName' in node ? node.tagName.toLowerCase() : undefined,
  children: node => 'childNodes' in node ? node.childNodes : [],
  hasAttribute: (node, name) => 'attrs' in node && retainedHtml.has(node.tagName) && node.attrs.some(attribute => attribute.name === name)
};

function visibleReplyText(part: string): string[] {
  try {
    const document = parse(markdown.parse(part, { async: false }), { scriptingEnabled: false });
    const html = document.childNodes.find(node => 'tagName' in node && node.tagName === 'html');
    const body = html && 'childNodes' in html ? html.childNodes.find(node => 'tagName' in node && node.tagName === 'body') : undefined;
    if (!body || !('childNodes' in body)) { return []; }
    return workshopFindTextRuns(body.childNodes, htmlAdapter).map(run => run.map(fragment => fragment.text).join(''));
  } catch {
    // No parser diagnostic, query or source content may enter the log.
    return [];
  }
}

/** Authored message bodies only. A persona calling this must first apply its participant visibility rule. */
export function workshopFindTurnText(turn: WorkshopTurn): string[] {
  if (turn.editOfferAnswer || turn.reactionOnly || turn.projectMemoryReceipt) { return []; }
  const entry = projectWorkshopTranscriptTurn(turn);
  if (entry?.kind === 'writer' && turn.participant === 'writer') {
    return entry.content.trim() ? [entry.content] : [];
  }
  if (entry?.kind !== 'reply' || turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest')) {
    return [];
  }
  return workshopReplyParts(entry.content, turn.replyPartStarts).flatMap(visibleReplyText);
}

/** Return only ids and occurrence counts. Stop as soon as one further matching turn proves the result incomplete. */
export function findWorkshopChatTurns(turns: readonly WorkshopTurn[], query: string) {
  const hits: WorkshopFindInChatHit[] = [];
  const { queryCharacters, matchingTurns } = PROMPT_BUDGETS.workshopFindInChat;
  const folded = isWorkshopFindQueryLengthValid(query) ? foldSearchQuery(query, queryCharacters) : '';
  if (!folded) { return { hits, truncated: false }; }
  for (const turn of turns) {
    let matchCount = 0;
    for (const text of workshopFindTurnText(turn)) {
      if (hits.length === matchingTurns) {
        if (countFoldedMatches(text, folded, 1) > 0) { return { hits, truncated: true }; }
      } else {
        matchCount += countFoldedMatches(text, folded);
      }
    }
    if (matchCount > 0) { hits.push({ turnId: turn.id, matchCount }); }
  }
  return { hits, truncated: false };
}
