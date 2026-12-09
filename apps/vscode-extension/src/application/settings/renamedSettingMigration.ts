/**
 * Moves a renamed setting's value to its new key, at every level it is set
 * (ADR 2026-11-05 amendment D8; #3's N3). Shipped settings are the
 * writer's: a rename is not free, so a writer who turned something off
 * stays off under the new name.
 *
 * - **Level by level.** User, workspace and each workspace folder are read
 *   apart. Where the old key holds a value and the new key holds none at
 *   that same level, the old value is written to the new key there. A new
 *   key the writer already set at that level wins.
 * - **Then the old key is removed** at that level. A write that fails
 *   leaves the old key where it was, so the next activation tries again.
 * - **Logs** name the levels and counts, never a value.
 *
 * The plan is pure; the port reads and writes one level at a time. VS Code's
 * port is `VsCodeSettingLevels`.
 */

import type { LogSink } from '@prose-minion/core';

export type RenamedSettingLevel =
  | { readonly kind: 'user' }
  | { readonly kind: 'workspace' }
  | { readonly kind: 'workspace-folder'; readonly folder: string };

export interface RenamedSettingLevelValues {
  readonly level: RenamedSettingLevel;
  /** The old key's value at exactly this level; undefined when unset there. */
  readonly oldValue: unknown;
  /** The new key's value at exactly this level; undefined when unset there. */
  readonly newValue: unknown;
}

export interface RenamedSettingPort {
  /** Every level the window can write: user, workspace (when one is open) and each folder. */
  read(): readonly RenamedSettingLevelValues[];
  /** Writes `value` (undefined removes it) to one key at exactly one level. */
  write(level: RenamedSettingLevel, key: 'old' | 'new', value: unknown): PromiseLike<void>;
}

export interface RenamedSettingStep {
  readonly level: RenamedSettingLevel;
  /** The value to write to the new key first; absent when the new key already holds one there. */
  readonly copy?: { readonly value: unknown };
}

/** What to do at each level: only levels where the old key is set. */
export function planRenamedSettingMigration(levels: readonly RenamedSettingLevelValues[]): RenamedSettingStep[] {
  return levels
    .filter((entry) => entry.oldValue !== undefined)
    .map((entry) => entry.newValue === undefined
      ? { level: entry.level, copy: { value: entry.oldValue } }
      : { level: entry.level });
}

export interface RenamedSettingMigrationOutcome {
  readonly moved: number;
  readonly kept: number;
  readonly failed: number;
}

/** Runs the plan, one level at a time; one failed level never stops the others. */
export async function runRenamedSettingMigration(
  name: string,
  port: RenamedSettingPort,
  log: LogSink
): Promise<RenamedSettingMigrationOutcome> {
  const steps = planRenamedSettingMigration(port.read());
  let moved = 0;
  let kept = 0;
  let failed = 0;
  for (const step of steps) {
    try {
      if (step.copy) {
        await port.write(step.level, 'new', step.copy.value);
        moved += 1;
      } else {
        kept += 1;
      }
      await port.write(step.level, 'old', undefined);
    } catch (error) {
      failed += 1;
      log.appendLine(`[Settings] ${name}: could not migrate at ${step.level.kind} (${error instanceof Error ? error.name : 'error'}); the old key was kept`);
    }
  }
  if (steps.length > 0) {
    log.appendLine(`[Settings] ${name} migrated: moved=${moved} newKeyKept=${kept} failed=${failed}`);
  }
  return { moved, kept, failed };
}
