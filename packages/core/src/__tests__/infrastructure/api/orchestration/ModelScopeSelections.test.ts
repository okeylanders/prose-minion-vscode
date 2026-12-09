/**
 * ModelScopeSelections (Lightbox Slice 4L): the one rule that turns the
 * `proseMinion.*Model` settings into the model each scope runs on. The
 * Lightbox and Craft Flags (Draft Edit Slice 3c) each follow the assistant
 * model (the Workshop's), and the helper (ADR 2026-11-05 D3) Proofread's,
 * until they have one of their own. Model ids are placeholders.
 */
import { DEFAULT_MODEL_SELECTIONS } from '@shared/constants/defaultModelSelections';
import {
  MODEL_SCOPE_SETTING_KEYS,
  followingModelScopes,
  ownFollowingModel,
  resolveModelScopeSelections
} from '@orchestration/ModelScopeSelections';
import { MODEL_SCOPE_FOLLOWS, isFollowingModelScope } from '@messages';

const WORKSHOP = 'placeholder/workshop-model';
const LIGHTBOX = 'placeholder/lightbox-model';

/** A settings store over plain values; `undefined` is an unset key, as VS Code reads it. */
function settingsOf(values: Record<string, unknown>) {
  return {
    get: <T>(_section: string, key: string, fallback?: T) => (values[key] !== undefined ? values[key] as T : fallback)
  };
}

describe('resolveModelScopeSelections: the Lightbox model scope (Slice 4L)', () => {
  it('runs the Lightbox on its own model once one is set', () => {
    expect(resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP, lightboxModel: LIGHTBOX })))
      .toMatchObject({ assistant: WORKSHOP, lightbox: LIGHTBOX });
  });

  it('falls back to the assistant model while it is unset', () => {
    expect(resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP })))
      .toMatchObject({ assistant: WORKSHOP, lightbox: WORKSHOP });
  });

  it.each([
    ['empty, the manifest default', ''],
    ['only whitespace', '   ']
  ])('reads a blank setting (%s) as unset', (_name, blank) => {
    expect(resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP, lightboxModel: blank })).lightbox)
      .toBe(WORKSHOP);
  });

  it('falls back again once the setting is cleared', () => {
    const values: Record<string, unknown> = { assistantModel: WORKSHOP, lightboxModel: LIGHTBOX };
    expect(resolveModelScopeSelections(settingsOf(values)).lightbox).toBe(LIGHTBOX);

    values.lightboxModel = undefined;
    expect(resolveModelScopeSelections(settingsOf(values)).lightbox).toBe(WORKSHOP);
  });

  it('follows the assistant model after its own default, so it always names a model', () => {
    const defaults = resolveModelScopeSelections(settingsOf({}));
    expect(defaults.assistant).not.toBe('');
    expect(defaults.lightbox).toBe(defaults.assistant);
  });

  it('trims an own model, and a Lightbox model never moves the assistant model', () => {
    const selections = resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP, lightboxModel: `  ${LIGHTBOX} ` }));
    expect(selections.lightbox).toBe(LIGHTBOX);
    expect(selections.assistant).toBe(WORKSHOP);
  });

  it('keeps the other scopes exactly as before: their own setting or default, a blank one kept blank', () => {
    const defaults = resolveModelScopeSelections(settingsOf({}));
    expect(resolveModelScopeSelections(settingsOf({ contextModel: '', dictionaryModel: 'placeholder/dictionary-model' }))).toEqual({
      assistant: defaults.assistant,
      dictionary: 'placeholder/dictionary-model',
      context: '',
      category: DEFAULT_MODEL_SELECTIONS.category,
      widget: DEFAULT_MODEL_SELECTIONS.widget,
      lightbox: defaults.assistant,
      proofread: DEFAULT_MODEL_SELECTIONS.proofread,
      craft: defaults.assistant,
      cadence: defaults.assistant,
      helper: DEFAULT_MODEL_SELECTIONS.proofread,
      passageSearch: DEFAULT_MODEL_SELECTIONS.category
    });
  });
});

describe('resolveModelScopeSelections: the Craft Flags model scope (Draft Edit Slice 3c)', () => {
  const CRAFT = 'placeholder/craft-model';

  it('follows the assistant model until it has its own, and moves when that one does', () => {
    const values: Record<string, unknown> = { assistantModel: WORKSHOP };
    expect(resolveModelScopeSelections(settingsOf(values)).craft).toBe(WORKSHOP);
    expect(followingModelScopes(settingsOf(values))).toContain('craft');

    values.assistantModel = 'placeholder/workshop-model-next';
    expect(resolveModelScopeSelections(settingsOf(values)).craft).toBe('placeholder/workshop-model-next');
  });

  it('runs on its own model once picked, apart from the Lightbox\'s, and the assistant model never moves it', () => {
    const values: Record<string, unknown> = { assistantModel: WORKSHOP, craftModel: ` ${CRAFT} ` };
    expect(resolveModelScopeSelections(settingsOf(values))).toMatchObject({ assistant: WORKSHOP, lightbox: WORKSHOP, craft: CRAFT });
    expect(followingModelScopes(settingsOf(values))).toEqual(['lightbox', 'cadence', 'helper', 'passageSearch']);

    values.assistantModel = 'placeholder/workshop-model-next';
    expect(resolveModelScopeSelections(settingsOf(values)).craft).toBe(CRAFT);
  });

  it('never moves the Lightbox\'s model, nor the Lightbox\'s it', () => {
    expect(resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP, lightboxModel: LIGHTBOX })).craft).toBe(WORKSHOP);
    expect(resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP, craftModel: 'placeholder/craft-model' })).lightbox).toBe(WORKSHOP);
  });
});

describe('resolveModelScopeSelections: the Proofread model scope (ADR 2026-10-21 D6)', () => {
  const PROOFREAD = 'placeholder/proofread-model';

  it('defaults to the inexpensive Proofread model, never the assistant model', () => {
    const selections = resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP }));
    expect(selections.proofread).toBe(DEFAULT_MODEL_SELECTIONS.proofread);
    expect(selections.proofread).not.toBe(WORKSHOP);
  });

  it('runs on its own setting, and the assistant model never moves it', () => {
    const values: Record<string, unknown> = { assistantModel: WORKSHOP, proofreadModel: PROOFREAD };
    expect(resolveModelScopeSelections(settingsOf(values)).proofread).toBe(PROOFREAD);

    values.assistantModel = 'placeholder/workshop-model-next';
    expect(resolveModelScopeSelections(settingsOf(values)).proofread).toBe(PROOFREAD);
  });

  it('is an own scope: it is never reported as following', () => {
    expect(followingModelScopes(settingsOf({}))).not.toContain('proofread');
    expect(isFollowingModelScope('proofread')).toBe(false);
  });
});

describe('resolveModelScopeSelections: the helper model scope (ADR 2026-11-05 D3)', () => {
  const PROOFREAD = 'placeholder/proofread-model';
  const HELPER = 'placeholder/helper-model';

  it('follows Proofread\'s model, not the assistant\'s, while it has none of its own', () => {
    expect(resolveModelScopeSelections(settingsOf({ assistantModel: WORKSHOP })).helper).toBe(DEFAULT_MODEL_SELECTIONS.proofread);
    const values: Record<string, unknown> = { assistantModel: WORKSHOP, proofreadModel: PROOFREAD, helperModel: '' };
    expect(resolveModelScopeSelections(settingsOf(values)).helper).toBe(PROOFREAD);
    expect(followingModelScopes(settingsOf(values))).toContain('helper');

    values.proofreadModel = 'placeholder/proofread-model-next';
    expect(resolveModelScopeSelections(settingsOf(values)).helper).toBe('placeholder/proofread-model-next');
    values.assistantModel = 'placeholder/workshop-model-next';
    expect(resolveModelScopeSelections(settingsOf(values)).helper).toBe('placeholder/proofread-model-next');
  });

  it('runs on its own model once the writer picks one, and Proofread never moves it, nor it Proofread', () => {
    const values: Record<string, unknown> = { proofreadModel: PROOFREAD, helperModel: ` ${HELPER} ` };
    expect(resolveModelScopeSelections(settingsOf(values))).toMatchObject({ proofread: PROOFREAD, helper: HELPER });
    expect(followingModelScopes(settingsOf(values))).not.toContain('helper');

    values.proofreadModel = 'placeholder/proofread-model-next';
    expect(resolveModelScopeSelections(settingsOf(values))).toMatchObject({ proofread: 'placeholder/proofread-model-next', helper: HELPER });
  });

  it('follows again once its setting is cleared', () => {
    expect(resolveModelScopeSelections(settingsOf({ proofreadModel: PROOFREAD, helperModel: '   ' })).helper).toBe(PROOFREAD);
  });
});

describe('the following scopes', () => {
  it('reports which scopes have no model of their own', () => {
    expect(followingModelScopes(settingsOf({ assistantModel: WORKSHOP }))).toEqual(['lightbox', 'craft', 'cadence', 'helper', 'passageSearch']);
    expect(followingModelScopes(settingsOf({ assistantModel: WORKSHOP, lightboxModel: LIGHTBOX }))).toEqual(['craft', 'cadence', 'helper', 'passageSearch']);
    expect(followingModelScopes(settingsOf({
      assistantModel: WORKSHOP, lightboxModel: LIGHTBOX, craftModel: 'placeholder/craft-model', helperModel: 'placeholder/helper-model'
    }))).toEqual(['cadence', 'passageSearch']);
    expect(followingModelScopes(settingsOf({
      assistantModel: WORKSHOP, lightboxModel: LIGHTBOX, craftModel: 'placeholder/craft-model', helperModel: 'placeholder/helper-model',
      cadenceModel: 'placeholder/listen-model', passageSearchModel: 'placeholder/passage-model'
    }))).toEqual([]);
    expect(ownFollowingModel(settingsOf({ lightboxModel: 42 }), 'lightbox')).toBeUndefined();
  });

  it('names a setting for every scope, and follows only from a scope with its own', () => {
    expect(MODEL_SCOPE_SETTING_KEYS).toEqual({
      assistant: 'assistantModel',
      dictionary: 'dictionaryModel',
      context: 'contextModel',
      category: 'categoryModel',
      widget: 'widgetModel',
      lightbox: 'lightboxModel',
      proofread: 'proofreadModel',
      craft: 'craftModel',
      cadence: 'cadenceModel',
      helper: 'helperModel',
      passageSearch: 'passageSearchModel'
    });
    expect(MODEL_SCOPE_FOLLOWS).toEqual({ lightbox: 'assistant', craft: 'assistant', cadence: 'assistant', helper: 'proofread', passageSearch: 'category' });
    expect(['lightbox', 'craft', 'cadence', 'helper', 'passageSearch', 'assistant', 'proofread', 'widget', 'toString', undefined].map(isFollowingModelScope))
      .toEqual([true, true, true, true, true, false, false, false, false, false]);
  });

  it('never follows a following scope, so one lookup always names an own scope\'s model', () => {
    for (const followed of Object.values(MODEL_SCOPE_FOLLOWS)) {
      expect(isFollowingModelScope(followed)).toBe(false);
    }
  });
});

describe('resolveModelScopeSelections: the Passage Search model scope (ADR 2026-11-20 D14)', () => {
  it('follows Category Search\'s model until picked, and moves when that one does', () => {
    expect(resolveModelScopeSelections(settingsOf({})).passageSearch).toBe(DEFAULT_MODEL_SELECTIONS.category);
    expect(resolveModelScopeSelections(settingsOf({ categoryModel: 'placeholder/category-model' })).passageSearch).toBe('placeholder/category-model');
  });

  it('runs on its own model once picked, and never changes Category Search\'s', () => {
    const selections = resolveModelScopeSelections(settingsOf({ categoryModel: 'placeholder/category-model', passageSearchModel: ' placeholder/passage-model ' }));
    expect(selections.passageSearch).toBe('placeholder/passage-model');
    expect(selections.category).toBe('placeholder/category-model');
    expect(followingModelScopes(settingsOf({ passageSearchModel: 'placeholder/passage-model' }))).not.toContain('passageSearch');
  });
});
