/**
 * ProseStatsService
 *
 * Single Responsibility: Wrap PassageProseStats measurement tool and orchestrate prose analysis
 *
 * This service provides:
 * - Thin wrapper around PassageProseStats measurement tool
 * - Per-file analysis of files the source resolver read (manuscript/chapters mode)
 *
 * This wrapper:
 * - Provides a clean extension point for future orchestration
 * - Maintains consistent abstraction level across the codebase
 * - Follows the same pattern as analysis service wrappers (AssistantToolService, etc.)
 * - Owns all prose stats analysis (one text, or each of several files' texts)
 */

import { PassageProseStats } from '@/tools/measure/passageProseStats';

/**
 * Service wrapper for prose statistics analysis
 *
 * Provides prose analysis including:
 * - Word count and sentence count
 * - Average words per sentence
 * - Average sentences per paragraph
 * - Lexical density (content words vs total words)
 * - Dialogue percentage
 * - Word length distribution
 * - Unique word count
 * - Reading time estimates
 * - Pacing metrics
 * - Multi-file analysis (manuscript/chapters mode)
 */
export class ProseStatsService {
  private proseStats: PassageProseStats;

  constructor() {
    this.proseStats = new PassageProseStats();
  }

  /**
   * Analyze prose statistics for the given text
   *
   * @param input - Input object containing text to analyze
   * @returns Prose statistics object with metrics
   */
  analyze(input: { text: string }): any {
    return this.proseStats.analyze(input);
  }

  /**
   * Each file's prose statistics (manuscript/chapters mode), from the text the
   * source resolver already read: each file is read once and keeps its root's
   * name, so two roots' same-named files stay two (2.18 tech-debt sweep,
   * slice 5). Never found again by a relative path.
   */
  analyzeFiles(files: ReadonlyArray<{ relative: string; text: string; root?: string }>): Array<{ path: string; root?: string; stats: any }> {
    return files.map(file => ({
      path: file.relative, ...(file.root !== undefined && { root: file.root }), stats: this.analyze({ text: file.text })
    }));
  }
}
