const inspect = jest.fn();
const getConfiguration = jest.fn((_section: string) => ({ inspect }));
jest.mock('vscode', () => ({
  workspace: { getConfiguration: (section: string) => getConfiguration(section) }
}), { virtual: true });

import { readWorkspaceCadencePronunciations } from '../../../platform/vscode/workspaceCadencePronunciations';

it('reads only the current workspace pronunciation map, including after edits and workspace changes', () => {
  const first = { dinah: 'D AY1 N AH0' };
  const edited = { dinah: 'D IY1 N AH0' };
  const another = { hare: 'HH EH1 R' };
  const otherLevels = { defaultValue: {}, globalValue: { global: 'G L OW1 B AH0 L' }, workspaceFolderValue: { folder: 'F OW1 L D ER0' } };
  inspect.mockReturnValueOnce({ ...otherLevels, workspaceValue: first })
    .mockReturnValueOnce({ ...otherLevels, workspaceValue: edited })
    .mockReturnValueOnce({ ...otherLevels, workspaceValue: another })
    .mockReturnValueOnce(otherLevels)
    .mockReturnValueOnce(undefined);

  expect(readWorkspaceCadencePronunciations()).toEqual(first);
  expect(readWorkspaceCadencePronunciations()).toEqual(edited);
  expect(readWorkspaceCadencePronunciations()).toEqual(another);
  expect(readWorkspaceCadencePronunciations()).toBeUndefined();
  expect(readWorkspaceCadencePronunciations()).toBeUndefined();
  expect(getConfiguration.mock.calls).toEqual(Array(5).fill(['proseMinion']));
  expect(inspect.mock.calls).toEqual(Array(5).fill(['cadence.pronunciations']));
});
