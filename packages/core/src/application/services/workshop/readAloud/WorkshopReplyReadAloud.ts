/**
 * Settles a persona's request to hear a passage before its reply commits
 * (ADR 2026-12-29 D9). The passage is read once, for its size and its
 * fingerprint. Nothing is priced, and nothing leaves this computer.
 */
import type { WorkshopReadAloudPlace, WorkshopReadAloudRequest } from '@messages';
import type { WorkshopReadAloudTrailerDropReason as Drop } from '@shared/types/workshopTrailerOutcomes';
import { isContextPathGroup } from '@shared/types/context';
import { anchorQuote } from '@/utils/draftEdit/anchorEdits';
import { extractWorkshopReplyControls } from '@/utils/workshopReplyControls';
import { WORKSHOP_READ_ALOUD_TAG, type WorkshopReadAloudDraft, type WorkshopReplyReadAloudControl } from '@/utils/workshopReplyReadAloud';
import { describeReadAloudText, readAloudTextSha256, readWorkshopReadAloudPlace, type WorkshopReadAloudSources } from './WorkshopReadAloudPassage';

export interface WorkshopReplyReadAloudContext {
  readonly reply: string;
  readonly card?: WorkshopReadAloudRequest;
  readonly reason?: Drop;
}

function placeOf(draft: WorkshopReadAloudDraft, { excerpt }: WorkshopReadAloudSources): WorkshopReadAloudPlace | Drop {
  if (draft.kind === 'file') {
    const { group } = draft;
    return isContextPathGroup(group) ? { ...draft, group } : 'unknown-group';
  }
  const text = excerpt()?.text;
  if (!text) { return 'no-excerpt'; }
  if (draft.quote === undefined) { return { kind: 'excerpt' }; }
  const found = anchorQuote(text, { quote: draft.quote });
  switch (found.kind) {
    case 'anchored': return { kind: 'excerpt', start: found.start, end: found.end };
    case 'ambiguous': return 'quote-ambiguous';
    default: return 'quote-not-found';
  }
}

async function check(draft: WorkshopReadAloudDraft, sources: WorkshopReadAloudSources): Promise<WorkshopReadAloudRequest | Drop> {
  const place = placeOf(draft, sources);
  if (typeof place === 'string') { return place; }
  const passage = await readWorkshopReadAloudPlace(place, sources);
  if (typeof passage === 'string') { return passage; }
  const { words, sentences } = describeReadAloudText(passage.text);
  if (!words || !sentences) { return 'nothing-to-read'; }
  return { place: { ...place, ...(passage.endLine !== undefined && { endLine: passage.endLine }) }, words, sentences, textSha256: readAloudTextSha256(passage.text) };
}

export async function resolveWorkshopReplyReadAloud(
  reply: string, sources: WorkshopReadAloudSources & { readonly signal: AbortSignal }
): Promise<WorkshopReplyReadAloudContext | undefined> {
  if (sources.signal.aborted || !reply.toLowerCase().includes(WORKSHOP_READ_ALOUD_TAG)) { return undefined; }
  const request = extractWorkshopReplyControls(reply, { memoryOpen: false }).readAloud?.request;
  if (!request) { return undefined; }
  const card = await check(request, sources).catch(() => 'file-unreadable' as const);
  if (sources.signal.aborted) { return undefined; }
  return typeof card === 'string' ? { reply, reason: card } : { reply, card };
}

export function settleWorkshopReplyReadAloud(control: WorkshopReplyReadAloudControl, context: WorkshopReplyReadAloudContext | undefined, allowed: boolean):
{ readonly card?: WorkshopReadAloudRequest; readonly drops: Drop[] } {
  if (!allowed) { return { drops: Array<Drop>(control.rejections.length + Number(!!control.request)).fill('wrong-run') }; }
  const card = control.request && context?.card;
  return { ...(card && { card }), drops: [...control.rejections, ...(control.request && !card ? [context?.reason ?? 'catalog-unreadable' as const] : [])] };
}
