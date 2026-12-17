import { readWorkshopCategorySections, type WorkshopCategorySection } from '@shared/constants/workshopResultSections';
import {
  CATEGORY_SEARCH_DEFAULTS, CATEGORY_RELEVANCE_OPTIONS, CATEGORY_WORD_LIMIT_OPTIONS, NGRAM_MODE_OPTIONS,
  type CategoryRelevance, type CategoryWordLimit, type NGramMode
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { decodeWorkshopSearchFields, type WorkshopPassageSearchScopeDraft } from '@/utils/workshopReplyPassageSearch';
import { workshopReplyTrailerStructureRejection, type WorkshopReplyTrailerFrame } from '@/utils/workshopReplyTrailerFrames';

export const WORKSHOP_CATEGORY_SEARCH_TAG = 'prose-minion-category-search';
export const WORKSHOP_CATEGORY_SEARCH_REDACTION = '[category search request removed]';
export const WORKSHOP_CATEGORY_SEARCH_ONLY_REPLY_LINE = 'Asked for a category search.';
export const WORKSHOP_CATEGORY_SEARCH_ELEMENTS = ['category', 'group', 'path', 'excerpt', 'relevance', 'ngram-mode', 'word-limit', 'section'] as const;

export interface WorkshopCategorySearchDraft {
  category: string;
  sections?: WorkshopCategorySection[];
  relevance: CategoryRelevance;
  ngramMode: NGramMode;
  wordLimit: CategoryWordLimit;
  scopes: readonly WorkshopPassageSearchScopeDraft[];
}
export type WorkshopCategorySearchRejection = 'misplaced' | 'malformed' | 'cut-off' | 'extra';
export interface WorkshopReplyCategorySearchControl {
  request?: WorkshopCategorySearchDraft;
  rejections: WorkshopCategorySearchRejection[];
}

/** The option choices and defaults are the Search tab's. Only scopes can name a place to search. */
export function decodeWorkshopCategorySearch(inner: string): WorkshopCategorySearchDraft | undefined {
  const values = new Map<string, string>();
  const selections: string[] = [];
  const fields = decodeWorkshopSearchFields(inner, ['category', 'relevance', 'ngram-mode', 'word-limit', 'section'], (name, text) => {
    if (name === 'section') {
      selections.push(text.trim());
      return;
    }
    if (values.has(name) || /[<>]/.test(text)) {
      return 'malformed';
    }
    values.set(name, text.replace(/\s+/g, ' ').trim());
  });
  if (fields.kind !== 'fields' || fields.scopes.length === 0) {
    return undefined;
  }
  const sections = readWorkshopCategorySections(selections);
  if (selections.length && !sections) {
    return undefined;
  }
  const category = values.get('category');
  if (!category || category.length > PROMPT_BUDGETS.workshopPassageSearch.questionCharacters || /[\u0000-\u001f\u007f-\u009f]/u.test(category)) {
    return undefined;
  }
  const relevance = CATEGORY_RELEVANCE_OPTIONS.find(value => value === (values.get('relevance') ?? CATEGORY_SEARCH_DEFAULTS.relevance));
  const ngramMode = NGRAM_MODE_OPTIONS.find(value => value === (values.get('ngram-mode') ?? CATEGORY_SEARCH_DEFAULTS.ngramMode));
  const wordLimit = CATEGORY_WORD_LIMIT_OPTIONS.find(value => String(value) === (values.get('word-limit') ?? String(CATEGORY_SEARCH_DEFAULTS.wordLimit)));
  return relevance && ngramMode && wordLimit ? { category, scopes: fields.scopes, relevance, ngramMode, wordLimit, ...(sections && { sections }) } : undefined;
}

export function judgeWorkshopReplyCategorySearch(
  frames: ReadonlyArray<{ frame: WorkshopReplyTrailerFrame; atTail: boolean }>
): WorkshopReplyCategorySearchControl {
  const result: WorkshopReplyCategorySearchControl = { rejections: [] };
  for (const { frame, atTail } of frames) {
    const structural = workshopReplyTrailerStructureRejection(frame, atTail);
    if (structural) {
      result.rejections.push(structural === 'misplaced' || structural === 'cut-off' ? structural : 'malformed');
      continue;
    }
    const decoded = decodeWorkshopCategorySearch(frame.inner ?? '');
    if (!decoded) {
      result.rejections.push('malformed');
    } else if (result.request) {
      result.rejections.push('extra');
    } else {
      result.request = decoded;
    }
  }
  return result;
}
