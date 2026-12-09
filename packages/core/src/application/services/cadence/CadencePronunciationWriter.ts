import { createHash } from 'crypto';
import type { SettingsStore, Workspace } from '@/platform';
import {
  CADENCE_PRONUNCIATION_LIMITS, isCadencePronunciationName, normalizeCadenceWord, parseCadencePronunciation
} from '@/tools/measure/cadence/cadencePronunciations';

const SECTION = 'proseMinion';
const KEY = 'cadence.pronunciations';

const refusals = {
  noWorkspace: 'Open a folder to keep a pronunciation list.',
  malformed: 'The project pronunciation setting must be an object. Repair it in Workspace Settings before editing it here.',
  invalidWord: `Choose a word made of letters, with internal apostrophes or hyphens, up to ${CADENCE_PRONUNCIATION_LIMITS.nameCharacters} characters.`,
  invalidPattern: `Set a stress of 0, 1 or 2 for each syllable, up to ${CADENCE_PRONUNCIATION_LIMITS.phonemes} syllables.`,
  full: `This project's list is full (${CADENCE_PRONUNCIATION_LIMITS.entries} words). Remove one to add another.`,
  conflict: 'This pronunciation changed. Reopen it to edit the current entry.',
  writeFailed: 'The project pronunciation list could not be saved. Check Workspace Settings and try again.'
} as const;

type Refusal = keyof typeof refusals;
export type CadencePronunciationWrite = { kind: 'saved' | 'removed' } | { kind: 'refused'; reason: Refusal; message: string };
export interface CadencePronunciationEdit {
  readonly word: string;
  readonly revision: string;
  readonly stress?: string;
}

function refusal(reason: Refusal): CadencePronunciationWrite {
  return { kind: 'refused', reason, message: refusals[reason] };
}

function hasPhonemes(value: unknown): value is string {
  return parseCadencePronunciation(value)?.lastPhoneme !== undefined;
}

function rawMap(value: unknown): Record<string, unknown> | undefined {
  if (value === undefined) {
    return {};
  }
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

/** A target revision permits edits to other words while its sheet is open. Paths stay inside the hash. */
function targetRevision(word: string, aliases: readonly [string, unknown][], folders: readonly string[]): string {
  return createHash('sha256').update(JSON.stringify([folders, word, aliases])).digest('hex');
}

function visibleEntries(pairs: [string, unknown][]): { word: string; stress: string }[] {
  const seen = new Set<string>();
  const entries: { word: string; stress: string }[] = [];
  for (const [word, value] of pairs.slice(0, CADENCE_PRONUNCIATION_LIMITS.entries)) {
    const key = normalizeCadenceWord(word);
    const pronunciation = parseCadencePronunciation(value);
    if (isCadencePronunciationName(word) && pronunciation && !seen.has(key)) {
      seen.add(key);
      entries.push({ word, stress: pronunciation.stress });
    }
  }
  return entries;
}

/** The scanner and the writer share the same workspace-only setting. One window serializes list mutations. */
export class CadencePronunciationWriter {
  private pending: Promise<void> = Promise.resolve();

  constructor(
    private readonly settings: Pick<SettingsStore, 'getWorkspaceValue' | 'updateWorkspace'>,
    private readonly workspace: Pick<Workspace, 'workspaceFolders'>
  ) {}

  readRaw(): unknown {
    return this.settings.getWorkspaceValue(SECTION, KEY);
  }

  list(): { available: boolean; entries: { word: string; stress: string }[]; storedCount: number } {
    const { available, entries, storedCount } = this.listForEdit();
    return { available, entries, storedCount };
  }

  /** Compare the entry the writer saw in the project list with its current raw aliases before opening a sheet. */
  listForEdit() {
    const pairs = Object.entries(rawMap(this.readRaw()) ?? {});
    const entries = visibleEntries(pairs);
    const folders = this.workspace.workspaceFolders().map(folder => folder.path);
    const aliases = new Map<string, [string, unknown][]>();
    for (const entry of entries) { aliases.set(normalizeCadenceWord(entry.word), []); }
    for (const pair of pairs) { aliases.get(normalizeCadenceWord(pair[0]))?.push(pair); }
    const revisions = new Map([...aliases].map(([key, group]) => [key, targetRevision(key, group, folders)]));
    return { available: folders.length > 0, entries, storedCount: pairs.length, revisions };
  }

  inspect(word: string): CadencePronunciationEdit & { available: boolean; hasPhonemes: boolean } {
    const key = normalizeCadenceWord(word);
    const raw = rawMap(this.readRaw()) ?? {};
    const pairs = Object.entries(raw);
    const aliases = pairs.filter(([name]) => normalizeCadenceWord(name) === key);
    const current = visibleEntries(pairs).find(entry => normalizeCadenceWord(entry.word) === key);
    const folders = this.workspace.workspaceFolders().map(folder => folder.path);
    return { ...(current ?? { word }), revision: targetRevision(key, aliases, folders), available: folders.length > 0,
      hasPhonemes: !!current && hasPhonemes(raw[current.word]) };
  }

  save(edit: CadencePronunciationEdit, pattern: string): Promise<CadencePronunciationWrite> {
    const parsed = parseCadencePronunciation(pattern);
    if (!parsed || !/^[012](?:\s+[012])*$/u.test(pattern.trim())) {
      return Promise.resolve(refusal('invalidPattern'));
    }
    return this.enqueue(edit, [...parsed.stress].join(' '));
  }

  remove(edit: CadencePronunciationEdit): Promise<CadencePronunciationWrite> {
    return this.enqueue(edit, undefined);
  }

  private enqueue(edit: CadencePronunciationEdit, pattern: string | undefined): Promise<CadencePronunciationWrite> {
    const result = this.pending.then(() => this.apply(edit, pattern)).catch(() => refusal('writeFailed'));
    this.pending = result.then(() => undefined);
    return result;
  }

  private async apply(edit: CadencePronunciationEdit, pattern: string | undefined): Promise<CadencePronunciationWrite> {
    const folders = this.workspace.workspaceFolders().map(folder => folder.path);
    if (!folders.length) { return refusal('noWorkspace'); }
    if (!isCadencePronunciationName(edit.word)) { return refusal('invalidWord'); }
    const raw = rawMap(this.readRaw());
    if (!raw) { return refusal('malformed'); }
    const pairs = Object.entries(raw);
    const key = normalizeCadenceWord(edit.word);
    const aliases = pairs.filter(([word]) => normalizeCadenceWord(word) === key);
    if (edit.revision !== targetRevision(key, aliases, folders) || (!aliases.length && pattern === undefined)) {
      return refusal('conflict');
    }
    const first = aliases.length ? pairs.indexOf(aliases[0]) : pairs.length;
    if (pattern !== undefined && first >= CADENCE_PRONUNCIATION_LIMITS.entries) {
      return refusal('full');
    }

    if (pattern !== undefined) {
      const current = visibleEntries(pairs).find(entry => normalizeCadenceWord(entry.word) === key);
      const stress = pattern.replace(/ /g, '');
      if (current?.stress === stress) { return { kind: 'saved' }; }
      if (current && current.stress.length === stress.length) {
        const original = raw[current.word];
        if (hasPhonemes(original)) {
          // Valid ARPABET contains exactly one stress digit per vowel; keep every phone and separator.
          let syllable = 0;
          pattern = original.replace(/[012]/g, () => stress[syllable++]);
        }
      }
    }

    // Retain the first alias's position so replacing it still works in a list already at its limit.
    const next = pairs.filter(([word]) => normalizeCadenceWord(word) !== key);
    if (pattern !== undefined) {
      next.splice(first, 0, [edit.word, pattern]);
    }
    await this.settings.updateWorkspace(SECTION, KEY, Object.fromEntries(next));
    return { kind: pattern === undefined ? 'removed' : 'saved' };
  }
}
