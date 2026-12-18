import { type WorkshopCategorySection } from '@shared/constants/workshopResultSections';
import type { CategoryRelevance, CategoryWordLimit, NGramMode } from '../search';
import type { WorkshopPassageSearchProgress, WorkshopPassageSearchScope } from './passageSearch';

export const WORKSHOP_CATEGORY_SEARCH_ENDINGS = ['complete', 'word-limit', 'stopped', 'provider-failed', 'key-changed'] as const;
export type WorkshopCategorySearchEnded = typeof WORKSHOP_CATEGORY_SEARCH_ENDINGS[number];

export interface WorkshopCategorySearchCounts {
  words: number;
  occurrences: number;
  files: number;
  filesPlanned?: number;
  filesLeftOut?: number;
  calls: { planned: number; answered: number; cut?: number; failed: number; cancelled: number; unsent: number };
  ended: WorkshopCategorySearchEnded;
}

export type WorkshopCategorySearchCardView = (
  | { status: 'pending' | 'cancelled' }
  | { status: 'running'; progress?: WorkshopPassageSearchProgress }
  | { status: 'ready'; counts: WorkshopCategorySearchCounts; partial: boolean; sending?: true }
  | { status: 'delivered'; counts: WorkshopCategorySearchCounts; shown: number; reportHeld: boolean }
) & { authorLeft?: true };

export interface WorkshopCategorySearchRequest {
  category: string;
  scopes: WorkshopPassageSearchScope[];
  relevance: CategoryRelevance;
  ngramMode: NGramMode;
  wordLimit: CategoryWordLimit;
  sections?: WorkshopCategorySection[];
  answer?: 'cancelled';
  /** Derived for the webview. */
  view?: WorkshopCategorySearchCardView;
}

export interface WorkshopCategorySearchDelivery extends WorkshopCategorySearchCounts {
  cardTurnId: string;
  shown: number;
}
