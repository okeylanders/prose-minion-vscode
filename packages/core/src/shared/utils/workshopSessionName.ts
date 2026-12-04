/**
 * A Workshop session's name, built by code (#3's N1 and N2; ADR 2026-11-05
 * amendment D7.4): its parts joined by ` - `, ending with the room's start
 * date in the room's own time zone, written `Nov 4, 2026`.
 *
 * - **The date is the room's start,** not the day it was saved, read in the
 *   zone the session recorded, so a room started late at night keeps its own
 *   day wherever the writer later saves it.
 * - **A fixed format,** never the system locale: every name reads alike in
 *   the browser.
 * - **No placeholder part.** A room with no named excerpt is `middle - date`
 *   (design Q9): "Untitled session" said nothing the date and persona don't.
 *
 * Shared by the webview's default name (the persona's label as the middle)
 * and the host's drafted name (the helper's summary as the middle), so the
 * two read alike.
 */

import {
  workshopExcerptSourcePath,
  type WorkshopExcerptSource,
  type WorkshopExcerptSourceSnapshot,
  type WorkshopSessionScope
} from '@messages';

export const WORKSHOP_SESSION_NAME_SEPARATOR = ' - ';

/**
 * The name's first part: the excerpt's file name, only while the room works
 * on its excerpt and the excerpt has a source file. An open conversation, or
 * a pasted excerpt, has none (design Q9).
 */
export function workshopSessionExcerptName(
  scope: WorkshopSessionScope,
  source: WorkshopExcerptSource | WorkshopExcerptSourceSnapshot | undefined
): string | undefined {
  if (scope === 'open' || !source) {
    return undefined;
  }
  return workshopExcerptSourcePath(source)?.split(/[\\/]/).filter(Boolean).at(-1);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** Year, month (1–12) and day of `instant` in `timeZone`; UTC when the zone is unknown to this runtime. */
function calendarDay(instant: number, timeZone: string): { year: number; month: number; day: number } {
  const read = (zone: string) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric'
    }).formatToParts(new Date(instant));
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((candidate) => candidate.type === type)?.value);
    return { year: part('year'), month: part('month'), day: part('day') };
  };
  try {
    return read(timeZone);
  } catch {
    // A zone recorded on another machine may be unknown here: UTC, never the reader's own zone.
    return read('UTC');
  }
}

/** The room's start date as a session name ends with it: `Nov 4, 2026`. */
export function workshopSessionDate(startedAt: number, timeZone: string): string {
  const { year, month, day } = calendarDay(startedAt, timeZone);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export interface WorkshopSessionNameParts {
  /** The excerpt's file name, when the room's excerpt has a source file. */
  readonly excerptName?: string;
  /** The persona's label (the default) or the helper's summary (a draft). */
  readonly middle: string;
  /** The room's start, epoch milliseconds. */
  readonly startedAt: number;
  /** The zone the session recorded at its start. */
  readonly timeZone: string;
}

export function workshopSessionName(parts: WorkshopSessionNameParts): string {
  const excerptName = parts.excerptName?.trim();
  return [
    ...(excerptName ? [excerptName] : []),
    parts.middle.trim(),
    workshopSessionDate(parts.startedAt, parts.timeZone)
  ].join(WORKSHOP_SESSION_NAME_SEPARATOR);
}
