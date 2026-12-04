import type { ComparisonItem, PublishingFormatSummary } from '@/application/services/StandardsComparisonService';
import type { ProseStatsOutput } from '@/tools/measure/passageProseStats';
import { measureField } from '@/tools/measure/measureField';

/** The Settings service's enrichment of the same statistics and chapter inputs used by Metrics. */
export interface WorkshopStats extends ProseStatsOutput {
  chapterCount?: number;
  averageChapterLength?: number;
  /** `root`: the chapter's workspace folder, only when several are open (the Metrics tab's chapter table). */
  perChapterStats?: { path: string; root?: string; stats: ProseStatsOutput }[];
  comparison?: { items: ComparisonItem[] };
  publishingFormat?: PublishingFormatSummary;
}

const scalarLabels = {
  wordCount: 'Words',
  sentenceCount: 'Sentences',
  paragraphCount: 'Paragraphs',
  averageWordsPerSentence: 'Average words per sentence',
  averageSentencesPerParagraph: 'Average sentences per paragraph',
  dialoguePercentage: 'Dialogue (%)',
  lexicalDensity: 'Lexical density (%)',
  pacing: 'Pacing',
  readabilityScore: 'Readability score',
  readabilityGrade: 'Readability grade',
  readingTime: 'Reading time',
  readingTimeMinutes: 'Reading time (minutes)',
  readingTimeHours: 'Reading time (hours)',
  uniqueWordCount: 'Unique words',
  stopwordRatio: 'Stopwords (%)',
  hapaxPercent: 'Words occurring once (%)',
  hapaxCount: 'Words occurring once',
  typeTokenRatio: 'Type-token ratio (%)',
  vocabularyDiversity: 'Vocabulary diversity (%)'
} satisfies Record<Exclude<keyof ProseStatsOutput, 'wordLengthDistribution'>, string>;

function scalarRows(stats: ProseStatsOutput): string[] {
  const rows: string[] = [];
  for (const key of Object.keys(scalarLabels) as Array<keyof typeof scalarLabels>) {
    const value = stats[key];
    if (value !== undefined) {
      rows.push(`${scalarLabels[key]}: ${value}`);
    }
  }
  const distribution = stats.wordLengthDistribution;
  if (distribution) {
    rows.push(`Word lengths (%): 1–3 letters ${distribution['1_to_3_letters']}, 4–6 letters ${distribution['4_to_6_letters']}, 7+ letters ${distribution['7_plus_letters']}`);
  }
  return rows;
}

function range(bounds?: { min?: number; max?: number }): string {
  if (bounds?.min === undefined && bounds?.max === undefined) {
    return '';
  }
  return ` · range ${bounds.min ?? 'unspecified'}–${bounds.max ?? 'unspecified'}`;
}

export function workshopStatsRows(stats: WorkshopStats): string[] {
  const rows = scalarRows(stats);
  if (stats.chapterCount !== undefined) {
    rows.push(`Chapters: ${stats.chapterCount}`, `Average chapter length (words): ${stats.averageChapterLength}`);
  }
  for (const item of stats.comparison?.items ?? []) {
    rows.push(`Standard · ${measureField(item.label)}: ${item.value} (${item.status})${range(item.standard)}`);
  }
  const format = stats.publishingFormat;
  if (format) {
    rows.push(`Trim size (inches): ${format.trimSize.width_inches} × ${format.trimSize.height_inches} (${measureField(format.trimSize.label)})`);
    if (Number.isFinite(format.wordsPerPage)) {
      rows.push(`Words per page: ${format.wordsPerPage}`);
    }
    rows.push(`Estimated pages: ${Number.isFinite(format.estimatedPageCount) ? format.estimatedPageCount : 'unavailable'} (${format.status})${range(format.pageCountRange)}`);
  }
  for (const chapter of stats.perChapterStats ?? []) {
    rows.push(...scalarRows(chapter.stats).map(row => `${chapter.path} · ${row}`));
  }
  return rows;
}
