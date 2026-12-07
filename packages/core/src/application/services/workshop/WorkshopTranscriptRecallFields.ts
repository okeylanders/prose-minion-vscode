import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_PERSONA_CATALOG } from '@shared/constants/workshopPersonas';
import type { WorkshopPersonaId } from '@messages';
import type { WorkshopTranscriptRecallRequest } from '@shared/types/workshopCapabilities';
import type { WorkshopCapabilityXmlCall, WorkshopCapabilityXmlField } from './WorkshopCapabilityXmlDocument';
import type { WorkshopCapabilityRejectionReason } from './WorkshopCapabilityXmlCodec';
import type { WorkshopTranscriptRecallInspection, WorkshopTranscriptRecallRejection } from './WorkshopTranscriptRecallXmlCodec';
import { WORKSHOP_RECALL_SESSION_ID } from './recall/WorkshopRecallBookmarkRef';

type TranscriptOperation = WorkshopTranscriptRecallRequest['capability'];
const RECENT = /^[1-9]\d{0,5}$/;

/** Thrown inside a validator to refuse the call; caught once, at the top. */
export class Refusal extends Error {
  constructor(readonly reason: WorkshopCapabilityRejectionReason, readonly field?: string) {
    super(reason);
  }
}

export class TranscriptFields {
  readonly budgets = PROMPT_BUDGETS.workshopTranscriptRecall;

  constructor(
    private readonly operation: TranscriptOperation,
    readonly call: Pick<WorkshopCapabilityXmlCall, 'fields' | 'elements'>
  ) {}

  /**
   * Refuse unexpected, missing, or empty fields, then build the request;
   * a Refusal thrown while building becomes the call's rejection.
   */
  validated(
    allowed: readonly string[],
    required: readonly string[],
    build: () => WorkshopTranscriptRecallRequest
  ): WorkshopTranscriptRecallInspection {
    const { elements } = this.call;
    const unexpected = elements.find((element) => !allowed.includes(element.name));
    if (unexpected) {
      return this.rejection('unexpected-field', unexpected.name);
    }
    const missing = required.find((field) => !elements.some((element) => element.name === field));
    if (missing) {
      return this.rejection('missing-field', missing);
    }
    const empty = elements.find((element: WorkshopCapabilityXmlField) => element.value.length === 0);
    if (empty) {
      return this.rejection('empty-field', empty.name);
    }
    try {
      return { kind: 'request', request: build() };
    } catch (error) {
      if (error instanceof Refusal) {
        return this.rejection(error.reason, error.field);
      }
      throw error;
    }
  }

  optional<T>(field: string, read: (value: string) => T): T | Record<string, never> {
    const value = this.call.fields.get(field);
    return value === undefined ? {} : read(value);
  }

  bounded(value: string, field: string, ceiling: number): string {
    if (value.length > ceiling) {
      throw new Refusal('oversized-input', field);
    }
    return value;
  }

  sessionId(value: string): string {
    if (value.length > this.budgets.sessionIdCharacters) {
      throw new Refusal('oversized-input', 'session');
    }
    if (!WORKSHOP_RECALL_SESSION_ID.test(value)) {
      throw new Refusal('invalid-session-id', 'session');
    }
    return value;
  }

  recent(value: string, ceiling = this.budgets.sessionWindow): number {
    const recent = RECENT.test(value) ? Number(value) : Number.NaN;
    if (!(recent >= 1 && recent <= ceiling)) {
      throw new Refusal('invalid-recent', 'recent');
    }
    return recent;
  }

  private rejection(reason: WorkshopCapabilityRejectionReason, field?: string): WorkshopTranscriptRecallRejection {
    return { kind: 'invalid', reason, operation: this.operation, ...(field !== undefined ? { field } : {}) };
  }
}

/** A persona named by id or display label, in any case and spacing. */
export function personaId(value: string): WorkshopPersonaId {
  const wanted = value.replace(/\s+/g, ' ').trim().toLowerCase();
  const persona = WORKSHOP_PERSONA_CATALOG.find((candidate) =>
    candidate.id === wanted || candidate.label.toLowerCase() === wanted);
  if (!persona) {
    throw new Refusal('unknown-persona', 'persona');
  }
  return persona.id;
}
