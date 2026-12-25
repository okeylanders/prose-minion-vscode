/** `ShellService.openSetting` shows one setting by its exact id and writes nothing (ADR 2026-12-15 D4a). */
const executeCommand = jest.fn();

jest.mock('vscode', () => ({
  commands: { executeCommand: (...args: unknown[]) => executeCommand(...args) }
}), { virtual: true });

import { VsCodeShellService } from '../../../platform/vscode/VsCodeShellService';

describe('VsCodeShellService.openSetting', () => {
  it('filters Settings to the one id and passes on a refusal', async () => {
    executeCommand.mockResolvedValueOnce(undefined);
    await new VsCodeShellService().openSetting('proseMinion.reports.saveAutomatically');
    expect(executeCommand.mock.calls).toEqual([
      ['workbench.action.openSettings', '@id:proseMinion.reports.saveAutomatically']
    ]);
    executeCommand.mockRejectedValueOnce(new Error('declined'));
    await expect(new VsCodeShellService().openSetting('proseMinion.reports.saveAutomatically')).rejects.toThrow('declined');
  });
});
