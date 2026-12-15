import type { ProjectScope, ProjectScopeFault } from '@/application/services/projectScopes/ProjectScope';
import type { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { WorkshopMeasureContext, WorkshopMeasureOutcome, WorkshopMeasurePort } from '@/application/services/workshop/measure/WorkshopMeasurePort';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ProjectScopeFile } from '@shared/types/projectScopeFile';
import { workshopCadenceSentenceSelectionFault, type WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import { WORKSHOP_CADENCE_SENTENCES_REQUIRED } from '@/application/services/workshop/measure/WorkshopMeasureCopy';
import type { WordSearchResult } from '@messages';
import { measureSentenceRows } from '@/tools/measure/measureSentences';
import type { ProseStatsOutput } from '@/tools/measure/passageProseStats';
import { projectScopeDisplayLabel } from '@/application/services/projectScopes/ProjectScopeFiles';
import { measureField } from '@/tools/measure/measureField';
import { workshopFlagRows, workshopFrequencyRows, workshopSearchRows } from './WorkshopMeasureResultRows';
import { workshopStatsRows, type WorkshopStats } from './WorkshopMeasureStatsRows';
import type { StandardsService } from '../resources/StandardsService';
import { WordSearchService } from '../search/WordSearchService';
import { workshopCadenceRows, workshopCadenceSentenceRows, workshopCadenceSummaryRows } from './WorkshopMeasureCadenceRows';
import type { CadenceService } from './CadenceService';
import type { ProseStatsService } from './ProseStatsService';
import type { StyleFlagsService } from './StyleFlagsService';
import type { WordFrequencyService } from './WordFrequencyService';

function scopeRefusal(fault: ProjectScopeFault): Extract<WorkshopMeasureOutcome, { kind: 'refused' }> {
  switch (fault.reason) {
    case 'too-many-files':
      return { kind: 'refused', reason: `${fault.count} files or text sources were requested. A measurement reads at most ${fault.limit}. Narrow the group with match or request fewer sources.` };
    case 'file-too-large': {
      const subject = fault.count === 1 ? '1 source exceeds' : `${fault.count} sources exceed`;
      return { kind: 'refused', reason: `${subject} the per-source limit of ${fault.limit} UTF-8 bytes. The largest is ${fault.largestBytes} bytes. Use a shorter passage or narrow the group with match.` };
    }
    case 'too-many-scopes':
      return { kind: 'refused', reason: `${fault.count} scopes were requested. This measurement accepts at most ${fault.limit}. Request fewer scopes.` };
    default:
      return { kind: 'refused', reason: `Measurement scope refused (${fault.reason}).` };
  }
}

function cadenceByteRefusal(observedSize: string): Extract<WorkshopMeasureOutcome, { kind: 'refused' }> {
  return {
    kind: 'refused',
    reason: `${observedSize} Cadence reads at most ${PROMPT_BUDGETS.workshopMeasure.cadenceBytes} bytes in total. ` +
      'Measure one chapter or passage at a time.'
  };
}

function resolveMarkers(request: WorkshopMeasureFirstRequest, context: WorkshopMeasureContext, fileBytes: number):
  | { kind: 'scopes'; scopes: ProjectScope[] } | Extract<WorkshopMeasureOutcome, { kind: 'refused' }> {
  const bounds = PROMPT_BUDGETS.workshopMeasure;
  if (!request.scopes.length) {
    return { kind: 'refused', reason: 'No measurement scopes were requested. Include at least one scope.' };
  }
  if (request.scopes.length > bounds.scopes) {
    return scopeRefusal({ reason: 'too-many-scopes', count: request.scopes.length, limit: bounds.scopes });
  }
  const scopes: ProjectScope[] = [];
  for (const scope of request.scopes) {
    switch (scope.kind) {
      case 'excerpt':
        if (!context.excerpt?.trim()) {
          return { kind: 'refused', reason: 'The room has no excerpt to measure.' };
        }
        scopes.push({ kind: 'text', label: 'Excerpt', text: context.excerpt });
        break;
      case 'selectedText':
        if (context.selectedTexts.length === 0 || context.selectedTexts.some(text => !text.trim())) {
          return { kind: 'refused', reason: 'No Selected Text is available from this message.' };
        }
        if (context.selectedTexts.length > bounds.files) {
          return scopeRefusal({ reason: 'too-many-files', count: context.selectedTexts.length, limit: bounds.files });
        }
        context.selectedTexts.forEach((text, index) => scopes.push({ kind: 'text', label: `Selected Text ${index + 1}`, text }));
        break;
      case 'file':
      case 'group':
        scopes.push(scope);
        break;
      default:
        return { kind: 'refused', reason: 'This measurement scope is unavailable.' };
    }
  }
  const attached = scopes.filter(scope => scope.kind === 'text');
  if (attached.length > bounds.files) {
    return scopeRefusal({ reason: 'too-many-files', count: attached.length, limit: bounds.files });
  }
  const attachedSizes = attached.map(scope => Buffer.byteLength(scope.text, 'utf8'));
  const oversized = attachedSizes.filter(size => size > fileBytes);
  if (oversized.length) {
    if (request.capability === 'measure.cadence') {
      const bytes = attachedSizes.reduce((sum, size) => sum + size, 0);
      return cadenceByteRefusal(attached.length === scopes.length
        ? `The sources total ${bytes} UTF-8 bytes.`
        : `The supplied text alone totals ${bytes} UTF-8 bytes.`);
    }
    return scopeRefusal({ reason: 'file-too-large', count: oversized.length, largestBytes: Math.max(...oversized), limit: fileBytes });
  }
  return { kind: 'scopes', scopes };
}

/** Measures the same frozen contents as the scope reader admitted. The adapter never opens a path itself. */
export class ProjectWorkshopMeasures implements WorkshopMeasurePort {
  constructor(
    private readonly resolver: Pick<ProjectScopeFiles, 'resolve'>,
    private readonly stats: Pick<ProseStatsService, 'analyze'>,
    private readonly flags: Pick<StyleFlagsService, 'analyze'>,
    private readonly frequency: Pick<WordFrequencyService, 'analyze'>,
    private readonly search: Pick<WordSearchService, 'searchFrozenWords'>,
    private readonly standards: Pick<StandardsService, 'enrichWithStandards'>,
    private readonly cadence?: Pick<CadenceService, 'scan'>
  ) {}

  async run(request: WorkshopMeasureFirstRequest, context: WorkshopMeasureContext): Promise<WorkshopMeasureOutcome> {
    const cancelled = { kind: 'refused', reason: 'Measurement cancelled.' } as const;
    if (context.signal.aborted) {
      return cancelled;
    }
    if (request.capability === 'measure.search' && !WordSearchService.canSearchEveryTarget(request.targets)) {
      return { kind: 'refused', reason: 'Word Search requires a searchable token in every target. No targets were searched.' };
    }
    if (request.capability === 'measure.cadence') {
      const selectionFault = workshopCadenceSentenceSelectionFault(request.view, request.sentences);
      if (selectionFault) {
        return { kind: 'refused', reason: selectionFault === 'missing-cadence-sentences'
          ? WORKSHOP_CADENCE_SENTENCES_REQUIRED : 'The sentence selection is invalid for this cadence view.' };
      }
      if (!this.cadence) {
        throw new Error('Cadence measurements are unavailable.');
      }
    }
    const bounds = PROMPT_BUDGETS.workshopMeasure;
    const fileBytes = request.capability === 'measure.cadence' ? bounds.cadenceBytes : bounds.fileBytes;
    const bounded = resolveMarkers(request, context, fileBytes);
    if (bounded.kind === 'refused') {
      return bounded;
    }
    try {
      // All text comes from the writer's turn. This caller has no authority to sample the live editor.
      // One public marker can represent every Selected Text attached to this message.
      const extraSelections = request.scopes.some(scope => scope.kind === 'selectedText') ? context.selectedTexts.length - 1 : 0;
      const resolved = await this.resolver.resolve(bounded.scopes, { editor: undefined }, { ...bounds, fileBytes, scopes: bounds.scopes + extraSelections });
      if (context.signal.aborted) {
        return cancelled;
      }
      if (resolved.kind === 'refused') {
        if (request.capability === 'measure.cadence' && resolved.refusal.reason === 'file-too-large') {
          // The reader stopped at its per-file safety check; the full readable-text total is unknown.
          return cadenceByteRefusal(`A source was sized at ${resolved.refusal.largestBytes} bytes.`);
        }
        return scopeRefusal(resolved.refusal);
      }
      if (!resolved.files.length) {
        return { kind: 'refused', reason: `No readable sources. Unreadable sources: ${resolved.leftOut.length}.` };
      }
      if (request.capability === 'measure.cadence') {
        const bytes = resolved.files.reduce((sum, file) => sum + Buffer.byteLength(file.text, 'utf8'), 0);
        if (bytes > bounds.cadenceBytes) {
          return cadenceByteRefusal(`The sources total ${bytes} UTF-8 bytes.`);
        }
      }
      if (resolved.files.every(file => !file.text.trim())) {
        return { kind: 'refused', reason: 'The measurement sources contain no text.' };
      }
      const measured = await this.rows(request, resolved.files, context.signal);
      if (context.signal.aborted) {
        return cancelled;
      }
      if (!Array.isArray(measured)) {
        return measured;
      }
      const legend = request.capability === 'measure.search' && !measured.length ? [] : resolved.files.map((file, index) =>
        `F${index + 1} · ${measureField(projectScopeDisplayLabel(file.displayPath, file.absolutePath))}`);
      return { kind: 'rows', rows: [...legend, ...measured], sources: resolved.files.length, omitted: resolved.leftOut.length };
    } catch {
      if (context.signal.aborted) {
        return cancelled;
      }
      if (request.capability === 'measure.cadence') {
        // The participant records an operation failure. An asset error may contain a host path.
        throw new Error('Cadence measurements are unavailable.');
      }
      return { kind: 'refused', reason: 'The measurement could not be completed.' };
    }
  }

  private async rows(request: WorkshopMeasureFirstRequest, files: readonly ProjectScopeFile[], signal: AbortSignal):
    Promise<string[] | Extract<WorkshopMeasureOutcome, { kind: 'refused' }>> {
    if (request.capability === 'measure.cadence') {
      const scans = await this.cadence!.scan(files, signal);
      if (request.view === 'summary') {
        return workshopCadenceSummaryRows(scans);
      }
      if (request.view !== 'words') {
        return scans.flatMap(workshopCadenceSentenceRows);
      }
      // A words request is a fresh measurement. Confirm every requested id before publishing any rows.
      const requested = new Set(request.sentences);
      const selected = scans.map(sentences => sentences.filter(sentence => requested.has(sentence.id)));
      if (selected.reduce((count, sentences) => count + sentences.length, 0) !== requested.size) {
        return { kind: 'refused', reason: 'A requested sentence ID is unavailable in these scopes. Run the sentences view on these scopes again.' };
      }
      return files.flatMap((file, index) => workshopCadenceRows(file.text, selected[index]));
    }
    if (request.capability === 'measure.search') {
      const sources = files.map((file, index) => ({ relative: `F${index + 1}`, text: file.text }));
      const search = this.search.searchFrozenWords(sources, { wordsOrPhrases: [...request.targets] });
      const labels = new Map(files.map((file, index) => [
        sources[index].relative, projectScopeDisplayLabel(file.displayPath, file.absolutePath)
      ]));
      return workshopSearchRows(search.metrics as WordSearchResult, request.sections, labels);
    }
    if (request.capability === 'measure.stats' && request.view === 'sentences') {
      return files.flatMap((file, index) => measureSentenceRows(file.text, index + 1));
    }
    const text = files.map(file => file.text).join('\n\n').trim();
    switch (request.capability) {
      case 'measure.stats': {
        const stats: WorkshopStats = this.stats.analyze({ text });
        const chapterScope = request.scopes.every(scope => scope.kind === 'group' && (scope.group === 'chapters' || scope.group === 'manuscript'));
        if (chapterScope) {
          // The sidebar adds the same chapter metrics before asking for the Settings standard.
          const chapters = files.map((file, index) => ({
            path: `F${index + 1}`,
            stats: this.stats.analyze({ text: file.text }) as ProseStatsOutput
          }));
          stats.perChapterStats = chapters;
          stats.chapterCount = chapters.length;
          stats.averageChapterLength = Math.round(chapters.reduce((sum, chapter) => sum + chapter.stats.wordCount, 0) / chapters.length);
        }
        return workshopStatsRows(await this.standards.enrichWithStandards(stats));
      }
      case 'measure.flags':
        return workshopFlagRows(this.flags.analyze(text));
      case 'measure.frequency':
        return workshopFrequencyRows(this.frequency.analyze(text));
    }
  }
}
