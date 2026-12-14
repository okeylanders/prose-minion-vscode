/**
 * Styled-HTML rendering of a Workshop transcript — a standalone page meant
 * for sharing, styled like the thread it came from.
 *
 * Reply bodies are model output, so they are untrusted HTML inputs exactly as
 * they are in the webview. The extension host has no DOM for DOMPurify, so
 * this renderer is safe by construction instead:
 *
 * - raw HTML in Markdown (block or inline) renders as visible, escaped text;
 * - images render as their escaped alt text — never a network fetch;
 * - a persona's ` ```svg ` drawing is sanitized on the host and drawn as a
 *   `data:` image (`WorkshopTranscriptDrawings`, ADR 2026-12-09 D6);
 * - links keep only http(s)/mailto/#fragment destinations, normalized and
 *   attribute-escaped; anything else renders as its label alone;
 * - every other text path goes through marked's own escaping.
 *
 * A restrictive Content-Security-Policy backs that up: the page can load no
 * script, font, stylesheet or fetched image (only `data:` images), so a
 * renderer bug cannot become a beacon. The writer's own messages are escaped plain text, as in the thread.
 */

import { workshopReaction } from '@shared/constants/workshopReactions';
import { Marked, type Tokens } from 'marked';
import { ICON_PATHS, IconName } from '@shared/constants/iconPaths';
import {
  WORKSHOP_TRANSCRIPT_WRITER_LABEL,
  WorkshopTranscript,
  WorkshopTranscriptEntry,
  WorkshopTranscriptLine,
  WorkshopTranscriptModelSliceEntry,
  WorkshopTranscriptReplyEntry,
  WorkshopTranscriptWriterEntry,
  countWorkshopTranscriptMessages,
  workshopTranscriptFileEditLabel
} from '@/application/services/workshop/transcript/WorkshopTranscript';
import { describeWorkshopTranscript } from './WorkshopTranscriptDescription';
import { renderWorkshopTranscriptMarkdownWithDrawings, workshopTranscriptDiagramSources } from './WorkshopTranscriptDrawings';
import { WORKSHOP_TRANSCRIPT_HTML_CSS } from './WorkshopTranscriptHtmlStyles';
import { workshopTranscriptEntryModel } from './WorkshopTranscriptModelHeader';
import { workshopTranscriptReplyParts, workshopTranscriptReactions, type WorkshopTranscriptRenderOptions } from './WorkshopTranscriptRenderOptions';

// `img-src data:` draws a persona's sanitized drawing as an image, and nothing else (ADR 2026-12-09 D6).
const CONTENT_SECURITY_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:";
const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

const markdown = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag): string {
      return escapeHtml(text);
    },
    image({ text }: Tokens.Image): string {
      return escapeHtml(text);
    },
    link({ href, title, tokens }: Tokens.Link): string {
      const label = this.parser.parseInline(tokens);
      const destination = safeLinkDestination(href);
      if (!destination) {
        return label;
      }
      return `<a href="${escapeHtml(destination)}"${
        title ? ` title="${escapeHtml(title)}"` : ''
      } rel="noreferrer noopener">${label}</a>`;
    }
  }
});

export function renderWorkshopTranscriptMarkdownHtml(
  content: string,
  diagrams?: WorkshopTranscriptRenderOptions['diagrams']
): string {
  return renderWorkshopTranscriptMarkdownWithDrawings(markdown, content, diagrams);
}

/** The diagrams an HTML export of this transcript draws (ADR 2026-12-09 D7): the webview renders them first. */
export function workshopTranscriptHtmlDiagramSources(transcript: WorkshopTranscript): string[] {
  return workshopTranscriptDiagramSources(markdown, transcript.entries.flatMap((entry) => (entry.kind === 'reply' ? [entry.content] : [])));
}

/** The normalized destination when it is safe to link to, else undefined. */
export function safeLinkDestination(href: string): string | undefined {
  const trimmed = href.trim();
  if (/^#[^\s]*$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed);
    return SAFE_LINK_PROTOCOLS.has(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function renderWorkshopTranscriptHtml(
  transcript: WorkshopTranscript,
  options: WorkshopTranscriptRenderOptions = {}
): string {
  const title = escapeHtml(transcript.title);
  const description = escapeHtml(
    describeWorkshopTranscript(transcript, countWorkshopTranscriptMessages(transcript))
  );
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}">`,
    '<meta name="generator" content="Prose Minion Workshop">',
    `<title>${title}</title>`,
    `<style>\n${WORKSHOP_TRANSCRIPT_HTML_CSS}\n</style>`,
    '</head>',
    '<body data-pm-surface="workshop" data-pm-frame="fulltab">',
    '<div class="pm-ws pm-ws-export">',
    '<header class="pm-ws-export-header">',
    `<div class="pm-ws-eyebrow">${icon('dialogue', 12)} Prose Minion · Workshop</div>`,
    `<h1 class="pm-ws-export-title">${title}</h1>`,
    `<p class="pm-ws-export-meta">${description}</p>`,
    '</header>',
    '<main class="pm-ws-thread">',
    ...transcript.entries.map((entry) => renderEntry(entry, options)),
    '</main>',
    '<footer class="pm-ws-export-footer">Exported from Prose Minion</footer>',
    '</div>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

function renderEntry(entry: WorkshopTranscriptLine, options: WorkshopTranscriptRenderOptions): string {
  switch (entry.kind) {
    case 'model-slice':
      return renderModelSlice(entry);
    case 'event':
      return `<div class="pm-ws-revision-divider" role="separator"><span>${
        escapeHtml(entry.text)
      }${modelSpan(workshopTranscriptEntryModel(entry, options))}${bookmarkMark(entry)}</span></div>`;
    case 'writer':
      return renderWriter(entry, options);
    case 'reply':
      return renderReply(entry, options);
  }
}

/**
 * The thread's slice divider (WorkshopModelSliceDivider), markup for markup:
 * its rules are mirrored thread CSS, and it is named by its visible text.
 */
function renderModelSlice(entry: WorkshopTranscriptModelSliceEntry): string {
  const text = escapeHtml(entry.text);
  return '<div class="pm-ws-revision-divider pm-ws-session-divider pm-ws-model-slice" role="separator" ' +
    `aria-label="${text}" title="${escapeHtml(`${entry.fromModelId} → ${entry.toModelId}`)}">` +
    `<span>${icon('chip', 12)}${text}</span></div>`;
}

function renderWriter(entry: WorkshopTranscriptWriterEntry, options: WorkshopTranscriptRenderOptions): string {
  const parts: string[] = [bookmarkMark(entry)];
  if (entry.attachmentLabels.length > 0) {
    parts.push(
      '<div class="pm-ws-turn-attachments" aria-label="Message attachments">' +
      entry.attachmentLabels
        .map((label) => `<span class="pm-ws-turn-attachment">${icon('doc', 11)} ${escapeHtml(label)}</span>`)
        .join('') +
      '</div>'
    );
  }
  if (entry.privateWith) {
    parts.push(privateLabel(entry.privateWith, options.writerName));
  }
  const name = options.writerName ? escapeHtml(options.writerName) : '';
  const label = name
    ? `<div class="pm-ws-turn-writer-head"><bdi class="pm-ws-eyebrow pm-ws-turn-writer-name" title="${name}">${name}</bdi></div>`
    : '';
  const reactions = renderReactions(entry, options);
  parts.push(
    `<div class="pm-ws-turn-message-frame${reactions ? ' pm-ws-turn-message-frame-tapback' : ''}">` +
    `<div class="pm-ws-turn-message">${label}${escapeHtml(entry.content)}</div>${reactions}</div>`
  );
  if (entry.widget) {
    parts.push(
      '<div class="pm-ws-widget-chipwrap"><span class="pm-ws-widget-chip">' +
      `${icon('hand', 13)} ${escapeHtml(entry.widget.label)} ` +
      `<span class="pm-ws-widget-chip-meta">${escapeHtml(entry.widget.detail)}</span>` +
      '</span></div>'
    );
  }
  return `<article class="pm-ws-turn pm-ws-turn-user${
    entry.privateWith ? ' pm-ws-turn-private' : ''
  }" aria-label="${name || WORKSHOP_TRANSCRIPT_WRITER_LABEL}">${parts.join('')}</article>`;
}

function renderReply(entry: WorkshopTranscriptReplyEntry, options: WorkshopTranscriptRenderOptions): string {
  // The thread's header markup (WorkshopTurnBubble): the model's span is the
  // part a narrow column cuts short, by mirrored thread rules (D10).
  const model = workshopTranscriptEntryModel(entry, options);
  const head =
    '<div class="pm-ws-turn-head">' +
    `<span class="pm-ws-eyebrow">${icon(entry.participant === 'tool' ? 'sparkle' : 'person', 12)} ${
      escapeHtml(entry.speaker)
    }${modelSpan(model)}</span>` +
    (entry.privateWith ? privateLabel(entry.privateWith, options.writerName) : '') +
    bookmarkMark(entry) +
    '</div>';
  const tierNotice = entry.tierNotice ? `<p>${escapeHtml(entry.tierNotice)}</p>` : '';
  const truncated = entry.truncated
    ? '<p class="pm-ws-turn-truncated">Response hit the max-token limit and was truncated.</p>'
    : '';
  const parts = workshopTranscriptReplyParts(entry, options);
  const classes = `pm-ws-turn pm-ws-turn-assistant${entry.privateWith ? ' pm-ws-turn-private' : ''}`;
  const name = escapeHtml(entry.speaker);
  const foot = renderSources(entry) + renderFileEdits(entry) +
    renderReactions(entry, options, undefined, parts.length > 1);
  const body = (text: string) => `<div class="markdown-content pm-ws-turn-body">${renderWorkshopTranscriptMarkdownHtml(text, options.diagrams)}</div>`;
  if (parts.length === 1) {
    return `<article class="${classes}" aria-label="${name}">${head}${tierNotice}${truncated}${body(parts[0])}${foot}</article>`;
  }
  const bubbles = parts.map((text, index) => {
    const label = `Part ${index + 1} of ${parts.length}`;
    return `<section class="${classes} pm-ws-turn-reply-part" data-pm-reply-part="${index}" aria-label="${label}">` +
      (index === 0 ? head + tierNotice + truncated : '') +
      body(text) + renderReactions(entry, options, index) +
      (index === parts.length - 1 ? foot : '') + '</section>';
  });
  return `<article class="pm-ws-turn-reply-group" aria-label="${name} reply in ${parts.length} parts">${bubbles.join('')}</article>`;
}

/** The writer reacts on a reply; personas react on the writer's message (ADR 2026-11-07 D2). */
function renderReactions(
  entry: WorkshopTranscriptWriterEntry | WorkshopTranscriptReplyEntry,
  options: WorkshopTranscriptRenderOptions,
  part?: number,
  wholeReply = false
): string {
  const reactions = workshopTranscriptReactions(options, entry.turnId, part);
  if (!reactions.length) {
    return '';
  }
  const writer = entry.kind === 'reply';
  const items = reactions.map((item) => {
    const author = escapeHtml(item.author);
    const label = `${author} reacted: ${escapeHtml(workshopReaction(item.reaction).label)}`;
    return `<span class="pm-ws-reaction-item pm-ws-reaction-item-${writer ? 'writer' : 'persona'}" role="img" aria-label="${label}" title="${label}">` +
      `<span class="pm-ws-reaction-item-glyph" aria-hidden="true">${escapeHtml(item.glyph)}</span>` +
      (writer ? '' : `<span class="pm-ws-reaction-item-name" aria-hidden="true">${author}</span>`) +
      '</span>';
  });
  let groupLabel = 'Reactions';
  if (part !== undefined) {
    groupLabel = `Reactions to part ${part + 1}`;
  }
  if (wholeReply) {
    groupLabel = 'Reactions to the whole reply';
  }
  const caption = wholeReply ? '<span class="pm-ws-reaction-whole-label" aria-hidden="true">Whole reply</span>' : '';
  return `<div class="pm-ws-reaction-corner"><div class="pm-ws-reaction-cluster" role="group" aria-label="${groupLabel}">` +
    caption + items.join('') + '</div></div>';
}

/** A reply's file-edit cards: file, state and why, never the edit's text (ADR 2026-11-05 D8). */
function renderFileEdits(entry: WorkshopTranscriptReplyEntry): string {
  if (!entry.fileEdits?.length) {
    return '';
  }
  const items = entry.fileEdits.map((edit) =>
    `<li>${escapeHtml(workshopTranscriptFileEditLabel(edit))} · ${escapeHtml(edit.state)}: ${escapeHtml(edit.why)}</li>`);
  return '<div class="pm-ws-export-file-edits" aria-label="Suggested file edits">' +
    '<div class="pm-ws-eyebrow">Suggested file edits</div>' +
    `<ul>${items.join('')}</ul>` +
    '</div>';
}

function renderSources(entry: WorkshopTranscriptReplyEntry): string {
  const pills = entry.sources.flatMap((source, index) => {
    const destination = safeLinkDestination(source.url);
    if (!destination) {
      return [];
    }
    return [
      `<a class="pm-ws-ctx-pill pm-ws-turn-citation-pill" href="${escapeHtml(destination)}" ` +
      `title="${escapeHtml(destination)}" rel="noreferrer noopener">` +
      `${icon('link', 12)}<span class="pm-ws-turn-citation-number">${index + 1}</span>` +
      `<span class="pm-ws-ctx-pill-label">${escapeHtml(source.label)}</span></a>`
    ];
  });
  if (pills.length === 0) {
    return '';
  }
  return '<div class="pm-ws-turn-citations" aria-label="Web sources">' +
    '<div class="pm-ws-eyebrow">Web sources</div>' +
    `<div class="pm-ws-turn-citation-pills">${pills.join('')}</div>` +
    '</div>';
}

/** The thread's model span (WorkshopTurnBubble), after a speaker or a card's line. */
function modelSpan(model: string | undefined): string {
  return model ? ` <span class="pm-ws-turn-model">· ${escapeHtml(model)}</span>` : '';
}

/** The writer's bookmark on a turn (ADR 2026-11-03 D10); its rules are export-only. */
function bookmarkMark(entry: WorkshopTranscriptEntry): string {
  return entry.bookmarked
    ? `<span class="pm-ws-export-bookmark">${icon('bookmark', 11)} Bookmarked</span>`
    : '';
}

function privateLabel(instrument: string, writerName?: string): string {
  return `<span class="pm-ws-private-thread-label">${icon('info', 11)} Private · ${escapeHtml(writerName ?? 'you')} + ${
    escapeHtml(instrument)
  }</span>`;
}

function icon(name: IconName, size: number): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" ` +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
    `aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
