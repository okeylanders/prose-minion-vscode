import { WorkshopPromptedGrammars } from '@/application/services/workshop/WorkshopPromptedGrammars';

describe('WorkshopPromptedGrammars (ADR 2026-11-04 D8, 2026-11-05 D9, 2026-11-07 Q8)', () => {
  it('reports only the grammars whose setting moved, and records them once rebuilt', () => {
    const live = { projectMemory: false, fileEdits: true, personaReactions: true, drawings: true, nextPrompt: true };
    const grammars = new WorkshopPromptedGrammars({
      projectMemory: () => live.projectMemory,
      fileEdits: () => live.fileEdits,
      personaReactions: () => live.personaReactions,
      drawings: () => live.drawings,
      nextPrompt: () => live.nextPrompt
    });
    expect(grammars.changes()).toEqual([]);

    live.personaReactions = false;
    const changes = grammars.changes();
    expect(changes).toEqual([{ grammar: 'personaReactions', on: false }]);
    const log: string[] = [];
    grammars.commit(changes, (line) => log.push(line));
    expect(log).toEqual(['Persona reactions off; persona prompts rebuilt']);
    expect(grammars.changes()).toEqual([]);

    live.nextPrompt = false;
    expect(grammars.changes()).toEqual([{ grammar: 'nextPrompt', on: false }]);
    grammars.commit(grammars.changes(), (line) => log.push(line));
    expect(log.at(-1)).toBe('Next prompt suggestions off; persona prompts rebuilt');
  });

  it('rebuilds for an optional instruction set turned off (ADR 2026-12-09 D8)', () => {
    let drawings = true;
    const grammars = new WorkshopPromptedGrammars({
      projectMemory: () => false, fileEdits: () => false, personaReactions: () => false, nextPrompt: () => false, drawings: () => drawings
    });
    drawings = false;
    const changes = grammars.changes();
    expect(changes).toEqual([{ grammar: 'drawings', on: false }]);
    const log: string[] = [];
    grammars.commit(changes, (line) => log.push(line));
    expect(log).toEqual(['Drawings in replies off; persona prompts rebuilt']);
  });
});
