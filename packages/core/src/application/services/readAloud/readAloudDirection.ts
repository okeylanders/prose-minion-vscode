/**
 * How a passage is to be read, as one request (ADR 2026-12-29 D5a, D5b):
 * its thoughts, its rhythm and a report's comments. Marks go into the copy
 * that is sent; notes go beside it. With nothing to say, the text goes out
 * exactly as it would without any of this. Pure.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { rhythmMarks, rhythmNotes, type DirectionCarrier, type ReadAloudRhythm } from './readAloudRhythm';
import type { SpokenPlace } from './spokenText';

export interface ReadAloudDirection {
  readonly carrier: DirectionCarrier;
  readonly thoughts: readonly SpokenPlace[];
  readonly rhythm?: ReadAloudRhythm;
  /** A Scansion Report's comments, for a model that takes notes. */
  readonly report?: string;
}

/** Heard in the direction trial. Nothing marks the return: none was needed for a thought of its own line. */
const THOUGHT_MARK = '[quietly, a private thought] ';
const REPORT_INTRODUCTION = 'This is a rhythm report on this passage. S-numbers name sentences. Use it to direct your reading. Do not read any of it aloud.';
const bounds = PROMPT_BUDGETS.readAloud.thoughts;

const quoted = (text: string): string => text.replace(/\s+/g, ' ').replace(/["“”]/g, "'").trim();
const shortened = (text: string): string => {
  const line = quoted(text);
  return line.length <= bounds.characters ? line : `${line.slice(0, line.lastIndexOf(' ', bounds.characters))}…`;
};

function thoughtNote(text: string, thoughts: readonly SpokenPlace[]): string {
  const named = thoughts.slice(0, bounds.named).map(({ start, end }) => {
    const line = text.slice(start, end);
    if (text.indexOf(line) === text.lastIndexOf(line)) { return `"${shortened(line)}"`; }
    // Its words stand somewhere else too, so its place tells it apart.
    const before = quoted(text.slice(Math.max(0, start - bounds.before), start)).replace(/^\S*\s/, '');
    return before ? `"${shortened(line)}" where it follows "${before}"` : `"${shortened(line)}" at the very start`;
  });
  if (thoughts.length > named.length) { named.push('every other line set apart as a thought'); }
  const list = named.length === 1 ? named[0] : `${named.slice(0, -1).join('; ')}; and ${named.at(-1)}`;
  // A quoted line brings its own full stop.
  const end = /[.?!]"$/.test(list) ? '' : '.';
  return named.length === 1
    ? `This line is a character's private thought, not speech. Say it quietly and close, as if inside the character's head: ${list}${end}`
    : `These lines are a character's private thoughts, not speech. Say them quietly and close, as if inside the character's head: ${list}${end}`;
}

export function directed(text: string, { carrier, thoughts, rhythm, report }: ReadAloudDirection, picks: readonly number[] = []): { readonly text: string; readonly instructions?: string } {
  if (carrier === 'notes') {
    const notes = [...(thoughts.length ? [thoughtNote(text, thoughts)] : []), ...(rhythm ? rhythmNotes(text, rhythm, picks) : [])];
    if (thoughts.length && notes.length === 1 && !report) { notes.push('Read everything else naturally.'); }
    const instructions = [notes.join(' '), report && `${REPORT_INTRODUCTION}\n\n${report}`].filter(Boolean).join('\n\n');
    return { text, ...(instructions && { instructions }) };
  }
  const changes = [
    ...thoughts.map(({ start }) => ({ start, end: start, text: THOUGHT_MARK })), ...(rhythm ? rhythmMarks(text, rhythm, picks) : [])
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  let sent = '';
  let from = 0;
  for (const change of changes) {
    sent += text.slice(from, change.start) + change.text;
    from = change.end;
  }
  return { text: sent + text.slice(from) };
}
