/**
 * How a following model scope is offered to the writer (Lightbox Slice 4L;
 * Craft Flags, Draft Edit Slice 3c).
 *
 * The Lightbox, Craft Flags, Listen, the helper and Passage Search have no model of their own until
 * the writer picks one; until then each runs on the model of the scope it
 * follows (`MODEL_SCOPE_FOLLOWS`: the Workshop's, Proofread's for the
 * helper, or Category Search's for Passage Search) and moves when that one does. Every picker that shows such a model (the
 * Lightbox's header chip, the Settings overlay's rows) says so in these
 * words. Presentation only: no transport.
 */
import type { FollowingModelScope, ModelOption } from '@messages';

export interface ModelFollowCopy {
  /** The choice's name, before the followed model's: "Same as Workshop". */
  label: string;
  /** What following does, under the choice. */
  description: string;
}

export const MODEL_FOLLOW_COPY: Readonly<Record<FollowingModelScope, ModelFollowCopy>> = {
  lightbox: {
    label: 'Same as Workshop',
    description: 'The Lightbox reads with the Workshop’s model and follows it when it changes. ' +
      'Pick a model to give the Lightbox its own; the Workshop keeps its model either way.'
  },
  craft: {
    label: 'Same as Workshop',
    description: 'Craft Flags reads with the Workshop’s model and follows it when it changes. ' +
      'Pick a model to give Craft Flags its own; the Workshop keeps its model either way.'
  },
  cadence: {
    label: 'Same as Workshop',
    description: 'Rhythm reading follows the Workshop’s model when it changes. Pick a model to use it for Rhythm reading.'
  },
  helper: {
    label: 'Same as Proofread',
    description: 'The helper drafts with Proofread’s model and follows it when it changes. ' +
      'Pick a model to give the helper its own; Proofread keeps its model either way.'
  },
  passageSearch: {
    label: 'Same as Category Search',
    description: 'Passage Search reads with Category Search’s model and follows it when it changes. ' +
      'Pick a model to give Passage Search its own; Category Search keeps its model either way.'
  }
};

/** The choice as the writer reads it, with the followed model's label in parentheses ("Same as Workshop (…)"), or bare before that model is known. */
export function modelFollowLabel(
  scope: FollowingModelScope,
  followedModelId: string | undefined,
  options: readonly Pick<ModelOption, 'id' | 'label'>[]
): string {
  const name = MODEL_FOLLOW_COPY[scope].label;
  if (!followedModelId) {
    return name;
  }
  const model = options.find((option) => option.id === followedModelId)?.label ?? followedModelId;
  return `${name} (${model})`;
}
