/**
 * Gates on a memory file system's operations, for the stored-file rewrite
 * fence's witnesses (ADR 2026-11-04, addendum of 2026-12-04). Unlike
 * `holdOnce`, one method may carry several gates: each holds the first call
 * whose first path it matches, in the order the gates were set, so a test
 * can hold two windows at the same kind of step.
 */
import type { MemoryFileSystem } from '@/__tests__/mocks/MemoryFileSystem';
import { deferred } from '@/__tests__/application/handlers/domain/lightboxHandlerHarness';

type Method = 'rename' | 'writeFile' | 'readFile' | 'delete';

interface Gate {
  readonly matches: (firstPath: string) => boolean;
  held: boolean;
  readonly gate: ReturnType<typeof deferred<void>>;
  readonly reached: ReturnType<typeof deferred<void>>;
}

/** A gate setter for `method` on `fileSystem`: `hold(matches)` returns `{ reached, open }`. */
export function gatesOn(fileSystem: MemoryFileSystem, method: Method) {
  const original = (fileSystem[method] as (...args: unknown[]) => Promise<unknown>).bind(fileSystem);
  const gates: Gate[] = [];
  jest.spyOn(fileSystem, method).mockImplementation((async (...args: unknown[]) => {
    const gate = gates.find((candidate) => !candidate.held && candidate.matches(args[0] as string));
    if (gate) {
      gate.held = true;
      gate.reached.resolve();
      await gate.gate.promise;
    }
    return original(...args);
  }) as never);
  return {
    hold(matches: (firstPath: string) => boolean) {
      const gate: Gate = { matches, held: false, gate: deferred<void>(), reached: deferred<void>() };
      gates.push(gate);
      return { reached: gate.reached.promise, open: () => gate.gate.resolve() };
    }
  };
}
