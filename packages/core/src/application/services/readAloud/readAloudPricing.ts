/**
 * What reading a passage aloud costs with the writer's choices as they stand
 * (ADR 2026-12-29 D4, D5a). The Cadence tool and a persona's card both price
 * here, so the same passage has the same price and the same words on each.
 */
import type { SavedReports } from '@/application/services/savedReports/SavedReports';
import { catalogInferenceRates } from '@providers/CatalogInferenceRates';
import type { ReadAloudRhythmChoice } from '@shared/constants/readAloud';
import { INFERENCE_COST_WORDS } from '@shared/constants/inferenceCostWords';
import { describeInferenceCharges } from '@shared/utils/inferenceCost';
import type { InferenceCharges, ReadAloudChoice, ReadAloudCost, ReadAloudEstimatePayload } from '@messages';
import type { ReadAloudChoices } from './ReadAloudChoices';
import type { ReadAloudPlan, ReadAloudService } from './ReadAloudService';
import { directionCarrier, type RhythmSentence } from './readAloudRhythm';
import { scansionCommentary } from './scansionCommentary';

export interface MeasuredPassage {
  readonly text: string;
  readonly sentences: readonly RhythmSentence[];
  /** The file it stands in, for a Scansion Report saved on exactly this text. */
  readonly uri?: string;
}

export interface ReadAloudPricingPorts {
  readonly service: Pick<ReadAloudService, 'plan' | 'models'>;
  readonly choices: Pick<ReadAloudChoices, 'model' | 'voice' | 'thoughts' | 'rhythm'>;
  readonly reports: Pick<SavedReports, 'newestOn'>;
}

/** An estimate in the host's words, before the surface says which request it answers and where audio is kept. */
export type ReadAloudEstimateView = ReadAloudEstimatePayload extends infer P ? P extends unknown ? Omit<P, 'requestId' | 'snapshotId' | 'remote'> : never : never;

export interface PricedReadAloud {
  readonly view: ReadAloudEstimateView;
  /** Absent when the passage can't be priced, and the view says why. */
  readonly plan?: ReadAloudPlan;
  /** The report's comments, when the plan uses them. */
  readonly report?: string;
}

/** #88's words for who billed what, as they stand after the voice and the model. */
export function readAloudCost(charges: InferenceCharges | undefined): ReadAloudCost {
  if (!charges) { return { status: 'unreported' }; }
  // Only a call with tokens can be priced from chat rates, so a voice model's never is. The pick before it may be.
  const { text } = describeInferenceCharges(charges, catalogInferenceRates);
  const { costUnavailable } = INFERENCE_COST_WORDS;
  return { status: 'known', text: text.startsWith(costUnavailable) ? costUnavailable.toLowerCase() + text.slice(costUnavailable.length) : `cost ${text}` };
}

/** A saved Scansion Report of exactly this text. None is ever run for it. */
export async function passageReport({ reports }: Pick<ReadAloudPricingPorts, 'reports'>, { uri, text }: Pick<MeasuredPassage, 'uri' | 'text'>): Promise<string | undefined> {
  const markdown = uri && await reports.newestOn(uri, 'scansion', text).catch(() => undefined);
  return markdown ? scansionCommentary(markdown) : undefined;
}

/** Without a report the writer's third choice reads as the second. The setting is kept for a passage that has one. */
function rhythmFor(chosen: ReadAloudRhythmChoice, report: boolean): ReadAloudRhythmChoice {
  return chosen === 'measured-and-report' && !report ? 'measured' : chosen;
}

/** The writer's model, voice and direction, named as well as the lists allow. */
export async function readAloudChoice({ service, choices }: Omit<ReadAloudPricingPorts, 'reports'>, report: boolean): Promise<ReadAloudChoice> {
  const modelId = choices.model();
  const model = (await service.models().catch(() => undefined))?.find(({ id }) => id === modelId);
  const voice = choices.voice(modelId) ?? model?.voices[0];
  return { modelId, modelName: model?.name ?? modelId, ...(model && { voices: model.voices.length }), ...(voice && { voice }),
    ...(model && directionCarrier(model) && { direction: { thoughts: choices.thoughts(), rhythm: rhythmFor(choices.rhythm(), report), report } }) };
}

/** Reads public lists and saved reports only. Nothing is sent to a model. */
export async function priceReadAloud(ports: ReadAloudPricingPorts, passage: MeasuredPassage): Promise<PricedReadAloud> {
  const { service, choices } = ports;
  let report: string | undefined;
  try {
    report = await passageReport(ports, passage);
    const model = choices.model();
    const rhythm = rhythmFor(choices.rhythm(), report !== undefined);
    const priced = await service.plan({ passage: passage.text, model, voice: choices.voice(model), direction: {
      thoughts: choices.thoughts(), ...(rhythm !== 'off' && { measure: passage.sentences }), ...(rhythm === 'measured-and-report' && { report })
    } });
    const choice = await readAloudChoice(ports, report !== undefined);
    if (priced.status === 'refused') { return { view: { status: 'refused', ...priced.refusal, choice } }; }
    const { plan } = priced;
    return { plan, ...(plan.direction?.withReport && report !== undefined && { report }), view: {
      status: 'ready', choice, planKey: plan.planKey, modelName: plan.model.name, voice: plan.voice,
      seconds: plan.seconds, characters: plan.characters, calls: plan.calls, byLength: plan.model.unit === 'token', ...(plan.keeps && { keeps: plan.keeps }), ...(plan.leftOut > 0 && { leftOut: plan.leftOut }),
      ...(plan.usd !== undefined && { usd: plan.usd }), ...(plan.unpriced && { unpriced: plan.unpriced })
    } };
  } catch {
    return { view: { status: 'refused', reason: 'noList', choice: await readAloudChoice(ports, report !== undefined) } };
  }
}
