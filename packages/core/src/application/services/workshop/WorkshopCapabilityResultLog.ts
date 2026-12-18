/**
 * The metrics a persona capability's completion log line carries, by
 * family. Each family's metadata names different things, so the switch is
 * exhaustive: a new family must say what it logs instead of inheriting
 * another's "none" (PR #125 review F-01).
 */

import type { WorkshopPersonaAnalysisRunInputs } from '@/application/services/workshop/WorkshopAnalysisInputs';
import {
  WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD,
  workshopCapabilityFamily,
  type WorkshopCapabilityResult
} from '@shared/types/workshopCapabilities';

export function workshopCapabilityResultLogSummary(result: WorkshopCapabilityResult): string {
  const family = workshopCapabilityFamily(result.capability);
  switch (family) {
    case 'analysis':
      return analysisMetrics(result);
    case 'resource':
      return resourceMetrics(result.metadata);
    case 'transcript':
      return recallMetrics(result);
    case 'memory':
      return memoryMetrics(result);
    case 'saved':
      return 'savedRows=' + (typeof result.metadata?.shown === 'number' ? result.metadata.shown : 0);
    case 'lens':
      return lensMetrics(result);
    case 'help': {
      const count = (key: string) => typeof result.metadata?.[key] === 'number' ? result.metadata[key] : 'n/a';
      return `helpMetrics=matches=${count('matchCount')};notShown=${count('notShown')};` +
        `sections=${count('sectionsRead')}/${count('sectionsNamed')};characters=${count('characters')}`;
    }
    case 'history':
      return historyMetrics(result);
    case 'locations':
      return locationsMetrics(result);
    case 'measure': {
      const counters = ['sources', 'omitted', 'rows', 'shown'].map(key => {
        const count = result.metadata?.[key];
        return `${key}=${typeof count === 'number' ? count : 'n/a'}`;
      });
      return `measureMetrics=${counters.join(';')}`;
    }
    case 'problems': {
      const total = result.metadata?.diagnosticCount;
      const shown = result.metadata?.shownCount;
      return `problemsMetrics=shown=${typeof shown === 'number' ? shown : 'n/a'};total=${typeof total === 'number' ? total : 'n/a'}`;
    }
    case 'dictionary':
      // The dictionary's metadata is its own log's business; the line keeps its old shape.
      return 'resourceMetrics=none';
    default: {
      const unhandled: never = family;
      throw new Error(`Unhandled Workshop capability family: ${String(unhandled)}`);
    }
  }
}

function analysisMetrics(result: WorkshopCapabilityResult): string {
  const metadata = result.metadata;
  const inputs = metadata?.analysisInputs as
    | WorkshopPersonaAnalysisRunInputs['provenance']
    | undefined;
  const values = [
    `excerptMode=${inputs?.excerpt.mode ?? 'n/a'}`,
    `excerptWords=${inputs?.excerpt.words ?? 'n/a'}`,
    `contextMode=${inputs?.context.mode ?? 'n/a'}`,
    `contextWords=${inputs?.context.words ?? 'n/a'}`,
    `truncated=${metadata?.truncated === true}`,
    `rejection=${typeof metadata?.rejectionReason === 'string'
      ? `${metadata.rejectionReason}:${String(metadata.rejectionField ?? 'n/a')}`
      : result.status === 'rejected' ? 'unspecified' : 'none'}`
  ];
  return `analysisMetrics=${values.join(';')}`;
}

/**
 * Counts only: a session title or transcript text never reaches the log.
 * The keys are the ones WorkshopTranscriptRecallCapability writes.
 */
function recallMetrics(result: WorkshopCapabilityResult): string {
  const metadata = result.metadata;
  const count = (key: string): number | 'n/a' =>
    typeof metadata?.[key] === 'number' ? metadata[key] as number : 'n/a';
  const word = (key: string): string =>
    typeof metadata?.[key] === 'string' ? metadata[key] as string : 'n/a';
  const values = [
    `outcome=${word('outcome')}`,
    `sessions=${count('sessionCount')}`,
    `parsedBytes=${count('parsedBytes')}`,
    `cacheHits=${count('cacheHits')}`,
    `unreadable=${count('unreadableSessions')}`,
    `characters=${count('characters')}`,
    `truncated=${metadata?.truncated === true}`,
    `limitedBy=${word('limitedBy')}`,
    `rejection=${typeof metadata?.rejectionReason === 'string'
      ? metadata.rejectionReason
      : result.status === 'rejected' ? 'unspecified' : 'none'}`,
    // A result the host withheld from the room names why, by id (ADR 2026-11-05 D7).
    ...(typeof metadata?.[WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD] === 'string'
      ? [`withheld=${String(metadata[WORKSHOP_CAPABILITY_PUBLICATION_WITHHELD])}`]
      : [])
  ];
  return `recallMetrics=${values.join(';')}`;
}

/**
 * Counts only: a memory's title, summary or body never reaches the log
 * (ADR 2026-11-04 D9). The keys are the ones WorkshopProjectMemoryCapability writes.
 */
function memoryMetrics(result: WorkshopCapabilityResult): string {
  const metadata = result.metadata;
  const count = (key: string): number | 'n/a' =>
    typeof metadata?.[key] === 'number' ? metadata[key] as number : 'n/a';
  const word = (key: string): string =>
    typeof metadata?.[key] === 'string' ? metadata[key] as string : 'n/a';
  const values = [
    `outcome=${word('outcome')}`,
    `memories=${count('memoryCount')}`,
    `characters=${count('characters')}`,
    `truncated=${metadata?.truncated === true}`,
    `rejection=${typeof metadata?.rejectionReason === 'string'
      ? metadata.rejectionReason
      : result.status === 'rejected' ? 'unspecified' : 'none'}`
  ];
  return `memoryMetrics=${values.join(';')}`;
}

/**
 * Counts and closed words only: a slug, a subject or lens text never
 * reaches the log (ADR 2026-11-17 D19). The keys are the ones
 * WorkshopLensCapability writes.
 */
function lensMetrics(result: WorkshopCapabilityResult): string {
  const metadata = result.metadata;
  const count = (key: string): number | 'n/a' =>
    typeof metadata?.[key] === 'number' ? metadata[key] as number : 'n/a';
  const word = (key: string): string =>
    typeof metadata?.[key] === 'string' ? metadata[key] as string : 'n/a';
  const values = [
    `outcome=${word('outcome')}`,
    `lenses=${count('lensCount')}`,
    `page=${count('page')}/${count('pages')}`,
    `sections=${count('sectionsRead')}/${count('sectionsNamed')}`,
    `characters=${count('characters')}`,
    `truncated=${metadata?.truncated === true}`,
    `rejection=${typeof metadata?.rejectionReason === 'string'
      ? metadata.rejectionReason
      : result.status === 'rejected' ? 'unspecified' : 'none'}`
  ];
  return `lensMetrics=${values.join(';')}`;
}

/**
 * Counts and closed words only: never a commit id, a subject, an author, a
 * path or diff text (ADR 2026-11-19 D17, G3). The keys are the ones
 * WorkshopHistoryCapability writes.
 */
function historyMetrics(result: WorkshopCapabilityResult): string {
  const metadata = result.metadata;
  const count = (key: string): number | 'n/a' =>
    typeof metadata?.[key] === 'number' ? metadata[key] as number : 'n/a';
  const word = (key: string): string =>
    typeof metadata?.[key] === 'string' ? metadata[key] as string : 'n/a';
  const values = [
    `outcome=${word('outcome')}`,
    `commits=${count('commitsShown')}`,
    `changes=${count('changesShown')}/${count('changes')}`,
    `characters=${count('characters')}`,
    `truncated=${metadata?.truncated === true}`,
    `rejection=${typeof metadata?.rejectionReason === 'string'
      ? metadata.rejectionReason
      : result.status === 'rejected' ? 'unspecified' : 'none'}`
  ];
  return `historyMetrics=${values.join(';')}`;
}

/** Counts and closed words only: never a folder, file name, path or pattern (ADR 2026-11-19 D28). */
function locationsMetrics(result: WorkshopCapabilityResult): string {
  const metadata = result.metadata;
  const value = (key: string): string | number =>
    typeof metadata?.[key] === 'number' || typeof metadata?.[key] === 'string' ? metadata[key] as string | number : 'n/a';
  const keys = ['outcome', 'groups', 'page', 'pages', 'foldersShown', 'patterns', 'kept', 'unmatched', 'incomplete', 'refused'];
  return `locationsMetrics=${keys.map((key) => `${key}=${value(key)}`).join(';')}`;
}

function resourceMetrics(metadata: WorkshopCapabilityResult['metadata']): string {
  if (!metadata) {
    return 'resourceMetrics=none';
  }
  const values = [
    `group=${typeof metadata.group === 'string' ? metadata.group : 'n/a'}`,
    `lines=${typeof metadata.startLine === 'number' ? metadata.startLine : 'n/a'}-${typeof metadata.endLine === 'number' ? metadata.endLine : 'n/a'}`,
    `searchMode=${typeof metadata.searchMode === 'string' ? metadata.searchMode : 'n/a'}`,
    `catalogEntries=${typeof metadata.catalogEntriesScanned === 'number' ? metadata.catalogEntriesScanned : 'n/a'}`,
    // A read's count is the files it delivered (ADR 2026-11-14 D7).
    `files=${typeof metadata.filesScanned === 'number' ? metadata.filesScanned : typeof metadata.fileCount === 'number' ? metadata.fileCount : typeof metadata.filesRead === 'number' ? metadata.filesRead : 'n/a'}`,
    `matches=${typeof metadata.matchCount === 'number' ? metadata.matchCount : 'n/a'}`,
    `bytes=${typeof metadata.bytes === 'number' ? metadata.bytes : typeof metadata.bytesScanned === 'number' ? metadata.bytesScanned : 'n/a'}`,
    `truncated=${metadata.truncated === true}`
  ];
  return `resourceMetrics=${values.join(';')}`;
}
