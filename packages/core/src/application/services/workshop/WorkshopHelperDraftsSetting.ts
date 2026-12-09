/**
 * Whether the Workshop's automatic helper drafts are on
 * (`proseMinion.workshop.helperDrafts`; ADR 2026-11-05 amendment D8), read
 * the one way every reader reads it: the memory sheet's route, the config
 * watcher's push and the session sheets' route.
 *
 * - **The writer's opt-out survives an unfinished rename** (PR #399 review,
 *   P2). The app copies the old key (`workshop.memory.helperDrafts`) to the
 *   new one at activation, level by level, and keeps the old key where a
 *   write failed. Until that copy lands, a level holding the old key and not
 *   the new is still the writer's choice: the old key's value is read when it
 *   sits at a more specific level than the new key's, so a failed copy of
 *   `false` never reads as the new key's default, on.
 * - **Only an explicit `false` turns drafting off**
 *   (`coerceWorkshopHelperDrafts`).
 */

import {
  WORKSHOP_HELPER_DRAFTS_LEGACY_KEY,
  WORKSHOP_HELPER_DRAFTS_SETTING,
  coerceWorkshopHelperDrafts
} from '@messages';
import type { SettingsLevel, SettingsStore } from '@/platform';

/** The levels from least to most specific, as VS Code merges them. */
const LEVELS_BY_SPECIFICITY: readonly SettingsLevel[] = ['default', 'user', 'workspace', 'workspace-folder'];
const rank = (level: SettingsLevel): number => LEVELS_BY_SPECIFICITY.indexOf(level);

export type WorkshopHelperDraftsSettings = Pick<SettingsStore, 'get' | 'levelOf'>;

export function workshopHelperDraftsEnabled(settings: WorkshopHelperDraftsSettings): boolean {
  const { section, key } = WORKSHOP_HELPER_DRAFTS_SETTING;
  const legacyLevel = settings.levelOf(section, WORKSHOP_HELPER_DRAFTS_LEGACY_KEY);
  if (rank(legacyLevel) > rank(settings.levelOf(section, key))) {
    return coerceWorkshopHelperDrafts(settings.get<unknown>(section, WORKSHOP_HELPER_DRAFTS_LEGACY_KEY));
  }
  return coerceWorkshopHelperDrafts(settings.get<unknown>(section, key));
}
