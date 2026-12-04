/**
 * ProseStatsService Tests
 *
 * Tests for prose statistics service including:
 * - Single text analysis
 * - Per-file analysis of texts the source resolver read (manuscript/chapters mode)
 */

import { ProseStatsService } from '@services/measurement/ProseStatsService';

describe('ProseStatsService', () => {
  let service: ProseStatsService;

  beforeEach(() => {
    service = new ProseStatsService();
  });

  describe('analyze', () => {
    it('should analyze single text and return prose stats', () => {
      const input = { text: 'This is a test. It has two sentences.' };
      const result = service.analyze(input);

      expect(result).toBeDefined();
      expect(result.wordCount).toBe(8);
      expect(result.sentenceCount).toBe(2);
    });

    it('should handle empty text', () => {
      const input = { text: '' };
      const result = service.analyze(input);

      expect(result).toBeDefined();
      expect(result.wordCount).toBe(0);
    });
  });

  describe('analyzeFiles', () => {
    it('analyzes each file by its own label and text, in order', () => {
      const results = service.analyzeFiles([
        { relative: 'chapter1.txt', text: 'This is chapter one. It has two sentences.' },
        { relative: 'chapter2.txt', text: 'Alice ran.' }
      ]);

      expect(results.map(result => [result.path, result.stats.wordCount, result.stats.sentenceCount]))
        .toEqual([['chapter1.txt', 8, 2], ['chapter2.txt', 2, 1]]);
    });

    it('keeps two files that share a name, each with its own figures', () => {
      const results = service.analyzeFiles([
        { relative: 'alice/ch01.md', text: 'Alice fell. She fell a long way.' },
        { relative: 'hatter/ch01.md', text: 'The Hatter poured tea.' }
      ]);

      expect(results.map(result => [result.path, result.stats.wordCount])).toEqual([['alice/ch01.md', 7], ['hatter/ch01.md', 4]]);
    });

    it('returns nothing for no files', () => {
      expect(service.analyzeFiles([])).toEqual([]);
    });
  });
});
