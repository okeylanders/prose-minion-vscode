import {
  planRenamedSettingMigration,
  runRenamedSettingMigration,
  type RenamedSettingLevel,
  type RenamedSettingLevelValues,
  type RenamedSettingPort
} from '@app/application/settings/renamedSettingMigration';

const user: RenamedSettingLevel = { kind: 'user' };
const workspace: RenamedSettingLevel = { kind: 'workspace' };
const folder: RenamedSettingLevel = { kind: 'workspace-folder', folder: 'file:///books/alice' };

/** Settings held per level, as VS Code's `inspect` reports them, written through the port. */
function settingsPort(initial: Array<[RenamedSettingLevel, unknown, unknown]>, failOn?: (level: RenamedSettingLevel, key: 'old' | 'new') => boolean) {
  const levels = initial.map(([level, oldValue, newValue]) => ({ level, oldValue, newValue }));
  const writes: Array<{ level: string; key: 'old' | 'new'; value: unknown }> = [];
  const port: RenamedSettingPort = {
    read: () => levels.map((entry) => ({ ...entry })) as RenamedSettingLevelValues[],
    write: async (level, key, value) => {
      if (failOn?.(level, key)) {
        throw new Error('EACCES');
      }
      writes.push({ level: level.kind, key, value });
      const entry = levels.find((candidate) => JSON.stringify(candidate.level) === JSON.stringify(level))!;
      if (key === 'old') { entry.oldValue = value; } else { entry.newValue = value; }
    }
  };
  return { port, levels, writes };
}

const log = () => ({ appendLine: jest.fn(), append: jest.fn() }) as never as { appendLine: jest.Mock };

describe('the renamed helper-drafts setting (ADR 2026-11-05 amendment D8)', () => {
  it.each([
    ['user', user],
    ['workspace', workspace],
    ['workspace folder', folder]
  ])('moves a value set at the %s level to the new key there, and removes the old key', async (_name, level) => {
    const { port, levels, writes } = settingsPort([[level, false, undefined]]);
    const outcome = await runRenamedSettingMigration('helperDrafts', port, log() as never);
    expect(outcome).toEqual({ moved: 1, kept: 0, failed: 0 });
    expect(writes).toEqual([
      { level: level.kind, key: 'new', value: false },
      { level: level.kind, key: 'old', value: undefined }
    ]);
    expect(levels[0]).toMatchObject({ oldValue: undefined, newValue: false });
  });

  it('keeps a writer who turned drafts off still off, at each level apart', async () => {
    const { port, levels } = settingsPort([[user, true, undefined], [workspace, false, undefined], [folder, undefined, undefined]]);
    await runRenamedSettingMigration('helperDrafts', port, log() as never);
    expect(levels.map((entry) => entry.newValue)).toEqual([true, false, undefined]);
    expect(levels.every((entry) => entry.oldValue === undefined)).toBe(true);
  });

  it('lets a new key the writer already set at that level win, and still removes the old one', () => {
    expect(planRenamedSettingMigration([{ level: user, oldValue: false, newValue: true }])).toEqual([{ level: user }]);
  });

  it('does nothing at a level where the old key is unset', async () => {
    const { port, writes } = settingsPort([[user, undefined, undefined], [workspace, undefined, false]]);
    const sink = log();
    expect(await runRenamedSettingMigration('helperDrafts', port, sink as never)).toEqual({ moved: 0, kept: 0, failed: 0 });
    expect(writes).toEqual([]);
    expect(sink.appendLine).not.toHaveBeenCalled();
  });

  it('keeps the old key where its new value could not be written, and goes on to the other levels', async () => {
    const { port, levels } = settingsPort(
      [[user, false, undefined], [folder, false, undefined]],
      (level, key) => level.kind === 'user' && key === 'new'
    );
    const sink = log();
    expect(await runRenamedSettingMigration('helperDrafts', port, sink as never)).toEqual({ moved: 1, kept: 0, failed: 1 });
    expect(levels[0]).toMatchObject({ oldValue: false, newValue: undefined });
    expect(levels[1]).toMatchObject({ oldValue: undefined, newValue: false });
    const lines = sink.appendLine.mock.calls.map(([line]) => String(line));
    expect(lines).toEqual([
      '[Settings] helperDrafts: could not migrate at user (Error); the old key was kept',
      '[Settings] helperDrafts migrated: moved=1 newKeyKept=0 failed=1'
    ]);
    expect(lines.join('\n')).not.toMatch(/false|true/);
  });
});
