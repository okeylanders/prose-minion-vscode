/** The bundled reference is immutable for this extension installation. Index it once it reads, on first use. */
import * as path from 'path';
import type { FileSystem, LogSink } from '@/platform';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  normalizeWorkshopText,
  parseWorkshopQuery,
  WorkshopQueryMatcher,
  type WorkshopQuery,
  workshopSearchSnippet
} from '@/application/services/workshop/WorkshopTextSearch';
import { workshopHelpSlug } from '@/application/services/workshop/help/WorkshopHelpXmlCodec';
import {
  parseWorkshopHelpChangelog,
  workshopHelpChangelogIsSection,
  type WorkshopHelpChangelogLatest
} from '@/application/services/workshop/help/WorkshopHelpChangelog';

export const WORKSHOP_HELP_AREAS = [
  'overview', 'sidebar-tools', 'workshop', 'workshop-memory', 'lightbox', 'draft-edit', 'settings', 'commands'
] as const;

export interface WorkshopHelpSection {
  readonly id: string;
  readonly heading: string;
  readonly body: string;
  readonly searchText: string;
}

export type WorkshopHelpIndex = ReadonlyMap<string, WorkshopHelpSection>;

/**
 * The changelog beside the reference (ADR 2026-11-17, addendum 2026-12-10, C2): none when the
 * host passed no path, unavailable when it did not read, else the newest release that loaded.
 */
export type WorkshopHelpChangelogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'loaded'; readonly latest: WorkshopHelpChangelogLatest };

/** The indexed reference, and the version its overview says it describes. */
export interface WorkshopHelpLoaded {
  readonly referenceVersion: string;
  readonly sections: WorkshopHelpIndex;
  readonly changelog: WorkshopHelpChangelogState;
}

type WorkshopHelpReferenceLoaded = Omit<WorkshopHelpLoaded, 'changelog'>;
type WorkshopHelpChangelogLoaded = { readonly latest: WorkshopHelpChangelogLatest; readonly sections: WorkshopHelpIndex };

export type WorkshopHelpReferencePort = Pick<WorkshopHelpReference, 'load' | 'version' | 'referenceVersion'>;

/** A release version, so the line the log repeats is never free text. */
const REFERENCE_VERSION = /^Reference version: (\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/m;

export class WorkshopHelpReference {
  /** The combined load in flight, or one whose parts all succeeded. A failure is never kept. */
  private loading?: Promise<WorkshopHelpLoaded | undefined>;
  /** Each part's load in flight, or the one that succeeded; the changelog never waits on the reference's retry. */
  private referenceLoading?: Promise<WorkshopHelpReferenceLoaded | undefined>;
  private changelogLoading?: Promise<WorkshopHelpChangelogLoaded | undefined>;
  /** Whether each part's last load failed, so a run of failures logs once and a success ends the run. */
  private failing = false;
  private changelogFailing = false;
  /** The version the reference describes, once a load has read it; never the installed version. */
  private loadedVersion?: string;

  constructor(
    private readonly files: Pick<FileSystem, 'readFile'>,
    private readonly directory: string,
    /** The installed extension's version; the reference names its own. */
    readonly version: string,
    private readonly log: LogSink,
    /** The shipped changelog; a host that passes none has no changelog area (C1). */
    private readonly changelogPath?: string
  ) {}

  /** The reference's own version when a load has read it; undefined before then. Never reads. */
  referenceVersion(): string | undefined {
    return this.loadedVersion;
  }

  load(): Promise<WorkshopHelpLoaded | undefined> {
    this.loading ??= this.combine().then(loaded => {
      if (!loaded || loaded.changelog.kind === 'unavailable') {
        this.loading = undefined;
      }
      return loaded;
    });
    return this.loading;
  }

  private async combine(): Promise<WorkshopHelpLoaded | undefined> {
    const [reference, changelog] = await Promise.all([this.loadReference(), this.loadChangelog()]);
    if (!reference) {
      return undefined;
    }
    if (!this.changelogPath) {
      return { ...reference, changelog: { kind: 'none' } };
    }
    if (!changelog) {
      return { ...reference, changelog: { kind: 'unavailable' } };
    }
    // Reference sections first, so the index's order is the ranking's last tie-break too (C4).
    return {
      ...reference,
      sections: new Map([...reference.sections, ...changelog.sections]),
      changelog: { kind: 'loaded', latest: changelog.latest }
    };
  }

  private loadReference(): Promise<WorkshopHelpReferenceLoaded | undefined> {
    this.referenceLoading ??= this.build().then(
      loaded => {
        this.failing = false;
        this.loadedVersion = loaded.referenceVersion;
        return loaded;
      },
      () => {
        this.referenceLoading = undefined;
        if (!this.failing) {
          this.failing = true;
          this.log.appendLine('[WorkshopHelpReference] reference unavailable');
        }
        return undefined;
      }
    );
    return this.referenceLoading;
  }

  private loadChangelog(): Promise<WorkshopHelpChangelogLoaded | undefined> {
    const changelogPath = this.changelogPath;
    if (!changelogPath) {
      return Promise.resolve(undefined);
    }
    this.changelogLoading ??= this.buildChangelog(changelogPath).then(
      loaded => {
        this.changelogFailing = false;
        return loaded;
      },
      () => {
        this.changelogLoading = undefined;
        if (!this.changelogFailing) {
          this.changelogFailing = true;
          // No path and no error text: the reference still answers (C2).
          this.log.appendLine('[WorkshopHelpReference] changelog unavailable');
        }
        return undefined;
      }
    );
    return this.changelogLoading;
  }

  private async buildChangelog(changelogPath: string): Promise<WorkshopHelpChangelogLoaded> {
    const bytes = await this.files.readFile(changelogPath);
    const document = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n/g, '\n');
    const { sections, releases, refused, latest } = parseWorkshopHelpChangelog(document);
    if (!latest) {
      throw new Error('No usable changelog release');
    }
    this.log.appendLine(
      `[WorkshopHelpReference] changelog releases=${releases} sections=${sections.length} refused=${refused}`
    );
    if (latest.version !== this.version) {
      this.log.appendLine(`[WorkshopHelpReference] changelog version mismatch latest=${latest.version} installed=${this.version}`);
    }
    return { latest, sections: new Map(sections.map(section => [section.id, section])) };
  }

  private async build(): Promise<WorkshopHelpReferenceLoaded> {
    let referenceVersion = '';
    const areas = await Promise.all(WORKSHOP_HELP_AREAS.map(async area => {
      const bytes = await this.files.readFile(path.join(this.directory, area + '.md'));
      const document = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n/g, '\n');
      if (area === 'overview') {
        referenceVersion = REFERENCE_VERSION.exec(document)?.[1] ?? '';
        if (!referenceVersion) {
          throw new Error('Missing reference version');
        }
      }
      return parseSections(area, document);
    }));
    const sections = areas.flat();
    const index = new Map(sections.map(section => [section.id, section]));
    if (index.size !== sections.length) {
      throw new Error('Duplicate help section');
    }
    this.log.appendLine(`[WorkshopHelpReference] areas=${areas.length} sections=${index.size}`);
    if (referenceVersion !== this.version) {
      // A caveat, not a refusal: every result names the version it describes (the sync test is the gate).
      this.log.appendLine(`[WorkshopHelpReference] version mismatch reference=${referenceVersion} installed=${this.version}`);
    }
    return { referenceVersion, sections: index };
  }
}

function parseSections(area: string, document: string): WorkshopHelpSection[] {
  const headings = [...document.matchAll(/^##[ \t]+(.+)$/gm)];
  if (!headings.length) {
    throw new Error('Empty help area');
  }
  return headings.map((match, i) => {
    const heading = match[1].trim();
    const slug = workshopHelpSlug(heading);
    const id = area + '#' + slug;
    const body = document.slice(match.index + match[0].length, headings[i + 1]?.index).trim();
    const { sectionIdCharacters, sectionCharacters } = PROMPT_BUDGETS.workshopHelp;
    if (!slug || id.length > sectionIdCharacters || (`## ${heading}\n${body}`).length > sectionCharacters) {
      throw new Error('Invalid help section');
    }
    return { id, heading, body, searchText: normalizeWorkshopText(heading + '\n' + body) };
  });
}

/**
 * The query as help searches it: terms past the limit leave the phrase too, so a
 * word the result calls "Not searched" can never move a section. Recall keeps the
 * shared parser's whole phrase.
 */
function keptTermsQuery(query: WorkshopQuery): WorkshopQuery {
  const overflow = new Set(query.overflowTerms);
  return overflow.size === 0 ? query : { ...query, phrase: query.phrase.filter(word => !overflow.has(word)) };
}

export function searchWorkshopHelp(index: WorkshopHelpIndex, text: string) {
  const { searchHits, snippetCharacters } = PROMPT_BUDGETS.workshopHelp;
  const query = keptTermsQuery(parseWorkshopQuery(text));
  const matcher = new WorkshopQueryMatcher(query);
  const heading = text.trim().toLowerCase();
  const ranked = [...index.values()].map(section => ({
    section,
    exact: section.heading.toLowerCase() === heading,
    rank: matcher.rank(section.searchText)
  }));
  const allTerms = ranked.some(({ rank }) => rank.matchedTerms === query.terms.length);
  const matches = ranked.filter(({ rank, exact }) =>
    exact || (rank.matchedTerms > 0 && (!allTerms || rank.matchedTerms === query.terms.length))
  ).sort((left, right) =>
    Number(right.exact) - Number(left.exact) ||
    right.rank.matchedTerms - left.rank.matchedTerms ||
    Number(right.rank.phrase) - Number(left.rank.phrase) ||
    right.rank.wholeWords - left.rank.wholeWords ||
    // On an equal match, how-to sections come before release notes (C4).
    Number(workshopHelpChangelogIsSection(left.section.id)) - Number(workshopHelpChangelogIsSection(right.section.id))
  );
  const hits = matches.slice(0, searchHits).map(({ section }) => ({
    id: section.id, heading: section.heading,
    snippet: workshopSearchSnippet(section.body, matcher, snippetCharacters)
  }));
  // Terms past the query limit are never searched; the result names them.
  return { hits, matched: matches.length, ignoredTerms: query.overflowTerms };
}
