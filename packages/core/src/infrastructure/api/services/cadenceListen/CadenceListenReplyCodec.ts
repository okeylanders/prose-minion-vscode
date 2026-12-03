import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  CADENCE_LISTEN_SECTION_KINDS, type CadenceListenClaim, type CadenceListenLine,
  type CadenceListenSection, type CadenceListenSectionKind
} from '@shared/types/cadenceListenReport';
import type { CadenceDrawingSentence, CadenceSnapshotRecord } from '@/application/services/cadence/CadenceSnapshots';
import { ModelJsonParseError, parseModelJson, salvageModelJson } from '@parsers/ModelJsonRepair';
import { passageSearchComparableText, passageSearchQuotedSpans } from '../search/passage/PassageSearchOrganizeChecks';
import { cadenceListenPhrasingFault, cadenceListenReportFault, cadenceLineForbidden } from './cadenceListenPhrasing';
import { cadenceListenEvidence } from './cadenceListenEvidence';

const open = '===CADENCE_LISTEN_V1===';
const close = '===END_CADENCE_LISTEN_V1===';
const limits = PROMPT_BUDGETS.cadence.listen;
const rootFields = new Set(['version', 'claims', 'sections']);
const sectionFields = new Set(['kind', 'text', 'claims', 'sentences']);
const requiredClaimFields = ['sentences', 'measure', 'stance', 'moment', 'who', 'reading'];
const claimFields = new Set([...requiredClaimFields, 'suggestion', 'line']);
const measures = ['syllables', 'stress', 'twin', 'sags', 'terminal', 'breaths', 'pileups'] as const;

type Rejection = 'malformed' | 'citation' | 'measure' | 'figure' | 'forbidden' | 'instruction' | 'quoted' | 'ceiling';
type Tally = Partial<Record<Rejection, number>>;
type MeasureLine = (text: string) => Promise<CadenceListenLine | undefined>;
export type CadenceListenDecoded = {
  readonly status: 'read'; readonly claims: readonly CadenceListenClaim[]; readonly sections: readonly CadenceListenSection[]; readonly dropped: number;
  readonly droppedSections?: number; readonly ignoredFields: number; readonly completeClaims: number; readonly cutoff: boolean; readonly droppedByReason: Tally;
} | { readonly status: 'failed'; readonly reason: 'unreadable' | 'allInvalid' | 'cutoffEmpty'; readonly droppedByReason: Tally };

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const ignored = (value: object, fields: ReadonlySet<string>) => Object.keys(value).filter(key => !fields.has(key)).length;

const fence = '```';
const jsonFence = '```json';

/** Only a single fence around the sentinels is decoration. A length stop may cut either fence short. */
function unwrapFrame(content: string, cut: boolean): string | undefined {
  const text = content.trim(); // trim also removes an outer Unicode BOM.
  if (!text.startsWith('`')) { return text; }
  const firstBreak = text.indexOf('\n');
  if (firstBreak === -1) {
    return cut && text.length <= jsonFence.length && jsonFence.startsWith(text.toLowerCase()) ? '' : undefined;
  }
  const firstLine = text.slice(0, firstBreak).trimEnd().toLowerCase();
  if (firstLine !== fence && firstLine !== jsonFence) { return undefined; }
  const body = text.slice(firstBreak + 1).trim();
  const lastBreak = body.lastIndexOf('\n');
  const lastLine = body.slice(lastBreak + 1).trim();
  if (lastLine === fence || (cut && (lastLine === '`' || lastLine === '``'))) {
    return lastBreak === -1 ? '' : body.slice(0, lastBreak).trim();
  }
  return cut ? body : undefined;
}

function readFrame(content: string, cut: boolean): Record<string, unknown> | 'cutoffEmpty' | 'unreadable' {
  const frame = unwrapFrame(content, cut);
  if (frame === undefined) { return 'unreadable'; }
  const lines = frame.split(/\r?\n/u);
  const opening = lines.shift()!.trim();
  if (opening !== open) { return cut && !lines.length && open.startsWith(opening) ? 'cutoffEmpty' : 'unreadable'; }
  const ending = lines.at(-1)?.trim();
  if (ending === close) { lines.pop(); }
  else if (!cut) { return 'unreadable'; }
  else if (ending && close.startsWith(ending)) { lines.pop(); }
  const json = lines.join('\n').trim();
  if (!json) { return cut ? 'cutoffEmpty' : 'unreadable'; }
  // The JSON repair parser also accepts a bare trailing fence. Only the outer frame may have one.
  if (!json.startsWith('{') || json.slice(json.lastIndexOf('\n') + 1).trimStart() === fence) { return 'unreadable'; }
  try {
    if (cut) {
      const saved = salvageModelJson(json, { arrayItems: true });
      if (saved.root.version !== undefined && saved.root.version !== 1) { return 'unreadable'; }
      if (!('claims' in saved.root) && (saved.cutKey || saved.cutInsideKey || !json.endsWith('}'))) {
        // A report-first frame can end before the findings array begins.
        return Array.isArray(saved.root.sections) ? { ...saved.root, claims: [] } : 'cutoffEmpty';
      }
      return saved.root;
    }
    const { value } = parseModelJson(json);
    return record(value) ? value : 'unreadable';
  } catch (error) {
    if (error instanceof ModelJsonParseError) { return 'unreadable'; }
    throw error;
  }
}

function prose(
  value: unknown, ask: number, quotedInSource: (quote: string) => boolean, phrasingFault = cadenceListenPhrasingFault
): { text: string } | Rejection {
  if (typeof value !== 'string' || !value.trim()) { return 'malformed'; }
  const text = value.trim();
  const fault = phrasingFault(text);
  if (fault) { return fault; }
  const words = text.split(/\s+/u);
  const ceiling = ask * limits.safetyMultiple;
  const shown = words.length > ceiling ? words.slice(0, ceiling).join(' ') + '…' : text;
  const quoteOptions = { allowWordApostrophes: true };
  const quotes = passageSearchQuotedSpans(text, quoteOptions);
  if (!quotes || !quotes.map(passageSearchComparableText).every(quote => !!quote && quotedInSource(quote)) ||
      (shown !== text && !passageSearchQuotedSpans(shown, quoteOptions))) { return 'quoted'; }
  return { text: shown };
}

interface IndexedRow { row: CadenceDrawingSentence; order: number }

function checkedSentences(raw: unknown, byId: ReadonlyMap<string, IndexedRow>): CadenceDrawingSentence[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > limits.claimSentences * limits.safetyMultiple) { return undefined; }
  const rows: CadenceDrawingSentence[] = [];
  let prev = -1;
  for (const id of raw) {
    const entry = typeof id === 'string' && byId.get(id);
    if (!entry || entry.order <= prev) { return undefined; }
    prev = entry.order;
    rows.push(entry.row);
  }
  return rows;
}

async function checkClaim(
  item: Record<string, unknown>, byId: ReadonlyMap<string, IndexedRow>, passage: string, measureLine: MeasureLine
): Promise<CadenceListenClaim | Rejection> {
  if (!requiredClaimFields.every(field => Object.prototype.hasOwnProperty.call(item, field))) { return 'malformed'; }
  const rows = checkedSentences(item.sentences, byId);
  if (!rows) { return 'citation'; }
  const quotedInSource = (quote: string) => passage.includes(quote);
  const measure = measures.find(name => name === item.measure);
  if (!measure) { return 'measure'; }
  const stance = item.stance;
  const proposedSuggestion = item.suggestion ?? null;
  if ((stance !== 'serves' && stance !== 'works-against') || (stance === 'serves' && proposedSuggestion !== null)) { return 'malformed'; }
  const moment = prose(item.moment, limits.momentWords, quotedInSource);
  if (typeof moment === 'string') { return moment; }
  const who = prose(item.who, limits.whoWords, quotedInSource);
  if (typeof who === 'string') { return who; }
  const reading = prose(item.reading, limits.readingWords, quotedInSource);
  if (typeof reading === 'string') { return reading; }
  const suggestion = proposedSuggestion === null ? null : prose(proposedSuggestion, limits.suggestionWords, quotedInSource);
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

/** Input citations number the model's original claim array, including rejected entries. */
function checkedClaimOrdinals(raw: unknown, displayedOrdinals: ReadonlyMap<number, number>): number[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > displayedOrdinals.size) { return undefined; }
  const claims: number[] = [];
  for (const ordinal of raw) {
    const displayed = displayedOrdinals.get(ordinal);
    if (displayed === undefined || claims.includes(displayed)) { return undefined; }
    claims.push(displayed);
  }
  return claims;
}

function checkedSections(
  raw: unknown, byId: ReadonlyMap<string, IndexedRow>, displayedOrdinals: ReadonlyMap<number, number>,
  findings: readonly CadenceListenClaim[]
) {
  const byKind = new Map<CadenceListenSectionKind, CadenceListenSection>();
  let ignoredFields = 0;
  const entries: unknown[] = Array.isArray(raw) ? raw : [];
  for (const item of entries) {
    if (!record(item)) { continue; }
    ignoredFields += ignored(item, sectionFields);
    const kind = CADENCE_LISTEN_SECTION_KINDS.find(value => value === item.kind);
    if (!kind || byKind.has(kind)) { continue; }
    // Models sometimes serialize an unused citation list as []. It declares no dependency.
    const direct = Array.isArray(item.sentences) && !item.sentences.length ? [] : checkedSentences(item.sentences, byId);
    const claims = Array.isArray(item.claims) && !item.claims.length ? [] : checkedClaimOrdinals(item.claims, displayedOrdinals);
    // Every declared dependency must survive, even when the other citation form is valid.
    if ((!direct?.length && !claims?.length) || ('sentences' in item && !direct) || ('claims' in item && !claims)) { continue; }
    const sentences = direct?.length ? direct.map(row => row.id) : undefined;
    const cited = new Set([...(sentences ?? []), ...(claims ?? []).flatMap(n => findings[n - 1].sentences)]);
    const spans = [...cited].map(id => passageSearchComparableText(byId.get(id)!.row.text));
    const text = prose(item.text, limits.sectionWords, quote => spans.some(span => span.includes(quote)), cadenceListenReportFault);
    if (typeof text !== 'string') { byKind.set(kind, { kind, text: text.text, claims: claims ?? [], ...(sentences && { sentences }) }); }
  }
  return { sections: CADENCE_LISTEN_SECTION_KINDS.flatMap(kind => byKind.get(kind) ?? []),
    droppedSections: entries.length - byKind.size, ignoredFields };
}

/** Frame, check and project the reading. No unverified model numbers or field names leave this boundary. */
export async function decodeCadenceListenReply(
  content: string, cutOff: boolean, snapshot: CadenceSnapshotRecord, measureLine: MeasureLine
): Promise<CadenceListenDecoded> {
  const droppedByReason: Tally = {};
  const root = readFrame(content, cutOff);
  if (typeof root === 'string') { return { status: 'failed', reason: root, droppedByReason }; }
  const items = root.claims === undefined && Array.isArray(root.sections) && root.sections.length ? [] : root.claims;
  if (root.version !== 1 || !Array.isArray(items)) { return { status: 'failed', reason: 'unreadable', droppedByReason }; }
  const passage = passageSearchComparableText(snapshot.text);
  const byId = new Map(snapshot.sentences.map((row, order) => [row.id, { row, order }]));
  let ignoredFields = ignored(root, rootFields);
  const claims: CadenceListenClaim[] = [];
  const displayedOrdinals = new Map<number, number>();
  for (const [index, item] of items.entries()) {
    if (record(item)) { ignoredFields += ignored(item, claimFields); }
    let claim: CadenceListenClaim | Rejection;
    if (claims.length >= limits.claimsCeiling) { claim = 'ceiling'; }
    else if (!record(item)) { claim = 'malformed'; }
    else { claim = await checkClaim(item, byId, passage, measureLine); }
    if (typeof claim === 'string') { droppedByReason[claim] = (droppedByReason[claim] ?? 0) + 1; }
    else {
      claims.push(claim);
      displayedOrdinals.set(index + 1, claims.length);
    }
  }
  const completeClaims = items.length;
  const report = checkedSections(root.sections, byId, displayedOrdinals, claims);
  if (!claims.length && !report.sections.length) {
    if (completeClaims || report.droppedSections) { return { status: 'failed', reason: 'allInvalid', droppedByReason }; }
    if (root.sections !== undefined && !Array.isArray(root.sections)) {
      return { status: 'failed', reason: 'unreadable', droppedByReason };
    }
    if (cutOff) { return { status: 'failed', reason: 'cutoffEmpty', droppedByReason }; }
  }
  return { status: 'read', claims, sections: report.sections, dropped: completeClaims - claims.length,
    ...(report.droppedSections && { droppedSections: report.droppedSections }),
    ignoredFields: ignoredFields + report.ignoredFields, completeClaims, cutoff: cutOff, droppedByReason };
}
