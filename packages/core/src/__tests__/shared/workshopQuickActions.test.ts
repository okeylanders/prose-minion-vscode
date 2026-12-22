import {
  workshopQuickActionPrompt,
  workshopQuickActionsForTool
} from '@shared/constants/workshopQuickActions';
import { WORKSHOP_TOOL_CATALOG } from '@shared/constants/workshopTools';

describe('workshopQuickActions', () => {
  it('defines non-empty actions with exactly one primary action for every Workshop tool', () => {
    for (const tool of WORKSHOP_TOOL_CATALOG) {
      const actions = workshopQuickActionsForTool(tool.id);

      expect(actions.length).toBeGreaterThan(0);
      expect(actions.filter((action) => action.primary)).toHaveLength(1);
      for (const action of actions) {
        expect(action.label).toEqual(expect.any(String));
        expect(action.prompt).toEqual(expect.any(String));
        expect(action.prompt.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('resolves every configured label to a prompt and rejects unknown labels', () => {
    for (const tool of WORKSHOP_TOOL_CATALOG) {
      for (const action of workshopQuickActionsForTool(tool.id)) {
        expect(workshopQuickActionPrompt(tool.id, action.label)).toBe(action.prompt);
      }
      expect(workshopQuickActionPrompt(tool.id, 'Generate another variation maybe')).toBeUndefined();
    }
  });

  it.each([
    ['restraint-and-resonance', 'Show the quietest version', 'Keep every preserved line word for word'],
    ['verbs-and-vitality', 'Apply the recommended level', 'Keep every preserved line word for word']
  ] as const)('leads %s with its own chip, bound to the preserved lines, and never asks for variations', (toolId, primary, binding) => {
    const actions = workshopQuickActionsForTool(toolId);
    expect(actions.find((action) => action.primary)?.label).toBe(primary);
    expect(workshopQuickActionPrompt(toolId, primary)).toContain(binding);
    expect(actions.map((action) => action.label)).toContain('Keep as-is');
    expect(actions.filter((action) => /variation/i.test(action.label + action.prompt))).toEqual([]);
  });

  it('keeps fallback variation prompts explicit instead of inferred from label text', () => {
    const fallbackOnlyTool = 'decision-points';
    expect(workshopQuickActionPrompt(fallbackOnlyTool, 'Generate 3 variations')).toContain(
      'Return exactly three options'
    );
    expect(workshopQuickActionPrompt(fallbackOnlyTool, 'Try another angle')).not.toContain(
      'Return exactly three options'
    );
  });
});
