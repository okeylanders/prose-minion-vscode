/**
 * Which writer profile the room's retained persona prompts hold (tabs
 * follow-ups item 0), beside the grammars and level they were built with.
 *
 * An apply records the profile it rebuilt them with. An install (Open,
 * Rewind, Branch, checkpoint hydration) records the profile it built its own
 * conversations with, read before its await, since About you can change
 * during it. Each install and each rollback after one moves the generation:
 * an apply that captured its targets before either rebuilt conversations the
 * room no longer holds, so it records nothing. After a rollback that followed
 * an install, what the restored prompts hold is unknown, and the next send
 * rebuilds them.
 */

import type { WorkshopWriterProfile } from '@messages';

export class WorkshopPromptedProfile {
  private prompted: WorkshopWriterProfile | undefined;
  private generation = 0;

  constructor(initial: WorkshopWriterProfile) {
    this.prompted = { ...initial };
  }

  /** The profile the prompts hold, or undefined when unknown. */
  get(): WorkshopWriterProfile | undefined {
    return this.prompted;
  }

  /** Taken before a rebuild's await, or before a room replacement. */
  mark(): number {
    return this.generation;
  }

  /** Record a rebuild that began at `mark`, unless an install or rollback came since. */
  commit(profile: WorkshopWriterProfile, mark: number): void {
    if (mark === this.generation) {
      this.prompted = { ...profile };
    }
  }

  /** An install bound conversations whose prompts were built with `builtWith`. */
  install(builtWith: WorkshopWriterProfile): void {
    this.generation += 1;
    this.prompted = { ...builtWith };
  }

  /** A rollback restored what a replacement replaced: unknown when an install came since `mark`. */
  rollBack(mark: number): void {
    if (mark === this.generation) {
      return;
    }
    this.generation += 1;
    this.prompted = undefined;
  }
}
