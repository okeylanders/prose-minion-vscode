import type { WorkshopTurn } from '@messages';
import {
  workshopSessionChanges,
  workshopSessionChangesLines,
  workshopSessionChangesRowText
} from '@shared/utils/workshopSessionChanges';

const turn = (extra: Partial<WorkshopTurn>): WorkshopTurn => ({
  id: `t-${Math.random()}`, role: 'assistant', kind: 'message', participant: 'host', artifact: 'persona_message',
  content: 'Alice follows the rabbit.', timestamp: 1, excerptVersion: 1, ...extra
}) as WorkshopTurn;

const edit = (state: string, relativePath: string) => ({
  requested: { kind: 'excerpt' }, target: { kind: 'file', relativePath }, operations: [], why: 'Tighten.', state
});

const started = 1_000;
const todo = (status: 'open' | 'completed' | 'dismissed', createdAt = started + 1) => ({ status, createdAt });

describe('workshopSessionChanges (ADR 2026-12-04 D3)', () => {
  it('counts applied and partial file edits with their files, to-dos, memories and searches from the records', () => {
    const changes = workshopSessionChanges({
      startedAt: started,
      turns: [
        turn({ fileEditProposals: [edit('applied', 'chapters/alice-ch3.md'), edit('declined', 'chapters/alice-ch9.md')] as never }),
        turn({ fileEditProposals: [edit('partial', 'chapters/alice-ch3.md')] as never }),
        turn({ projectMemoryReceipt: { action: 'saved' } as never }),
        turn({ projectMemoryReceipt: { action: 'updated' } as never }),
        turn({ projectMemoryReceipt: { action: 'forgotten' } as never }),
        turn({ passageSearchResults: {} as never }),
        turn({ categorySearchResults: { cardTurnId: 'c' } }),
        turn({ categorySearchResults: { cardTurnId: 'd' } })
      ],
      todos: [todo('open'), todo('completed'), todo('dismissed', started - 5)]
    });
    expect(changes).toEqual({
      fileEdits: { count: 2, files: ['chapters/alice-ch3.md'], moreFiles: 0 },
      todos: { added: 2, completed: 1, dismissed: 1 },
      memory: { saved: 1, updated: 1 },
      searches: { passage: 1, category: 2 }
    });
  });

  it('names at most three files and counts the rest', () => {
    const changes = workshopSessionChanges({
      startedAt: started,
      todos: [],
      turns: ['a', 'b', 'c', 'd', 'e'].map((name) => turn({ fileEditProposals: [edit('applied', `alice-${name}.md`)] as never }))
    });
    expect(changes.fileEdits).toEqual({ count: 5, files: ['alice-a.md', 'alice-b.md', 'alice-c.md'], moreFiles: 2 });
    expect(workshopSessionChangesLines(changes)[0].text).toBe('5 file edits applied to alice-a.md, alice-b.md, alice-c.md and 2 more');
  });

  it('words the sheet’s lines in the design’s order, leaving out zero kinds', () => {
    const changes = {
      fileEdits: { count: 2, files: ['alice-ch3.md'], moreFiles: 0 },
      todos: { added: 2, completed: 1, dismissed: 0 },
      memory: { saved: 1, updated: 1 },
      searches: { passage: 1, category: 0 }
    };
    expect(workshopSessionChangesLines(changes).map((line) => line.text)).toEqual([
      '2 file edits applied to alice-ch3.md',
      'To-dos: 2 added, 1 completed',
      'Project memory: 1 note saved, 1 updated',
      '1 passage search run'
    ]);
    expect(workshopSessionChangesRowText(changes)).toBe('2 file edits applied · 2 to-dos added, 1 completed · 1 note saved, 1 updated · 1 passage search');
  });

  it('names two files with "and", and a row with only a closed to-do names the noun on its first part', () => {
    const two = { fileEdits: { count: 2, files: ['a.md', 'b.md'], moreFiles: 0 }, todos: { added: 0, completed: 1, dismissed: 0 }, memory: { saved: 0, updated: 0 }, searches: { passage: 0, category: 2 } };
    expect(workshopSessionChangesLines(two).map((line) => line.text)).toEqual([
      '2 file edits applied to a.md and b.md', 'To-dos: 1 completed', '2 category searches run'
    ]);
    expect(workshopSessionChangesRowText(two)).toBe('2 file edits applied · 1 to-do completed · 2 category searches');
  });

  it('says nothing changed as an empty list, and "No changes" on a row', () => {
    const none = workshopSessionChanges({ startedAt: started, turns: [turn({})], todos: [] });
    expect(workshopSessionChangesLines(none)).toEqual([]);
    expect(workshopSessionChangesRowText(none)).toBe('No changes');
  });
});
