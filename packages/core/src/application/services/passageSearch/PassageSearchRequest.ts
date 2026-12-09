/** Passage Search's question and scope checks precede the editor snapshot and model lookup (ADR 2026-11-20 D2). */
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { projectScopeRefusal, type ProjectScope } from '@/application/services/projectScopes/ProjectScope';
import type { PassageSearchRefusal } from '@services/search/passage/PassageSearchContracts';
import { passageSearchRefusal } from '@services/search/passage/PassageSearchRefusals';

export interface PassageSearchRequest {
  readonly question: string;
  readonly scopes: readonly ProjectScope[];
  /** Ask for the organizing pass over what is found (D12). */
  readonly organize: boolean;
}

/** The request's form, checked before anything is read or awaited; undefined when it may be planned. */
export function passageSearchRequestRefusal(request: PassageSearchRequest): PassageSearchRefusal | undefined {
  const bounds = PROMPT_BUDGETS.passageSearch;
  const question = request.question.trim();
  if (question.length === 0) {
    return passageSearchRefusal('no-question');
  }
  if (question.length > bounds.questionCharacters) {
    return passageSearchRefusal('question-too-long', question.length);
  }
  const fault = projectScopeRefusal(request.scopes, bounds.scopes);
  return fault && passageSearchRefusal(fault.reason, fault.count);
}
