/** One output order for local Word Search and paid Category Search. */
export const WORKSHOP_RESULT_SECTIONS = ['summary', 'files', 'context', 'clusters'] as const;
export type WorkshopResultSection = typeof WORKSHOP_RESULT_SECTIONS[number];
export type WorkshopCategorySection = Exclude<WorkshopResultSection, 'clusters'>;

export const WORKSHOP_WORD_SEARCH_DEFAULT_SECTIONS = ['summary', 'files'] as const;
export const WORKSHOP_CATEGORY_DEFAULT_SECTIONS = ['summary', 'context'] as const;

export function readWorkshopResultSections(values: readonly unknown[]): WorkshopResultSection[] | undefined {
  const selected = WORKSHOP_RESULT_SECTIONS.filter(section => values.includes(section));
  return selected.length > 0 && selected.length === values.length ? selected : undefined;
}

export function readWorkshopCategorySections(values: readonly unknown[]): WorkshopCategorySection[] | undefined {
  const sections = readWorkshopResultSections(values);
  return sections?.every((section): section is WorkshopCategorySection => section !== 'clusters') ? sections : undefined;
}
