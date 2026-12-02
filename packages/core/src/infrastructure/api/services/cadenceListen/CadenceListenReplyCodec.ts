import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { CadenceListenClaim, CadenceListenLine } from '@messages/cadenceListen';
import type { CadenceDrawingSentence, CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { ModelJsonParseError, parseModelJson, salvageModelJson } from '@parsers/ModelJsonRepair';
import { passageSearchQuotationText, passageSearchQuotedSpans } from '../search/passage/PassageSearchOrganizeChecks';
import { cadenceListenPhrasingFault, cadenceLineForbidden } from './cadenceListenPhrasing';
import { cadenceListenEvidence } from './cadenceListenEvidence';

const open = '===CADENCE_LISTEN_V1===';
const close = '===END_CADENCE_LISTEN_V1===';
const limits = PROMPT_BUDGETS.cadence.listen;
const rootFields = new Set(['version', 'claims']);
const claimFields = new Set(['sentences', 'measure', 'stance', 'moment', 'who', 'reading', 'suggestion', 'line']);
const measures = ['syllables', 'stress', 'twin', 'sags', 'terminal', 'breaths', 'pileups'] as const;

type Rejection = 'malformed' | 'citation' | 'measure' | 'figure' | 'forbidden' | 'instruction' | 'quoted' | 'ceiling';
type Tally = Partial<Record<Rejection, number>>;
type MeasureLine = (text: string) => Promise<CadenceListenLine | undefined>;
export type CadenceListenDecoded = {
  readonly status: 'read'; readonly claims: readonly CadenceListenClaim[]; readonly dropped: number;
  readonly ignoredFields: number; readonly completeClaims: number; readonly cutoff: boolean; readonly droppedByReason: Tally;
} | { readonly status: 'failed'; readonly reason: 'unreadable' | 'allInvalid' | 'cutoffEmpty'; readonly droppedByReason: Tally };

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const ignored = (value: object, fields: ReadonlySet<string>) => Object.keys(value).filter(key => !fields.has(key)).length;

function readFrame(content: string, cut: boolean): Record<string, unknown> | 'cutoffEmpty' | 'unreadable' {
  const lines = content.replace(/(?:\r?\n)+$/u, '').split(/\r?\n/u);
  const opening = lines.shift()!;
  if (opening !== open) { return cut && !lines.length && open.startsWith(opening) ? 'cutoffEmpty' : 'unreadable'; }
  if (lines[lines.length - 1] === close) { lines.pop(); }
  else if (!cut) { return 'unreadable'; }
  else if (lines.length && close.startsWith(lines[lines.length - 1])) { lines.pop(); }
  const json = lines.join('\n').trim();
  if (!json) { return cut ? 'cutoffEmpty' : 'unreadable'; }
  if (!json.startsWith('{')) { return 'unreadable'; }
  try {
    if (cut) {
      const saved = salvageModelJson(json, { arrayItems: true });
      if (saved.root.version !== undefined && saved.root.version !== 1) { return 'unreadable'; }
      if (!('claims' in saved.root) && (saved.cutKey || saved.cutInsideKey || !json.endsWith('}'))) { return 'cutoffEmpty'; }
      return saved.root;
    }
    const { value } = parseModelJson(json);
    return record(value) ? value : 'unreadable';
  } catch (error) {
    if (error instanceof ModelJsonParseError) { return 'unreadable'; }
    throw error;
  }
}

function prose(value: unknown, ask: number, passage: string): { text: string } | Rejection {
  if (typeof value !== 'string' || !value.trim()) { return 'malformed'; }
  const text = value.trim();
  const fault = cadenceListenPhrasingFault(text);
  if (fault) { return fault; }
  const words = text.split(/\s+/u);
  const ceiling = ask * limits.safetyMultiple;
  const shown = words.length > ceiling ? words.slice(0, ceiling).join(' ') + '…' : text;
  const quotes = passageSearchQuotedSpans(text);
  if (!quotes || !quotes.every(quote => !!quote.trim() && passage.includes(quote)) ||
      (shown !== text && !passageSearchQuotedSpans(shown))) { return 'quoted'; }
  return { text: shown };
}

interface IndexedRow { row: CadenceDrawingSentence; order: number }

async function checkClaim(
  item: Record<string, unknown>, byId: ReadonlyMap<string, IndexedRow>, passage: string, measureLine: MeasureLine
): Promise<CadenceListenClaim | Rejection> {
  if (![...claimFields].every(field => Object.prototype.hasOwnProperty.call(item, field))) { return 'malformed'; }
  if (!Array.isArray(item.sentences) || !item.sentences.length || item.sentences.length > limits.claimSentences * limits.safetyMultiple) {
    return 'citation';
  }
  const rows: CadenceDrawingSentence[] = [];
  let prev = -1;
  for (const id of item.sentences) {
    const entry = typeof id === 'string' && byId.get(id);
    if (!entry || entry.order <= prev) { return 'citation'; }
    prev = entry.order;
    rows.push(entry.row);
  }
  const measure = measures.find(name => name === item.measure);
  if (!measure) { return 'measure'; }
  const stance = item.stance;
  if ((stance !== 'serves' && stance !== 'works-against') || (stance === 'serves' && item.suggestion !== null)) { return 'malformed'; }
  const moment = prose(item.moment, limits.momentWords, passage);
  if (typeof moment === 'string') { return moment; }
  const who = prose(item.who, limits.whoWords, passage);
  if (typeof who === 'string') { return who; }
  const reading = prose(item.reading, limits.readingWords, passage);
  if (typeof reading === 'string') { return reading; }
  const suggestion = item.suggestion === null ? null : prose(item.suggestion, limits.suggestionWords, passage);
  if (typeof suggestion === 'string') { return suggestion; }
  const evidence = cadenceListenEvidence(measure, rows);
  if (!evidence) { return 'measure'; }
  let line: CadenceListenLine | null = null;
  if (suggestion && rows.length === 1 && typeof item.line === 'string') {
    const candidate = item.line.trim();
    if (candidate && !cadenceLineForbidden(candidate) && candidate.split(/\s+/u).length <= limits.lineWords * limits.safetyMultiple) {
      // The C1 scanner verifies one spoken sentence, using the original snapshot's pronunciation basis.
      line = await measureLine(candidate) ?? null;
    }
  }
  return { sentences: rows.map(s => s.id), measure, stance, moment: moment.text, who: who.text, reading: reading.text,
    evidence, suggestion: suggestion?.text ?? null, line };
}

/** Frame, check and project the reading. No unverified model numbers or field names leave this boundary. */
export async function decodeCadenceListenReply(
  content: string, cutOff: boolean, snapshot: CadenceSnapshotRecord, measureLine: MeasureLine
): Promise<CadenceListenDecoded> {
  const droppedByReason: Tally = {};
  const root = readFrame(content, cutOff);
  if (typeof root === 'string') { return { status: 'failed', reason: root, droppedByReason }; }
  if (root.version !== 1 || !Array.isArray(root.claims)) { return { status: 'failed', reason: 'unreadable', droppedByReason }; }
  const passage = passageSearchQuotationText(snapshot.text);
  const byId = new Map(snapshot.sentences.map((row, order) => [row.id, { row, order }]));
  let ignoredFields = ignored(root, rootFields);
  const claims: CadenceListenClaim[] = [];
  for (const item of root.claims) {
    if (record(item)) { ignoredFields += ignored(item, claimFields); }
    let claim: CadenceListenClaim | Rejection;
    if (claims.length >= limits.claimsCeiling) { claim = 'ceiling'; }
    else if (!record(item)) { claim = 'malformed'; }
    else { claim = await checkClaim(item, byId, passage, measureLine); }
    if (typeof claim === 'string') { droppedByReason[claim] = (droppedByReason[claim] ?? 0) + 1; }
    else { claims.push(claim); }
  }
  const completeClaims = root.claims.length;
  if (!claims.length && completeClaims) { return { status: 'failed', reason: 'allInvalid', droppedByReason }; }
  if (cutOff && !completeClaims) { return { status: 'failed', reason: 'cutoffEmpty', droppedByReason }; }
  return { status: 'read', claims, dropped: completeClaims - claims.length, ignoredFields, completeClaims, cutoff: cutOff, droppedByReason };
}
