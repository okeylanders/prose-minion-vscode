/**
 * The shipped changelog as help sections (ADR 2026-11-17, addendum 2026-12-10, C3):
 * one section per `###` part of each `## [x.y.z]` release. A fault refuses that
 * release alone, never the changelog, so one long Added list can't take down the rest.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { normalizeWorkshopText } from '@/application/services/workshop/WorkshopTextSearch';
import {
  WORKSHOP_HELP_SECTION_ID,
  workshopHelpSlug
} from '@/application/services/workshop/help/WorkshopHelpXmlCodec';
import type { WorkshopHelpSection } from '@/application/services/workshop/help/WorkshopHelpReference';

/** The changelog's area: beside the reference's files, never one of them. */
export const WORKSHOP_HELP_CHANGELOG_AREA = 'changelog';

/** The newest release that loaded, and its parts' ids in file order. */
export interface WorkshopHelpChangelogLatest {
  readonly version: string;
  readonly sectionIds: readonly string[];
}

export interface WorkshopHelpChangelogParsed {
  readonly sections: readonly WorkshopHelpSection[];
  /** Releases read, refused included. */
  readonly releases: number;
  readonly refused: number;
  readonly latest?: WorkshopHelpChangelogLatest;
}

/** `[2.18.0] - 2026-12-09`: a release; `[Unreleased]` and any other `##` heading are not. */
const RELEASE = /^\[(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\](?:[ \t]+-[ \t]+(\d{4}-\d{2}-\d{2}))?[ \t]*$/;
const HEADING = /^(#{2,3})[ \t]+(.+)$/gm;

interface Heading {
  readonly level: number;
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

interface Release {
  readonly version: string;
  readonly date?: string;
  readonly end: number;
  readonly parts: Heading[];
  /** Where the next heading starts, so the notes before its first part can be checked. */
  next?: number;
}

export function workshopHelpChangelogIsSection(id: string): boolean {
  return id.startsWith(WORKSHOP_HELP_CHANGELOG_AREA + '#');
}

export function parseWorkshopHelpChangelog(document: string): WorkshopHelpChangelogParsed {
  const headings: Heading[] = [...document.matchAll(HEADING)].map(match => ({
    level: match[1].length, text: match[2].trim(), start: match.index, end: match.index + match[0].length
  }));
  const releases: Release[] = [];
  let current: Release | undefined;
  for (const heading of headings) {
    if (current && current.next === undefined) {
      current.next = heading.start;
    }
    if (heading.level === 2) {
      const release = RELEASE.exec(heading.text);
      current = release ? { version: release[1], date: release[2], end: heading.end, parts: [] } : undefined;
      if (current) {
        releases.push(current);
      }
    } else if (current) {
      current.parts.push(heading);
    }
  }
  const bodyEnd = (heading: Heading): number => headings.find(other => other.start > heading.start)?.start ?? document.length;

  const sections: WorkshopHelpSection[] = [];
  /** Every id kept so far: a release repeating one (a version written twice) is refused, the first kept. */
  const kept = new Set<string>();
  let refused = 0;
  let latest: WorkshopHelpChangelogLatest | undefined;
  for (const release of releases) {
    const notesBeforeParts = document.slice(release.end, release.next ?? document.length).trim();
    const parsed = release.parts.length && !notesBeforeParts
      ? releaseSections(release, part => document.slice(part.end, bodyEnd(part)).trim())
      : undefined;
    if (!parsed || parsed.some(section => kept.has(section.id))) {
      refused++;
      continue;
    }
    parsed.forEach(section => kept.add(section.id));
    sections.push(...parsed);
    latest ??= { version: release.version, sectionIds: parsed.map(section => section.id) };
  }
  return { sections, releases: releases.length, refused, latest };
}

function releaseSections(release: Release, bodyOf: (part: Heading) => string): WorkshopHelpSection[] | undefined {
  const { sectionIdCharacters, sectionCharacters } = PROMPT_BUDGETS.workshopHelp;
  const releaseLine = `Prose Minion ${release.version}${release.date ? `, released ${release.date}` : ''}.`;
  const sections = release.parts.map(part => {
    const partSlug = workshopHelpSlug(part.text);
    const id = `${WORKSHOP_HELP_CHANGELOG_AREA}#${workshopHelpSlug(release.version)}-${partSlug}`;
    const heading = `${release.version}: ${part.text}`;
    const body = `${releaseLine}\n\n${bodyOf(part)}`.trim();
    const fits = partSlug && id.length <= sectionIdCharacters && WORKSHOP_HELP_SECTION_ID.test(id) &&
      (`## ${heading}\n${body}`).length <= sectionCharacters;
    return fits ? { id, heading, body, searchText: normalizeWorkshopText(heading + '\n' + body) } : undefined;
  });
  const whole = sections.every((section): section is WorkshopHelpSection => section !== undefined);
  return whole && new Set(sections.map(section => section.id)).size === sections.length ? sections : undefined;
}
