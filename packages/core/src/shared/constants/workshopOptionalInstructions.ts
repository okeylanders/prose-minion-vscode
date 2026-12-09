/**
 * Optional tool instructions (ADR 2026-12-09 D8): sets of persona prompt
 * instructions the writer can turn off to save context. One closed table,
 * one reader of each kind:
 *
 * - the persona system-prompt assembly walks it (no per-tool branch): an
 *   entry on adds its prompt files; off, only its one line, which says the
 *   tool exists and names the row, so a persona can ask for it;
 * - the Advanced tab draws one row per entry, with one component;
 * - each setting is one boolean, `proseMinion.workshop.instructions.<id>`;
 *   the entry's `default` is the only default, the manifest repeats it;
 * - the context breakdown names each entry's sections by the entry.
 *
 * `optionalInstructionsSync.test.ts` holds every entry to the manifest, its
 * prompt files and its help section. A new set is a new entry here; never a
 * second path. Drawings (#45) is the first entry; Next Prompt (#75) the
 * second (D9), which proved an entry needs nothing outside the table.
 */

export interface WorkshopOptionalInstructionSet {
  readonly id: string;
  /** The Advanced row's name, and the context breakdown's section name. */
  readonly label: string;
  /** The Advanced row's description. */
  readonly description: string;
  /** Whether the set is taught when the writer has not chosen. */
  readonly default: boolean;
  /** Prompt files taught while on, in order. */
  readonly onPaths: readonly string[];
  /** The one-line file kept while off. */
  readonly offPath: string;
  /** `file#heading-slug` in `packages/core/resources/help/`, which `help/index.json` maps the setting to. */
  readonly helpSection: string;
}

export const WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_SECTION = 'proseMinion';
export const WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_PREFIX = 'workshop.instructions.';

export const WORKSHOP_OPTIONAL_INSTRUCTIONS = [
  {
    id: 'drawings',
    label: 'Drawings in replies',
    description: 'Personas may draw a small picture when it explains better than prose: an arc, a timeline, a map of who wants what. Drawings cost output tokens. Off, personas only know drawings exist, and a drawing one writes anyway still shows.',
    // D6 (Okey, 2026-12-09): off by default, to save context; the writer turns it on under Advanced.
    default: false,
    onPaths: ['workshop-personas/drawings.md'],
    offPath: 'workshop-personas/drawings-off.md',
    helpSection: 'workshop#drawings-in-replies'
  },
  {
    id: 'nextPrompt',
    label: 'Next prompt suggestions',
    description: 'A persona may suggest your next message when there is a clear next step. It shows as faint text in the empty message box: Tab makes it your draft, Esc dismisses it. It is never sent unless you send it. Off, personas only know suggestions exist, and suggestions already given stop showing.',
    // R5 (Okey, 2026-12-08): on by default. Off also drops a stray suggestion and hides the ghost (ADR 2026-12-04 N13).
    default: true,
    onPaths: ['workshop-personas/next-prompt.md'],
    offPath: 'workshop-personas/next-prompt-off.md',
    helpSection: 'workshop#suggested-next-messages'
  }
] as const satisfies readonly WorkshopOptionalInstructionSet[];

export type WorkshopOptionalInstructionId = (typeof WORKSHOP_OPTIONAL_INSTRUCTIONS)[number]['id'];

/** Whether each set is taught. Every id is present. */
export type WorkshopOptionalInstructionStates = Readonly<Record<WorkshopOptionalInstructionId, boolean>>;

/** The setting's key under `proseMinion`, e.g. `workshop.instructions.drawings`. */
export function workshopOptionalInstructionKey(id: WorkshopOptionalInstructionId): string {
  return `${WORKSHOP_OPTIONAL_INSTRUCTION_SETTING_PREFIX}${id}`;
}

export function workshopOptionalInstruction(id: WorkshopOptionalInstructionId): WorkshopOptionalInstructionSet {
  return WORKSHOP_OPTIONAL_INSTRUCTIONS.find((entry) => entry.id === id)!;
}

/** The entry a `proseMinion`-relative key names, if any. */
export function workshopOptionalInstructionOfKey(key: string): WorkshopOptionalInstructionSet | undefined {
  return WORKSHOP_OPTIONAL_INSTRUCTIONS.find((entry) => workshopOptionalInstructionKey(entry.id) === key);
}

/**
 * Each set's state from raw values by id: a boolean is the writer's choice;
 * anything else (unset, malformed, absent) reads as the entry's default.
 */
export function coerceWorkshopOptionalInstructions(
  read: (id: WorkshopOptionalInstructionId) => unknown
): WorkshopOptionalInstructionStates {
  return Object.fromEntries(WORKSHOP_OPTIONAL_INSTRUCTIONS.map((entry) => {
    const raw = read(entry.id);
    return [entry.id, typeof raw === 'boolean' ? raw : entry.default];
  })) as WorkshopOptionalInstructionStates;
}

/** States from a message payload's partial record (absent or malformed reads each default). */
export function workshopOptionalInstructionsFrom(raw: unknown): WorkshopOptionalInstructionStates {
  const record = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  return coerceWorkshopOptionalInstructions((id) => (Object.prototype.hasOwnProperty.call(record, id) ? record[id] : undefined));
}
