import type { ProjectScope } from '@/application/services/projectScopes/ProjectScope';
import type { ProjectScopeFiles } from '@/application/services/projectScopes/ProjectScopeFiles';
import type { WorkshopMeasureContext, WorkshopMeasureOutcome, WorkshopMeasurePort } from '@/application/services/workshop/measure/WorkshopMeasurePort';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { ProjectScopeFile } from '@shared/types/projectScopeFile';
import type { WorkshopMeasureFirstRequest } from '@shared/types/workshopCapabilities';
import type { WordSearchResult } from '@messages';
import type { ComparisonItem } from '@/application/services/StandardsComparisonService';
import { proseSentenceSpans } from '@/tools/measure/passageProseStats';
import type { StyleFlagsOutput } from '@/tools/measure/styleFlags';
import type { WordFrequencyOutput } from '@/tools/measure/wordFrequency';
import { countWords } from '@/utils/textUtils';
import type { StandardsService } from '../resources/StandardsService';
import { WordSearchService } from '../search/WordSearchService';
import type { ProseStatsService } from './ProseStatsService';
import type { StyleFlagsService } from './StyleFlagsService';
import type { WordFrequencyService } from './WordFrequencyService';

function resolveMarkers(request: WorkshopMeasureFirstRequest, context: WorkshopMeasureContext):
  | { kind: 'scopes'; scopes: ProjectScope[] } | Extract<WorkshopMeasureOutcome, { kind: 'refused' }> {
  const bounds = PROMPT_BUDGETS.workshopMeasure;
  if (!request.scopes.length || request.scopes.length > bounds.scopes) {
    return { kind: 'refused', reason: 'Invalid number of measurement scopes.' };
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
          return { kind: 'refused', reason: 'Too many Selected Text sources.' };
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
    return { kind: 'refused', reason: 'Too many text sources.' };
  }
  if (attached.some(scope => Buffer.byteLength(scope.text, 'utf8') > bounds.fileBytes)) {
    return { kind: 'refused', reason: 'A text source exceeds the measurement byte limit.' };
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
    private readonly standards: Pick<StandardsService, 'enrichWithStandards'>
  ) {}

  async run(request: WorkshopMeasureFirstRequest, context: WorkshopMeasureContext): Promise<WorkshopMeasureOutcome> {
    const cancelled = { kind: 'refused', reason: 'Measurement cancelled.' } as const;
    if (context.signal.aborted) {
      return cancelled;
    }
    if (request.capability === 'measure.search' && !WordSearchService.canSearchEveryTarget(request.targets)) {
      return { kind: 'refused', reason: 'Word Search requires a searchable token in every target. No targets were searched.' };
    }
    const bounded = resolveMarkers(request, context);
    if (bounded.kind === 'refused') {
      return bounded;
    }
    try {
      // All text comes from the writer's turn. This caller has no authority to sample the live editor.
      const resolved = await this.resolver.resolve(bounded.scopes, { editor: undefined }, PROMPT_BUDGETS.workshopMeasure);
      if (context.signal.aborted) {
        return cancelled;
      }
      if (resolved.kind === 'refused') {
        return { kind: 'refused', reason: `Measurement scope refused (${resolved.refusal.reason}).` };
      }
      if (!resolved.files.length) {
        return { kind: 'refused', reason: `No readable sources. Unreadable sources: ${resolved.leftOut.length}.` };
      }
      if (resolved.files.every(file => !file.text.trim())) {
        return { kind: 'refused', reason: 'The measurement sources contain no text.' };
      }
      const rows = await this.rows(request, resolved.files);
      return context.signal.aborted ? cancelled : { kind: 'rows', rows, sources: resolved.files.length, omitted: resolved.leftOut.length };
    } catch {
      return { kind: 'refused', reason: 'The measurement could not be completed.' };
    }
  }

  private async rows(request: WorkshopMeasureFirstRequest, files: readonly ProjectScopeFile[]): Promise<string[]> {
    if (request.capability === 'measure.search') {
      const sources = files.map((file, index) => ({ relative: `F${index + 1}`, text: file.text }));
      const search = this.search.searchFrozenWords(sources, { wordsOrPhrases: [...request.targets] });
      const targets: WordSearchResult['targets'] = search.metrics.targets;
      return targets.map(target => `${target.target}: ${target.totalOccurrences} occurrences in ${target.filesWithMatches} sources`);
    }
    const text = files.map(file => file.text).join('\n\n').trim();
    switch (request.capability) {
      case 'measure.stats': {
        if (request.view === 'sentences') {
          return files.flatMap((file, index) => proseSentenceSpans(file.text).map((span, sentence) =>
            `F${index + 1}:S${sentence + 1} · words ${countWords(file.text.slice(span.start, span.end))}`));
        }
        const base = this.stats.analyze({ text });
        const enriched = await this.standards.enrichWithStandards(base);
        const items: ComparisonItem[] = enriched.comparison?.items ?? [];
        return [`Words: ${enriched.wordCount}`, `Sentences: ${enriched.sentenceCount}`, `Paragraphs: ${enriched.paragraphCount}`,
          ...items.map(item => `${item.label}: ${item.value} (${item.status})`)];
      }
      case 'measure.flags': {
        const result: StyleFlagsOutput = this.flags.analyze(text);
        return result.flags.map(flag => `${flag.type}: ${flag.count}`);
      }
      case 'measure.frequency': {
        const result: WordFrequencyOutput = this.frequency.analyze(text);
        return [`Total words: ${result.totalWords}`, `Unique words: ${result.uniqueWords}`,
          ...result.topWords.map(entry => `${boundedText(entry.word)}: ${entry.count}`)];
      }
    }
  }
}

/** Bound free prose without splitting a Unicode code point. */
function boundedText(text: string): string {
  const limit = PROMPT_BUDGETS.workshopMeasure.textCharacters;
  if (text.length <= limit) {
    return text;
  }
  const characters = Array.from(text);
  return characters.length > limit ? characters.slice(0, limit - 1).join('') + '…' : text;
}
