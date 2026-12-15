import { VsCodeSettingsStore } from '../../../platform/vscode/VsCodeSettingsStore';

const mockInspect = jest.fn();
jest.mock('vscode', () => ({
  workspace: { getConfiguration: () => ({ inspect: mockInspect, get: () => true }) }
}), { virtual: true });

it('reads the active profile on each check, independently of the effective workspace value', () => {
  const store = new VsCodeSettingsStore();
  const key = 'reports.saveAutomatically';
  mockInspect.mockReturnValueOnce({ globalValue: false, workspaceValue: true })
    .mockReturnValueOnce({ workspaceValue: true }).mockReturnValueOnce({ globalValue: true });
  expect(store.get('proseMinion', key)).toBe(true);
  expect(store.getUserValue('proseMinion', key)).toBe(false);
  expect(store.getUserValue('proseMinion', key)).toBeUndefined();
  expect(store.getUserValue('proseMinion', key)).toBe(true);
});
