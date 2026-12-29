/** What a session may keep of a read-aloud card (ADR 2026-12-29 D10): a place, counts, a fingerprint and a file's id. No words, no path outside the project, no sound. */
import type { WorkshopReadAloudAudio, WorkshopReadAloudCard, WorkshopReadAloudRequest } from '@messages';
import { isContextPathGroup } from '@shared/types/context';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { inferenceChargesFault } from '@shared/utils/inferenceCharges';
import { isSafeConfiguredResourcePath } from '@/utils/configuredResourcePath';
import { boundedStringAt, enumAt, exactObject, isNonNegativeInteger, isRecord, shapeError } from '../persistedValidation';

const AUDIO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const positive = (value: unknown): value is number => isNonNegativeInteger(value) && value > 0;
const amount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function assertPlace(value: unknown, at: string): void {
  if (!isRecord(value)) { shapeError(at, 'a place'); }
  if (value.kind === 'excerpt') {
    const { start, end } = exactObject(value, at, ['kind'], ['start', 'end']);
    if (start === undefined && end === undefined) { return; }
    if (!isNonNegativeInteger(start) || !isNonNegativeInteger(end) || end <= start) { shapeError(at, 'a passage of the excerpt'); }
    return;
  }
  const { kind, group, path, startLine, endLine } = exactObject(value, at, ['kind', 'group', 'path'], ['startLine', 'endLine']);
  if (kind !== 'file' || typeof group !== 'string' || !isContextPathGroup(group) || typeof path !== 'string'
    || path.length > PROMPT_BUDGETS.workshopResource.pathCharacters || !isSafeConfiguredResourcePath(path)) { shapeError(at, 'a configured file'); }
  if (startLine === undefined && endLine === undefined) { return; }
  if (!positive(startLine) || !positive(endLine) || endLine < startLine) { shapeError(at, 'whole lines in order'); }
}

export function assertWorkshopReadAloudShapes(turn: Record<string, unknown>, path: string): void {
  const at = `${path}.readAloudRequest`;
  const outcome = isRecord(turn.trailerOutcomes) && turn.trailerOutcomes.readAloud;
  if ((isRecord(outcome) && outcome.cards === 1) !== (turn.readAloudRequest !== undefined)) { shapeError(at, 'a matching trailer outcome'); }
  if (turn.readAloudRequest === undefined) {
    if (turn.readAloudAudio !== undefined) { shapeError(`${path}.readAloudAudio`, 'a request it answers'); }
    return;
  }
  if (!turn.personaId || turn.role !== 'assistant' || (turn.participant !== 'host' && turn.participant !== 'guest') || turn.capability) { shapeError(at, 'a requesting persona'); }
  const request = exactObject(turn.readAloudRequest, at, ['place', 'words', 'sentences', 'textSha256'], ['cancelled']);
  assertPlace(request.place, `${at}.place`);
  if (!positive(request.words) || !positive(request.sentences)) { shapeError(at, 'a passage with words'); }
  if (typeof request.textSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(request.textSha256)) { shapeError(at, 'a fingerprint'); }
  if (request.cancelled !== undefined && (request.cancelled !== true || turn.readAloudAudio !== undefined)) { shapeError(at, 'a cancellation before any audio'); }
  if (turn.readAloudAudio === undefined) { return; }
  const held = `${path}.readAloudAudio`;
  const audio = exactObject(turn.readAloudAudio, held, ['audioId', 'format', 'seconds', 'expectedSeconds', 'model', 'modelName', 'voice'], ['rhythm', 'charges']);
  if (typeof audio.audioId !== 'string' || !AUDIO_ID.test(audio.audioId)) { shapeError(held, 'a kept file\'s id'); }
  enumAt(audio.format, held, ['mp3', 'wav']);
  if (!amount(audio.seconds) || !amount(audio.expectedSeconds)) { shapeError(held, 'lengths in seconds'); }
  for (const name of [audio.model, audio.modelName, audio.voice]) { boundedStringAt(name, held, 256, false); }
  if (audio.rhythm !== undefined) { enumAt(audio.rhythm, held, ['measured', 'report', 'pauses']); }
  if (audio.charges !== undefined && inferenceChargesFault(audio.charges) !== undefined) { shapeError(held, 'a sound charge summary'); }
}

/** The card with nothing of this window's: no address, so no player. */
export function workshopReadAloudCard({ place, words, sentences, cancelled }: WorkshopReadAloudRequest): WorkshopReadAloudCard {
  return { place, words, sentences, ...(cancelled && { cancelled }) };
}

/** The transcript's line: counts only. */
export function readAloudEvent({ words, cancelled }: WorkshopReadAloudRequest, audio: WorkshopReadAloudAudio | undefined): string {
  const size = `${words.toLocaleString('en-US')} ${words === 1 ? 'word' : 'words'}`;
  if (cancelled) { return `Read aloud request cancelled · ${size}.`; }
  if (!audio) { return `Asked to have a passage read aloud · ${size}.`; }
  const seconds = Math.max(1, Math.round(audio.seconds));
  return `Passage read aloud · ${size} · ${seconds} ${seconds === 1 ? 'second' : 'seconds'} of audio.`;
}
