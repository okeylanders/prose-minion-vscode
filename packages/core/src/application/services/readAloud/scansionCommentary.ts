/**
 * What a Scansion Report says of the passage as it is written: its sections
 * 1 to 7 (ADR 2026-12-29 D5a). Everything after, its rewrites, variations and
 * the host's tables, stays behind, since a voice might read them aloud. Pure.
 */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const HEADING = /^ {0,3}#{1,6}[ \t]+(?:\**|_*)(?:(\d{1,2})[.):]?[ \t])?/;

/** Undefined when the report isn't laid out as Scansion's is. A guess might send the writer's lines back rewritten. */
export function scansionCommentary(markdown: string): string | undefined {
  const kept: string[] = [];
  let section = 0;
  let fenced = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^ {0,3}(?:```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) { continue; }
    const heading = HEADING.exec(line);
    if (heading) {
      const number = Number(heading[1] ?? 0);
      if (number > 7 || (section > 0 && number === 0 && /measured|revision|variation/i.test(line))) { break; }
      if (number > 0) { section = number; }
    }
    // A table is the host's figures, wherever it stands.
    if (section > 0 && !/^ {0,3}\|/.test(line)) { kept.push(line); }
  }
  const text = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) { return undefined; }
  const limit = PROMPT_BUDGETS.readAloud.reportCharacters;
  return text.length <= limit ? text : text.slice(0, Math.max(text.lastIndexOf('\n\n', limit), 0)) || undefined;
}
