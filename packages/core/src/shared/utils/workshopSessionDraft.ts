/** The same exchange opens Save/Export and admits a helper request (session summary ADR D7). */
import type { WorkshopSessionDraftStatus, WorkshopTurn } from '@messages';

type DraftTurn = 'writer' | 'run' | 'persona' | 'report' | 'private';

/** A closed list of public turns. The helper still samples their transcript projection. */
export function workshopDraftTurn(turn: WorkshopTurn): DraftTurn | undefined {
  if (turn.artifact === 'direct_tool_message' || turn.artifact === 'direct_tool_response') {
    return 'private';
  }
  // A persona's analysis.run can also have artifact tool_report. Button presses
  // and delivered search results can look like writer messages. All are events.
  if (turn.capability || turn.editOfferRequest || turn.trailerRetryRequest || turn.passageSearchResults || turn.categorySearchResults) {
    return undefined;
  }
  const writer = turn.role === 'user' && turn.participant === 'writer';
  if (writer && turn.kind === 'tool_run' && turn.artifact === 'tool_request') {
    return 'run';
  }
  if (!turn.content.trim()) {
    return undefined;
  }
  if (writer && turn.kind === 'message' && turn.artifact === 'persona_message') {
    return 'writer';
  }
  if (turn.role !== 'assistant' || turn.kind === 'divider' || turn.noMessage || turn.reactionOnly) {
    return undefined;
  }
  if (turn.participant === 'tool' && turn.kind === 'tool_run' && turn.artifact === 'tool_report') {
    return 'report';
  }
  if ((turn.participant === 'host' || turn.participant === 'guest')
      && (turn.artifact === 'persona_message' || turn.artifact === 'persona_synthesis')) {
    return 'persona';
  }
  return undefined;
}

/** Only this closed outcome crosses the history window, never a turn's contents. */
export function workshopSessionDraftStatus(turns: readonly WorkshopTurn[]): WorkshopSessionDraftStatus {
  let message = false;
  let run = false;
  let reply = false;
  let aside = false;
  for (const turn of turns) {
    switch (workshopDraftTurn(turn)) {
      case 'writer': message = true; break;
      case 'run': run = true; break;
      case 'persona':
      case 'report': reply = true; break;
      case 'private': aside = true; break;
    }
    if ((message || run) && reply) {
      return 'ready';
    }
  }
  if (reply) { return 'needs-writer'; }
  if (message) { return 'needs-reply'; }
  if (run) { return 'runs-only'; }
  return aside ? 'private-only' : 'empty';
}
