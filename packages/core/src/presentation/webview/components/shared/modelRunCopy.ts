import type { ModelReasoningEffort, ModelScope, ModelServiceTier } from '@messages';

export const MODEL_SERVICE_TIER_LABEL: Readonly<Record<ModelServiceTier, string>> = {
  economy: 'Economy', standard: 'Standard', fast: 'Fast'
};

export function modelReasoningLabel(effort: ModelReasoningEffort): string {
  if (effort === 'none') {
    return 'Off';
  }
  return effort === 'xhigh' ? 'Extra high' : effort[0].toUpperCase() + effort.slice(1);
}

export const MODEL_RUN_SCOPE_LABEL: Readonly<Record<ModelScope, string>> = {
  assistant: 'the Workshop',
  dictionary: 'Dictionary',
  context: 'the Context Assistant',
  category: 'Category Search',
  widget: 'Conversation Widgets',
  lightbox: 'the Lightbox',
  proofread: 'Proofread',
  craft: 'Craft Flags',
  cadence: 'Rhythm reading',
  helper: 'the helper',
  passageSearch: 'Passage Search'
};
