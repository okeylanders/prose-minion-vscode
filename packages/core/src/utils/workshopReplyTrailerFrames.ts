/**
 * Finding a Workshop reply's trailer frames (ADR 2026-11-04 D6; ADR
 * 2026-11-05 D2). Pure. The tail extractor (`workshopReplyControls`) reads
 * every trailer kind in one pass, so a project-memory frame followed by a
 * file-edit frame (or the reverse) still stands at the tail: the frames come
 * last, one after another, in any order.
 *
 * - A frame runs from its opening tag to the closing tag that brings the
 *   depth back to zero, counting every trailer tag (a frame opened inside it
 *   is part of it, and makes it `nested`: PR #200 F-03), or to the reply's end
 *   when it is unclosed. A closing tag of another kind marks it `mismatched`.
 * - A stray closing tag is a frame of its own, with no inside.
 * - A marker that is not exactly `<tag>` or `</tag>` makes everything from it
 *   (or from the frame it is inside) one malformed frame, to the reply's end.
 * - **A misspelled tag is its kind's, at the tail** (ADR 2026-12-04 D3, H10).
 *   `findWorkshopReplyTrailerFramesFolded` also reads a marker whose name is
 *   no trailer's but folds to one (case, `-`, `_` and a leading
 *   `prose-minion` set aside: `<passage-search>`,
 *   `<prose-minion-passage_search>`). Such a frame is `misspelled` and
 *   `malformedTag`, so every kind drops it as `malformed:tag` and never
 *   reads its inside. Only a closed frame standing at the tail keeps a
 *   folded marker: one in the middle of prose (or one never closed, which
 *   would run to the end) is the writer's text, and the frames are found
 *   again without it. Inside a frame opened by an exact tag, a folded
 *   marker is the frame's own text (a replacement holding `<reaction>`),
 *   never a frame of its own; only a misspelled closing tag of the frame's
 *   own kind closes it (PR #417 review P3-1).
 */

/** One trailer frame found in a reply. */
export interface WorkshopReplyTrailerFrame {
  /** Its kind: the opening tag's name (a stray closing tag's own). */
  readonly tag: string;
  readonly start: number;
  /** Where the frame's text ends (after its closing tag, or the reply's end). */
  readonly end: number;
  /** Its inside, between the tags; undefined for a stray closing tag. */
  readonly inner?: string;
  readonly closed: boolean;
  /** Whether another frame opened inside it: never a proposal (PR #200 F-03). */
  readonly nested?: boolean;
  /** A marker that was not exactly `<tag>` or `</tag>`, or a closing tag of another kind (PR #200 F-03 recheck). */
  readonly malformedTag?: boolean;
  /** One of its markers only folds to the tag (ADR 2026-12-04 D3): always `malformedTag` too. */
  readonly misspelled?: boolean;
  /** Where each folded marker of the frame starts, for the tail check's second look. */
  readonly foldedMarkers?: readonly number[];
  /** Where the marker that was not exactly `<tag>` or `</tag>` starts, for the cut-off check (amendment 2026-12-17b). */
  readonly inexactMarkerAt?: number;
  /**
   * The run stopped at its output ceiling inside this frame (ADR 2026-11-05,
   * amendment 2026-12-17b): set only by `markWorkshopReplyCutOffFrame`, on
   * the run's word, never guessed from the text.
   */
  readonly cutOff?: true;
}

/** How many times the folded search looks again after setting mid-prose markers aside, before it reads exact tags only. */
const FOLDED_SEARCH_PASSES = 8;

/** A tag name folded for H10: lower case, no `-` or `_`, no leading `proseminion`. */
export function foldWorkshopTrailerTagName(name: string): string {
  return name.toLowerCase().replace(/[-_]/g, '').replace(/^proseminion/, '');
}

/**
 * The reply's trailer frames with misspelled tags read as their kind's
 * (ADR 2026-12-04 D3): a folded marker counts only in a closed frame at the
 * tail.
 * Each pass sets aside the folded markers of frames that are not at the
 * tail and looks again, so a folded name in the middle of prose never
 * swallows the text or the real trailers after it.
 */
export function findWorkshopReplyTrailerFramesFolded(reply: string, tags: readonly string[]): WorkshopReplyTrailerFrame[] {
  const setAside = new Set<number>();
  for (let pass = 0; pass < FOLDED_SEARCH_PASSES; pass += 1) {
    const frames = findWorkshopReplyTrailerFrames(reply, tags, { fold: true, setAside });
    const atTail = workshopReplyTrailerFramesAtTail(reply, frames);
    // An unclosed frame runs to the reply's end, so it always stands at the tail: a folded one must be closed too.
    const midProse = frames.filter((frame, index) => frame.misspelled && (!atTail[index] || !frame.closed));
    if (midProse.length === 0) {
      return frames;
    }
    for (const frame of midProse) {
      for (const at of frame.foldedMarkers ?? []) {
        setAside.add(at);
      }
    }
  }
  return findWorkshopReplyTrailerFrames(reply, tags);
}

/** Why a frame is dropped before its inside is read; undefined when it is well placed and well formed. */
export type WorkshopReplyTrailerStructureRejection =
  | 'cut-off'
  | 'misplaced'
  | 'malformed:unclosed'
  | 'malformed:unopened'
  | 'malformed:nested'
  | 'malformed:tag';

export function findWorkshopReplyTrailerFrames(
  reply: string,
  tags: readonly string[],
  options: { readonly fold?: boolean; readonly setAside?: ReadonlySet<number> } = {}
): WorkshopReplyTrailerFrame[] {
  const resolve = markerNames(tags, options);
  const marker = options.fold
    ? /<(\/?)([a-z][a-z0-9_-]*)/gi
    : new RegExp(`<(/?)(${tags.map(escapeTag).join('|')})(?![a-z0-9_-])`, 'gi');
  const frames: WorkshopReplyTrailerFrame[] = [];
  let depth = 0;
  let opening: { tag: string; start: number; innerStart: number; folded: boolean } | undefined;
  let nested = false;
  // Folded markers met inside the frame being read (ADR 2026-12-04 D3).
  let folded: number[] = [];
  const misspelling = (): Pick<WorkshopReplyTrailerFrame, 'misspelled' | 'foldedMarkers' | 'malformedTag'> =>
    folded.length > 0 ? { misspelled: true, foldedMarkers: folded, malformedTag: true } : {};
  // One pass, left to right: each search resumes after the marker it found,
  // so no token is ever read inside another's bytes (PR #200 F-03 recheck).
  for (let found = nextMarker(reply, marker, 0, resolve); found; found = nextMarker(reply, marker, found.end, resolve)) {
    if (found.folded && opening && !opening.folded && !(!found.open && depth === 1 && found.tag === opening.tag)) {
      // A tag-like word in an exact frame's body is its text, never another frame (PR #417 P3-1).
      continue;
    }
    if (found.folded) {
      folded = [...folded, found.start];
    }
    if (!found.exact) {
      const start = opening ? opening.start : found.start;
      const innerStart = opening ? opening.innerStart : found.start;
      frames.push({
        tag: opening?.tag ?? found.tag,
        start,
        end: reply.length,
        inner: reply.slice(innerStart),
        closed: false,
        nested,
        ...misspelling(),
        malformedTag: true,
        inexactMarkerAt: found.start
      });
      return frames;
    }
    if (found.open) {
      if (depth === 0) {
        opening = { tag: found.tag, start: found.start, innerStart: found.end, folded: found.folded };
        nested = false;
      } else {
        nested = true;
      }
      depth += 1;
      continue;
    }
    if (depth === 0) {
      // A closing tag with no frame open: debris, removed with no inside.
      frames.push({ tag: found.tag, start: found.start, end: found.end, closed: true, ...misspelling() });
      folded = [];
      continue;
    }
    depth -= 1;
    if (depth === 0 && opening) {
      // The outer frame ends only where its own depth closes, so nothing
      // inside a nested frame is ever read as text after it (PR #200 F-03).
      frames.push({
        tag: opening.tag,
        start: opening.start,
        end: found.end,
        inner: reply.slice(opening.innerStart, found.start),
        closed: true,
        nested,
        ...(found.tag !== opening.tag ? { malformedTag: true } : {}),
        ...misspelling()
      });
      opening = undefined;
      folded = [];
    }
  }
  if (opening) {
    // Unclosed at any depth: everything from its opening tag is removed.
    frames.push({
      tag: opening.tag, start: opening.start, end: reply.length, inner: reply.slice(opening.innerStart), closed: false, nested,
      ...misspelling()
    });
  }
  return frames;
}

/**
 * Each marker name's kind: an exact tag (any case) as itself, and, when
 * folding, a name that folds to a tag, unless its marker was set aside.
 */
function markerNames(
  tags: readonly string[],
  options: { readonly fold?: boolean; readonly setAside?: ReadonlySet<number> }
): (name: string, at: number) => { readonly tag: string; readonly folded: boolean } | undefined {
  const exact = new Set(tags.map((tag) => tag.toLowerCase()));
  const foldedTags = new Map(tags.map((tag) => [foldWorkshopTrailerTagName(tag), tag.toLowerCase()]));
  return (name, at) => {
    const lower = name.toLowerCase();
    if (exact.has(lower)) {
      return { tag: lower, folded: false };
    }
    if (!options.fold || options.setAside?.has(at)) {
      return undefined;
    }
    const tag = foldedTags.get(foldWorkshopTrailerTagName(lower));
    return tag ? { tag, folded: true } : undefined;
  };
}

/**
 * Whether each frame stands at the reply's tail: only whitespace in every
 * gap after it, up to the end. One pass from the end, so the check is
 * linear however many frames a reply holds.
 */
export function workshopReplyTrailerFramesAtTail(reply: string, frames: readonly WorkshopReplyTrailerFrame[]): boolean[] {
  const atTail = new Array<boolean>(frames.length);
  let clean = true;
  let gapEnd = reply.length;
  for (let index = frames.length - 1; index >= 0; index -= 1) {
    clean = clean && reply.slice(frames[index].end, gapEnd).trim().length === 0;
    atTail[index] = clean;
    gapEnd = frames[index].start;
  }
  return atTail;
}

/** A frame's structural verdict, in the order every trailer kind checks it. */
export function workshopReplyTrailerStructureRejection(
  frame: WorkshopReplyTrailerFrame,
  atTail: boolean
): WorkshopReplyTrailerStructureRejection | undefined {
  if (frame.inner === undefined) {
    return 'malformed:unopened';
  }
  // Before the tag check: a closing tag the ceiling cut short is the cut, not a malformed marker.
  if (frame.cutOff) {
    return 'cut-off';
  }
  if (frame.malformedTag) {
    return 'malformed:tag';
  }
  if (!frame.closed) {
    return 'malformed:unclosed';
  }
  if (frame.nested) {
    return 'malformed:nested';
  }
  return atTail ? undefined : 'misplaced';
}

/**
 * The frames of a reply its run stopped at the output ceiling (ADR
 * 2026-11-05, amendment 2026-12-17b), with the one the ceiling cut marked
 * `cutOff`. The caller says the run was cut, from its finish reason; this
 * only finds where. A frame is the cut one only when it is the last, never
 * closed, not nested, not misspelled, and runs to the reply's end, with no
 * malformed marker but its own tag that the end cut short before its `>`
 * (`</prose-minion-file-edit`, or a new frame's `<prose-minion-file-edit`).
 * Any other frame keeps its own verdict: one malformed before the cut stays
 * malformed.
 */
export function markWorkshopReplyCutOffFrame(
  reply: string,
  frames: readonly WorkshopReplyTrailerFrame[]
): WorkshopReplyTrailerFrame[] {
  const last = frames[frames.length - 1];
  if (!last || last.closed || last.nested || last.inner === undefined || last.misspelled || last.end !== reply.length) {
    return [...frames];
  }
  if (last.malformedTag && !isOwnTagCut(reply, last)) {
    return [...frames];
  }
  return [...frames.slice(0, -1), { ...last, cutOff: true }];
}

/**
 * A reply cut off inside a new trailer's tag name (amendment 2026-12-17b):
 * its last text after every frame is `<` or `</` and a proper prefix of a
 * trailer tag (`<prose-minion-file-e`), which the frame finder cannot read
 * as a marker. Its `start`, and, for an opening fragment that names one tag
 * alone, that `tag`, so the reader can count it as that kind's cut frame.
 * Undefined when the reply's end is anything else. Called only for a reply
 * its run said was cut off.
 */
export function workshopReplyCutTagFragment(
  reply: string,
  frames: readonly WorkshopReplyTrailerFrame[],
  tags: readonly string[]
): { readonly start: number; readonly tag?: string } | undefined {
  const fragment = /<(\/?)([a-z][a-z0-9_-]*)?$/i.exec(reply);
  const after = frames.length > 0 ? frames[frames.length - 1].end : 0;
  if (!fragment || fragment.index < after) {
    return undefined;
  }
  const name = (fragment[2] ?? '').toLowerCase();
  const named = tags.filter((tag) => tag.length > name.length && tag.toLowerCase().startsWith(name));
  if (named.length === 0) {
    return undefined;
  }
  return { start: fragment.index, ...(fragment[1] === '' && named.length === 1 ? { tag: named[0] } : {}) };
}

/**
 * The frame's one inexact marker is the reply's last text, `</tag` or
 * `<tag` (any case): its own tag, cut before its `>`. A frame whose inexact
 * marker stands anywhere else was malformed before the cut (the reader
 * stops at the first one).
 */
function isOwnTagCut(reply: string, frame: WorkshopReplyTrailerFrame): boolean {
  if (frame.inexactMarkerAt === undefined) {
    return false;
  }
  const marker = reply.slice(frame.inexactMarkerAt).toLowerCase();
  const tag = frame.tag.toLowerCase();
  return marker === `</${tag}` || marker === `<${tag}`;
}

/**
 * The reply with each frame replaced by its kind's replacement. Where a
 * frame stood between two stretches of text, the blank lines around it
 * collapse to one, so a frame removed from the middle leaves no gap; the
 * first line after it keeps its indentation.
 */
export function removeWorkshopReplyTrailerFrames(
  reply: string,
  frames: readonly WorkshopReplyTrailerFrame[],
  replacement: (frame: WorkshopReplyTrailerFrame) => string
): string {
  let out = '';
  let at = 0;
  let replaced = false;
  for (const frame of frames) {
    const text = replacement(frame);
    replaced = replaced || text.length > 0;
    // Text after a removed frame starts at its first line that holds something, as the tail does.
    const stretch = reply.slice(at, frame.start);
    out = at > 0
      ? join(join(out, stretch.trim().length > 0 ? stretch.replace(/^[ \t]*\r?\n(?:[ \t]*\r?\n)*/, '') : ''), text)
      : join(stretch, text);
    at = frame.end;
  }
  const tail = reply.slice(at);
  if (tail.trim().length === 0) {
    return replaced ? out : out.replace(/\s+$/, '');
  }
  return join(out, tail.replace(/^[ \t]*\r?\n(?:[ \t]*\r?\n)*/, ''));
}

function join(before: string, after: string): string {
  const head = before.replace(/\s+$/, '');
  if (!after) {
    return head;
  }
  return head ? `${head}\n\n${after}` : after;
}

/**
 * The next trailer marker at or after `from` (a tag name whole, any case),
 * and whether it is exactly `<tag>` or `</tag>`: the only forms the grammar
 * writes. A name that names no trailer (folded or not) is passed over.
 */
function nextMarker(
  reply: string,
  marker: RegExp,
  from: number,
  resolve: (name: string, at: number) => { readonly tag: string; readonly folded: boolean } | undefined
): { readonly tag: string; readonly folded: boolean; readonly open: boolean; readonly exact: boolean; readonly start: number; readonly end: number } | undefined {
  marker.lastIndex = from;
  for (let match = marker.exec(reply); match; match = marker.exec(reply)) {
    const named = resolve(match[2], match.index);
    if (!named) {
      continue;
    }
    const exact = reply[match.index + match[0].length] === '>';
    return {
      tag: named.tag,
      folded: named.folded,
      open: match[1] === '',
      exact,
      start: match.index,
      end: match.index + match[0].length + (exact ? 1 : 0)
    };
  }
  return undefined;
}

function escapeTag(tag: string): string {
  return tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
