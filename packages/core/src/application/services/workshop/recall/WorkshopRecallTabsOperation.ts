/**
 * `transcript.tabs` for one persona turn (ADR 2026-10-05, amendment
 * 2026-12-29 T1): this window's open Workshop tabs, rendered, with the
 * counts its card records. Discovery, as the catalog is: it names no
 * manifest row and is never published.
 */

import type { CapabilityContextWindow } from '@orchestration/AgentRunContracts';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import type { WorkshopCapabilityResult } from '@shared/types/workshopCapabilities';
import { fitWorkshopReadToWindow, workshopReadEvidenceTokens } from '@/application/services/workshop/reads/WorkshopReadWindowFit';
import type { WorkshopTranscriptRecallService } from '@/application/services/workshop/recall/WorkshopTranscriptRecallService';
import type { WorkshopRecallOpenTabList, WorkshopRecallOpenTabRow } from '@/application/services/workshop/recall/WorkshopRecallOpenTabs';
import { RECALL_PARTICIPANT_CHARACTERS } from '@/application/services/workshop/recall/WorkshopRecallReadSection';
import { recallLabel, recallLabelList } from '@/application/services/workshop/recall/WorkshopRecallText';
import {
  recallCount,
  recallOpenTabState,
  recallQuoted,
  recallScopeLine,
  recallUnavailable,
  RECALL_TAB_REPLYING,
  WORKSHOP_OPEN_TAB_RECALL_FRAMING
} from '@/application/services/workshop/recall/WorkshopRecallCopy';
import { workshopTranscriptRecallRequestSummary } from '@/application/services/workshop/recall/WorkshopTranscriptRecallRequestCopy';
import {
  recallFailedResult,
  recallRejectedResult,
  WorkshopRecallOperationContext,
  WorkshopRecallRequestOf
} from '@/application/services/workshop/recall/WorkshopRecallOperationResults';

/** The names of tabs not loaded, on one line. */
const NOT_LOADED_NAMES_CHARACTERS = 600;

export function runWorkshopRecallTabs(
  recall: Pick<WorkshopTranscriptRecallService, 'openTabs'>,
  context: WorkshopRecallOperationContext,
  request: WorkshopRecallRequestOf<'transcript.tabs'>,
  window?: CapabilityContextWindow
): WorkshopCapabilityResult {
  const result = recall.openTabs();
  if (!result.available) {
    return recallFailedResult(request, recallUnavailable(result), { outcome: 'unavailable', unavailableReason: result.reason });
  }
  const most = Math.min(result.tabs.length, PROMPT_BUDGETS.workshopTranscriptRecall.openTabs);
  const render = (shown: number): WorkshopCapabilityResult => {
    const content = renderWorkshopRecallTabs(result, context.now(), shown);
    return {
      capability: request.capability,
      status: 'success',
      requestSummary: workshopTranscriptRecallRequestSummary(request),
      content,
      metadata: {
        outcome: 'tabs',
        tabCount: result.tabs.length,
        otherTabs: otherTabs(result),
        notLoaded: result.notLoaded,
        // The tabs the text names, for a go-to link to a tab alone (T6).
        tabIds: result.tabs.slice(0, shown).flatMap((tab) => tab.kind === 'open' ? [tab.header.sessionId] : []),
        truncated: shown < result.tabs.length,
        characters: content.length
      }
    };
  };
  if (!window) { return render(most); }
  const { fit } = fitWorkshopReadToWindow((size) => {
    const outcome = render(size);
    return { size, outcome, tokens: workshopReadEvidenceTokens(outcome) };
  }, most, Math.floor(window.freeInputTokens / 2), Math.min(1, most));
  return fit?.outcome ?? recallRejectedResult(context, request, 'recall-context-window',
    'The room left in your context window is too small to list the open tabs. Tell the writer you could not list them.',
    { tabCount: result.tabs.length });
}

/** The list's text; `shown` is how many rows fit. */
export function renderWorkshopRecallTabs(result: WorkshopRecallOpenTabList, now: number, shown = result.tabs.length): string {
  const others = otherTabs(result);
  const left = result.tabs.length - shown;
  return [
    WORKSHOP_OPEN_TAB_RECALL_FRAMING,
    others === 0
      ? 'No other Workshop tab is open in this window.'
      : `${recallCount(others, 'other Workshop tab')} open in this window. Read one with transcript.read, using its id as the <session>.`,
    ...result.tabs.slice(0, shown).flatMap((tab, index) => ['', ...tabRow(tab, index + 1, now)]),
    ...(left > 0 ? ['', `${recallCount(left, 'more open tab')} not shown.`] : []),
    ...(result.notLoaded > 0
      ? ['', `${recallCount(result.notLoaded, 'more Workshop tab')} ${result.notLoaded === 1 ? 'is' : 'are'} in this window but not loaded yet` +
          `${result.notLoadedNames ? `: ${recallLabelList(result.notLoadedNames.map(recallQuoted), NOT_LOADED_NAMES_CHARACTERS)}` : ''}. ` +
          'VS Code loads a restored tab when the writer clicks it, so ask the writer to click it once, then ask you again. ' +
          'If its conversation was saved, you can read the saved session now: transcript.catalog lists it.']
      : []),
    '',
    'Workshop tabs in other VS Code windows are not listed.'
  ].join('\n');
}

const otherTabs = (result: WorkshopRecallOpenTabList): number => result.tabs.filter((tab) => tab.kind !== 'this-tab').length;

function tabRow(tab: WorkshopRecallOpenTabRow, ordinal: number, now: number): string[] {
  if (tab.kind === 'opening') {
    return [`${ordinal}. ${recallQuoted(tab.name)} · still opening, so it has no id yet`];
  }
  const { header } = tab;
  const facts = header.openTab;
  return [
    `${ordinal}. ${recallQuoted(header.title)} · ${tab.kind === 'this-tab' ? 'this tab, the conversation you are in' : `id ${recallLabel(header.sessionId)}`}`,
    ...(facts ? [`   ${recallOpenTabState(header, facts, now)}`] : []),
    `   Host ${recallLabel(header.host)} · participants ${recallLabelList(header.participants, RECALL_PARTICIPANT_CHARACTERS)}`,
    `   ${[...recallScopeLine(header.scope, header.excerptLabel), `last turn ${header.turnCount}`].join(' · ')}`,
    ...(tab.kind === 'open' && facts?.replying ? [`   ${RECALL_TAB_REPLYING}`] : [])
  ];
}
