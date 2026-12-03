import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/u;
const TURN_ID_CHARACTERS = 256;

/** A live search address has two bounded IDs and names exactly one room. */
export function parseWorkshopCurrentTurnRef(ref: string): { liveSessionId: string; turnId: string } | undefined {
  const prefix = 'current@';
  const sessionLimit = PROMPT_BUDGETS.workshopTranscriptRecall.sessionIdCharacters;
  if (!ref.startsWith(prefix) || ref.length > prefix.length + sessionLimit + 1 + TURN_ID_CHARACTERS) {
    return undefined;
  }
  const slash = ref.indexOf('/', prefix.length);
  if (slash < 0) {
    return undefined;
  }
  const liveSessionId = ref.slice(prefix.length, slash);
  const turnId = ref.slice(slash + 1);
  if (liveSessionId.length > sessionLimit || turnId.length > TURN_ID_CHARACTERS || !ID.test(liveSessionId) || !ID.test(turnId)) {
    return undefined;
  }
  return { liveSessionId, turnId };
}
