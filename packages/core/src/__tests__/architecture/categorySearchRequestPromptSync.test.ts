import * as fs from 'fs';
import * as path from 'path';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { CATEGORY_RELEVANCE_OPTIONS, CATEGORY_WORD_LIMIT_OPTIONS, NGRAM_MODE_OPTIONS } from '@messages/search';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { decodeWorkshopCategorySearch, WORKSHOP_CATEGORY_SEARCH_ELEMENTS, WORKSHOP_CATEGORY_SEARCH_ONLY_REPLY_LINE, WORKSHOP_CATEGORY_SEARCH_TAG } from '@/utils/workshopReplyCategorySearch';
import {
  getWorkshopPersona,
  WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH,
  WORKSHOP_GUEST_BASE_PROMPT_PATH,
  WORKSHOP_HOST_BASE_PROMPT_PATH,
  workshopPersonaSystemPromptPaths
} from '@shared/constants/workshopPersonas';
import { WORKSHOP_TOOL_USE_PROMPT_PATHS, workshopSystemPromptSectionName } from '@/infrastructure/api/services/analysis/WorkshopPersonaSystemPrompt';

const prompt = fs.readFileSync(path.resolve(__dirname, '../../../resources/system-prompts', WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH), 'utf8');
const prose = prompt.replace(/```[\s\S]*?```/g, '');
const forms = [...prompt.matchAll(/```xml\n([\s\S]*?)```/g)].map(([, form]) => form);

describe('category-search request prompt and codec', () => {
  it('teaches the request elements and shared scope bounds', () => {
    const { questionCharacters, scopes } = PROMPT_BUDGETS.workshopPassageSearch;
    const { matchPatterns, patternCharacters } = PROMPT_BUDGETS.contextPaths;
    expect(prose).toContain(`with at most ${questionCharacters} characters`);
    expect(prose).toContain(`from one to ${scopes} distinct places`);
    expect(prose).toContain(`1 to ${matchPatterns} safe, project-relative context-path patterns, each at most ${patternCharacters} characters`);
    const tags = new Set([...prose.matchAll(/`<([a-z-]+)[ />]/g)].map(([, tag]) => tag));
    tags.delete('match');
    tags.delete(WORKSHOP_CATEGORY_SEARCH_TAG);
    tags.delete('prose-minion-category-search-results');
    expect([...tags].sort()).toEqual([...WORKSHOP_CATEGORY_SEARCH_ELEMENTS].sort());
  });

  it('tells the persona the same closed options the sidebar uses', () => {
    const optionNames = (element: string) => {
      const line = prose.split('\n').find(line => line.startsWith(`- Optional \`<${element}>\``))!;
      return [...line.split('The default')[0].matchAll(/`([a-z]+)`/g)].map(([, name]) => name);
    };
    expect(optionNames('relevance')).toEqual(CATEGORY_RELEVANCE_OPTIONS);
    expect(optionNames('ngram-mode')).toEqual(NGRAM_MODE_OPTIONS);
    const limitLine = prose.split('\n').find(line => line.startsWith('- Optional `<word-limit>`'))!;
    const limits = [...limitLine.split('The default')[0].matchAll(/\d+/g)].map(([limit]) => Number(limit));
    expect(limits).toEqual(CATEGORY_WORD_LIMIT_OPTIONS);
  });

  it('works with the tail extractor and says where the results arrive', () => {
    expect(forms).toHaveLength(2);
    const controls = forms.map(form => extractWorkshopReplyControls(`I'll ask for a search.\n\n${form}`, { memoryOpen: false }));
    for (const control of controls) {
      expect(control.categorySearch?.rejections).toEqual([]);
      expect(control.categorySearch?.request).toBeDefined();
      expect(control.rest).toBe("I'll ask for a search.");
    }
    expect(controls[0].categorySearch?.request?.sections).toEqual(['files']);
    expect(controls[1].categorySearch?.request).not.toHaveProperty('sections');
    expect(prose).toContain('With no selection you get summary and context.');
    expect(prose).toContain('Category Search does not offer clusters.');
    const defaults = controls[1].categorySearch!.request!;
    expect(prose).toContain(`The default is \`${defaults.relevance}\`.`);
    expect(prose).toContain(`The default is \`${defaults.ngramMode}\`.`);
    expect(prose).toContain(`The default is ${defaults.wordLimit}.`);
    expect(prose).toContain(`"${WORKSHOP_CATEGORY_SEARCH_ONLY_REPLY_LINE}"`);
    expect(prose).toContain('`<prose-minion-category-search-results>`');
  });

  it('teaches both personas roles and accounts for the prompt under tool use', () => {
    const persona = getWorkshopPersona('jill')!;
    const behavior = { interactionMode: 'balanced', expressionLevel: 'subtle', relationalDepth: 'reserved' } as const;
    for (const base of [WORKSHOP_HOST_BASE_PROMPT_PATH, WORKSHOP_GUEST_BASE_PROMPT_PATH]) {
      expect(workshopPersonaSystemPromptPaths(base, persona, behavior)).toContain(WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH);
    }
    expect(WORKSHOP_TOOL_USE_PROMPT_PATHS.has(WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH)).toBe(true);
    expect(workshopSystemPromptSectionName(WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH, persona)).toBe('Category search requests');
  });
});

describe('Category Search delivery sections', () => {
  const base = '<category>tea things</category><excerpt/>';
  it('canonicalizes allowed sections, with old requests still omitting the field', () => {
    expect(decodeWorkshopCategorySearch(base)).not.toHaveProperty('sections');
    expect(decodeWorkshopCategorySearch(base + '<section>context</section><section>files</section>'))
      .toMatchObject({ sections: ['files', 'context'] });
  });
  it.each(['', 'clusters', 'FILES', 'files</section><section>files'])('rejects %s', value => {
    expect(decodeWorkshopCategorySearch(base + '<section>' + value + '</section>')).toBeUndefined();
  });
});
