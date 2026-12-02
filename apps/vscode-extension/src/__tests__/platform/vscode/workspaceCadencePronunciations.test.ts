/* eslint-disable @typescript-eslint/naming-convention -- these keys mirror VS Code's enum and project pronunciation spellings. */
import { VsCodeSettingsStore } from '../../../platform/vscode/VsCodeSettingsStore';

const inspect = jest.fn();
const update = jest.fn().mockResolvedValue(undefined);
const getConfiguration = jest.fn((_section: string) => ({ inspect, update }));
jest.mock('vscode', () => ({
  workspace: { getConfiguration: (section: string) => getConfiguration(section) },
  ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
}), { virtual: true });

it('reads only the current workspace pronunciation map, including after edits and workspace changes', () => {
  const settings = new VsCodeSettingsStore();
  const read = () => settings.getWorkspaceValue('proseMinion', 'cadence.pronunciations');
  const first = { dinah: 'D AY1 N AH0' };
  const edited = { dinah: 'D IY1 N AH0' };
  const another = { hare: 'HH EH1 R' };
  const otherLevels = { defaultValue: {}, globalValue: { global: 'G L OW1 B AH0 L' }, workspaceFolderValue: { folder: 'F OW1 L D ER0' } };
  inspect.mockReturnValueOnce({ ...otherLevels, workspaceValue: first })
    .mockReturnValueOnce({ ...otherLevels, workspaceValue: edited })
    .mockReturnValueOnce({ ...otherLevels, workspaceValue: another })
    .mockReturnValueOnce(otherLevels)
    .mockReturnValueOnce(undefined);

  expect(read()).toEqual(first);
  expect(read()).toEqual(edited);
  expect(read()).toEqual(another);
  expect(read()).toBeUndefined();
  expect(read()).toBeUndefined();
  expect(getConfiguration.mock.calls).toEqual(Array(5).fill(['proseMinion']));
  expect(inspect.mock.calls).toEqual(Array(5).fill(['cadence.pronunciations']));
});

it('uses a workspace-wide write for the project setting and a global write for existing user settings', async () => {
  getConfiguration.mockClear();
  const store = new VsCodeSettingsStore();
  const map = { Dormouse: '1 0' };
  await store.updateWorkspace('proseMinion', 'cadence.pronunciations', map);
  await store.update('proseMinion', 'debugLogging', true);
  expect(getConfiguration.mock.calls).toEqual([['proseMinion'], ['proseMinion']]);
  expect(update.mock.calls).toEqual([['cadence.pronunciations', map, 2], ['debugLogging', true, 1]]);
});
