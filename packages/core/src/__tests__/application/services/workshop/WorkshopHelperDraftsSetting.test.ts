import { workshopHelperDraftsEnabled } from '@/application/services/workshop/WorkshopHelperDraftsSetting';
import type { SettingsLevel } from '@/platform';

const NEW = 'workshop.helperDrafts';
const OLD = 'workshop.memory.helperDrafts';

function settings(entries: Record<string, { value: unknown; level: SettingsLevel }>) {
  return {
    get: <T>(_section: string, key: string) => entries[key]?.value as T,
    levelOf: (_section: string, key: string): SettingsLevel => entries[key]?.level ?? 'default'
  } as Parameters<typeof workshopHelperDraftsEnabled>[0];
}

describe('workshopHelperDraftsEnabled (ADR 2026-11-05 amendment D8; PR #399 review)', () => {
  it('is on by default, and off only for an explicit false', () => {
    expect(workshopHelperDraftsEnabled(settings({}))).toBe(true);
    expect(workshopHelperDraftsEnabled(settings({ [NEW]: { value: false, level: 'user' } }))).toBe(false);
    expect(workshopHelperDraftsEnabled(settings({ [NEW]: { value: 'nonsense', level: 'user' } }))).toBe(true);
  });

  it('reads the old key while it sits at a more specific level than the new one (a copy that failed)', () => {
    expect(workshopHelperDraftsEnabled(settings({ [OLD]: { value: false, level: 'user' } }))).toBe(false);
    expect(workshopHelperDraftsEnabled(settings({
      [NEW]: { value: true, level: 'user' },
      [OLD]: { value: false, level: 'workspace' }
    }))).toBe(false);
    expect(workshopHelperDraftsEnabled(settings({
      [NEW]: { value: true, level: 'workspace' },
      [OLD]: { value: false, level: 'workspace-folder' }
    }))).toBe(false);
  });

  it('lets the new key decide at its own level or a more specific one', () => {
    expect(workshopHelperDraftsEnabled(settings({
      [NEW]: { value: true, level: 'user' },
      [OLD]: { value: false, level: 'user' }
    }))).toBe(true);
    expect(workshopHelperDraftsEnabled(settings({
      [NEW]: { value: false, level: 'workspace' },
      [OLD]: { value: true, level: 'user' }
    }))).toBe(false);
  });
});
