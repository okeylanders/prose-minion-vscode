import type { WorkshopGesturePlaygroundMenuGroup } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const BUDGET = PROMPT_BUDGETS.workshopWidgets;
export const GESTURE_MENU_START = '===GESTURE_MENU_V1===';
export const GESTURE_MENU_END = '===END_GESTURE_MENU_V1===';

/** The menu frame shared by full generation, alternatives-only generation and More. */
export function decodeGestureMenuFrame(content: string): WorkshopGesturePlaygroundMenuGroup[] {
  const normalized = content.replace(/\r\n?/g, '\n').trim();
  requireGestureFrameMarker(normalized, GESTURE_MENU_START);
  requireGestureFrameMarker(normalized, GESTURE_MENU_END);
  const lines = normalized.split('\n');
  if (lines[0] !== GESTURE_MENU_START || lines[lines.length - 1] !== GESTURE_MENU_END) {
    throw new Error('menu sentinels must frame the entire response');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(lines.slice(1, -1).join('\n'));
  } catch {
    throw new Error('menu JSON did not parse');
  }
  return validateGestureMenu(parsed, BUDGET.gestureGeneratedOptionsPerGroup);
}

export function validateGestureMenu(
  parsed: unknown,
  maximumOptionsPerGroup: number
): WorkshopGesturePlaygroundMenuGroup[] {
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('menu is not an object');
  }
  const object = parsed as Record<string, unknown>;
  const keys = Object.keys(object).sort();
  if (keys.length !== 2 || keys[0] !== 'groups' || keys[1] !== 'version') {
    throw new Error('menu object must carry exactly version and groups');
  }
  if (object.version !== 1) {
    throw new Error('menu version must equal 1');
  }
  if (!Array.isArray(object.groups)) {
    throw new Error('menu groups must be an array');
  }
  if (
    object.groups.length < BUDGET.gestureMenuGroupsMinimum
    || object.groups.length > BUDGET.gestureMenuGroups
  ) {
    throw new Error(
      `menu must carry ${BUDGET.gestureMenuGroupsMinimum}–${BUDGET.gestureMenuGroups} groups`
    );
  }

  const seenOptions = new Set<string>();
  return object.groups.map((groupValue, groupIndex): WorkshopGesturePlaygroundMenuGroup => {
    if (typeof groupValue !== 'object' || groupValue === null || Array.isArray(groupValue)) {
      throw new Error(`group ${groupIndex + 1} is not an object`);
    }
    const group = groupValue as Record<string, unknown>;
    const groupKeys = Object.keys(group).sort();
    if (
      groupKeys.length !== 2
      || groupKeys[0] !== 'heading'
      || groupKeys[1] !== 'options'
    ) {
      throw new Error(`group ${groupIndex + 1} must carry exactly heading and options`);
    }
    if (
      typeof group.heading !== 'string'
      || group.heading.trim().length === 0
      || group.heading.length > BUDGET.gestureOptionCharacters
    ) {
      throw new Error(`group ${groupIndex + 1} heading is invalid`);
    }
    if (!Array.isArray(group.options)) {
      throw new Error(`group ${groupIndex + 1} options must be an array`);
    }
    if (
      group.options.length < BUDGET.gestureOptionsPerGroupMinimum
      || group.options.length > maximumOptionsPerGroup
    ) {
      throw new Error(
        `group ${groupIndex + 1} must carry `
        + `${BUDGET.gestureOptionsPerGroupMinimum}–${maximumOptionsPerGroup} options`
      );
    }

    const options = group.options.map((option, optionIndex): string => {
      if (
        typeof option !== 'string'
        || option.trim().length === 0
        || option.length > BUDGET.gestureOptionCharacters
      ) {
        throw new Error(`group ${groupIndex + 1} option ${optionIndex + 1} is invalid`);
      }
      const trimmed = option.trim();
      if (seenOptions.has(trimmed)) {
        throw new Error('menu contains a duplicate option');
      }
      seenOptions.add(trimmed);
      return trimmed;
    });
    return { heading: group.heading.trim(), options };
  });
}

export function requireGestureFrameMarker(content: string, marker: string): void {
  const occurrences = content.split(marker).length - 1;
  if (occurrences !== 1) {
    throw new Error(
      `${marker} must appear exactly once (found ${occurrences})`
    );
  }
  if (!content.split('\n').includes(marker)) {
    throw new Error(`${marker} must appear alone on its line`);
  }
}
