/**
 * PassageSearchPanel - the Search tab's third subtab (ADR 2026-11-20 D15):
 * a search that reads. Laid out as Category Search is: the shared scope box
 * (one scope at a time, with a Path / Pattern field), the model, then the
 * question. Estimate shows the calls and the approximate price; Run sends
 * exactly that; Stop keeps what was found.
 *
 * The panel posts nothing of its own: everything is `usePassageSearch`. The
 * scope box posts its fill requests as it does in every panel, and tells the
 * hook each one's ticket, so only the answer still waited for fills the
 * field. The model is the shared `useModelsSettings`' `passageSearch` scope,
 * which follows Category Search's until picked. An estimate for a model the
 * scope no longer runs on is dropped, wherever the model was changed. Copy and
 * Save name the result by id, and the host writes the report (PR #294).
 * The result box says the question it was searched for, since the question
 * field stays free to edit.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { ModelSelector } from '@components/shared/ModelSelector';
import { MODEL_FOLLOW_COPY, modelFollowLabel } from '@components/shared/modelFollowing';
import { ScopeBox } from '@components/shared';
import { PassageSearchProgressBar } from '@components/search/passage/PassageSearchProgressBar';
import { PassageSearchResult } from '@components/search/passage/PassageSearchResult';
import { PASSAGE_SEARCH_SOURCE, UsePassageSearchReturn } from '@hooks/domain/usePassageSearch';
import { UseModelsSettingsReturn } from '@hooks/domain/useModelsSettings';
import type { VSCodeAPI } from '../../types/vscode';
import { MODEL_SCOPE_FOLLOWS, type ModelScope } from '@shared/types';
import { THINKING_PRICE_NOTE } from '@shared/utils/approximateUsd';
import {
  passageSearchEstimateDetails,
  passageSearchEstimateLine,
  passageSearchOrganizeEstimateLine,
  passageSearchOrganizeSample,
  passageSearchProgressLine,
  passageSearchRetryLabel
} from '@shared/utils/passageSearchWords';
import {
  passageSearchAnnouncement,
  passageSearchEstimateBlocked,
  passageSearchEstimateOutdated,
  passageSearchProgressShare,
  passageSearchReportNotice,
  passageSearchRunBlocked
} from '@utils/passageSearchPanel';

interface PassageSearchPanelProps {
  vscode: VSCodeAPI;
  passageSearch: UsePassageSearchReturn;
  modelsSettings: UseModelsSettingsReturn;
}

export const PassageSearchPanel: React.FC<PassageSearchPanelProps> = ({ vscode, passageSearch, modelsSettings }) => {
  const { question, scope, organize, plan, run, result, runRefusal, retryOffer, organizeOffer, openRefusal, reportOutcome } = passageSearch;
  const running = run.status === 'running';
  const estimateBlocked = passageSearchEstimateBlocked(passageSearch);
  const runBlocked = passageSearchRunBlocked(passageSearch);
  const announcement = passageSearchAnnouncement(passageSearch);
  const progressShare = passageSearchProgressShare(run);

  const pressEstimate = React.useCallback(() => {
    if (!estimateBlocked) {
      passageSearch.requestEstimate();
    }
  }, [estimateBlocked, passageSearch.requestEstimate]);

  const pressRun = React.useCallback(() => {
    if (!runBlocked) {
      passageSearch.runSearch();
    }
  }, [runBlocked, passageSearch.runSearch]);

  // An estimate names its model, so a new model drops it.
  const pickModel = React.useCallback((modelScope: ModelScope, modelId: string) => {
    passageSearch.dropEstimate();
    modelsSettings.setModelSelection(modelScope, modelId);
  }, [modelsSettings.setModelSelection, passageSearch.dropEstimate]);

  const followModel = React.useCallback(() => {
    passageSearch.dropEstimate();
    modelsSettings.followModelSelection('passageSearch');
  }, [modelsSettings.followModelSelection, passageSearch.dropEstimate]);

  // The model as the host last said it (or as just picked here): Settings and the followed Category model move it too.
  const effectiveModel = modelsSettings.modelSelections.passageSearch;
  const dropEstimateWhenModelMoved = React.useCallback(() => {
    if (passageSearchEstimateOutdated(plan, effectiveModel)) {
      passageSearch.dropEstimate();
    }
  }, [effectiveModel, passageSearch.dropEstimate, plan]);

  React.useEffect(() => {
    dropEstimateWhenModelMoved();
  }, [dropEstimateWhenModelMoved]);

  return (
    <>
      {/* Scope + Path/Pattern well, as Category Search draws it */}
      <ScopeBox
        mode={scope.mode}
        pathText={scope.pathText}
        onModeChange={passageSearch.setScopeMode}
        onPathTextChange={passageSearch.setScopePathText}
        vscode={vscode}
        source={PASSAGE_SEARCH_SOURCE}
        onSourceRequested={passageSearch.expectScopeSource}
        disabled={running}
        pathInputId="pm-passage-search-path-input"
        scopeAriaLabel="Passage search scope"
      />

      {/* The model, standalone above the question well, as Category Search places its own */}
      <div style={{ margin: '16px 0' }}>
        <ModelSelector
          scope="passageSearch"
          options={modelsSettings.modelOptions}
          value={modelsSettings.modelSelections.passageSearch}
          onChange={pickModel}
          onOpenBrowser={() => modelsSettings.requestModelData(true)}
          label="Passage Search Model"
          disabled={running}
          follow={{
            label: modelFollowLabel(
              'passageSearch',
              modelsSettings.modelSelections[MODEL_SCOPE_FOLLOWS.passageSearch],
              [...modelsSettings.categoryModelOptions, ...modelsSettings.modelOptions]
            ),
            description: MODEL_FOLLOW_COPY.passageSearch.description,
            following: modelsSettings.followingModelScopes.includes('passageSearch'),
            onFollow: followModel
          }}
        />
      </div>

      <div className="input-container">
        <label className="block text-sm font-medium mb-2" htmlFor="pm-ps-question">Question</label>
        <span className="text-xs text-gray-500 block mb-1" id="pm-ps-question-hint">
          Describe the moments to find. A model reads the text, so this can be a gesture, a habit or a kind of line, not only a word.
        </span>
        <textarea
          id="pm-ps-question"
          className="w-full"
          rows={3}
          value={question}
          onChange={(event) => passageSearch.setQuestion(event.target.value)}
          placeholder="e.g., Find every time the White Rabbit checks his watch"
          aria-describedby="pm-ps-question-hint"
        />

        <label className="pm-ps-check mt-3">
          <input type="checkbox" checked={organize} onChange={(event) => passageSearch.setOrganize(event.target.checked)} />
          <span>Organize the results (one more call that reads what was found)</span>
        </label>

        <div className="pm-ps-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={pressEstimate}
            aria-disabled={estimateBlocked !== undefined}
            aria-describedby={estimateBlocked ? 'pm-ps-estimate-reason' : undefined}
          >
            Estimate
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={pressRun}
            aria-disabled={runBlocked !== undefined}
            aria-describedby={runBlocked ? 'pm-ps-run-reason' : 'pm-ps-estimate-line'}
          >
            Run
          </button>
          {running && (
            <button type="button" className="btn btn-secondary" onClick={passageSearch.stopSearch} aria-disabled={run.stopping}>
              Stop
            </button>
          )}
        </div>
        {estimateBlocked && <p className="pm-ps-reason" id="pm-ps-estimate-reason">{estimateBlocked}</p>}
        {!estimateBlocked && runBlocked && <p className="pm-ps-reason" id="pm-ps-run-reason">{runBlocked}</p>}
        {estimateBlocked && runBlocked && <span className="pm-ps-sr" id="pm-ps-run-reason">{runBlocked}</span>}

        {plan.status === 'planned' && (
          <div className="pm-ps-estimate">
            <p className="pm-ps-estimate-line" id="pm-ps-estimate-line">{passageSearchEstimateLine(plan.estimate)}</p>
            {passageSearchEstimateDetails(plan.estimate).map((line) => (
              <p className="pm-ps-meta" key={line}>{line}</p>
            ))}
          </div>
        )}
        {plan.status === 'refused' && <p className="pm-ps-refusal">{plan.message}</p>}
        {runRefusal && <p className="pm-ps-refusal">{runRefusal}</p>}
      </div>

      {/* One polite line for assistive technology: progress while running, then the outcome. */}
      <div className="pm-ps-sr" role="status" aria-live="polite">{announcement}</div>

      {/* The words are the live region's above; here they are drawn, centered over the bar. */}
      {running && (
        <PassageSearchProgressBar
          lineAnnounced
          share={progressShare}
          line={run.stopping
            ? 'Stopping…'
            : run.kind === 'organize'
              ? 'Organizing the results…'
              : run.progress ? passageSearchProgressLine(run.progress) : 'Starting the search…'}
        />
      )}

      {result && !running && (
        <div className="result-box">
          {/* The question this result answers: the field above may have moved on. */}
          <p className="pm-ps-asked"><span className="pm-ps-asked-label">Results for:</span> {result.question}</p>
          <div className="result-action-bar">
            <button className="icon-button" onClick={passageSearch.copyReport} title="Copy passage search report" aria-label="Copy passage search report">
              <Icon name="copy" size={14} />
            </button>
            <button className="icon-button" onClick={passageSearch.saveReport} title="Save passage search report" aria-label="Save passage search report">
              <Icon name="save" size={14} />
            </button>
          </div>

          {reportOutcome && (
            <p className={reportOutcome.status === 'refused' ? 'pm-ps-refusal' : 'pm-ps-meta'} role="status">{passageSearchReportNotice(reportOutcome)}</p>
          )}

          {!!result.files.unsearched?.length && (
            <div className="pm-ps-organize">
              {retryOffer.status === 'planned' ? (
                <>
                  <p className="pm-ps-estimate-line">{passageSearchEstimateLine(retryOffer.estimate)}</p>
                  {passageSearchEstimateDetails(retryOffer.estimate).map(line => <p key={line} className="pm-ps-meta">{line}</p>)}
                  <button type="button" className="btn btn-primary" onClick={passageSearch.runRetry}
                    aria-label={passageSearchRetryLabel(result.calls.planned - result.calls.answered, retryOffer.estimate)}>
                    Retry failed reads
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-secondary" disabled={retryOffer.status === 'estimating'}
                  onClick={passageSearch.requestRetryEstimate}
                  aria-label={passageSearchRetryLabel(result.calls.planned - result.calls.answered)}>
                  {retryOffer.status === 'estimating' ? 'Estimating…' : 'Retry failed reads'}
                </button>
              )}
              {retryOffer.status === 'refused' && <p className="pm-ps-refusal" role="status">{retryOffer.message}</p>}
            </div>
          )}

          {result.canOrganize && organize && (
            <div className="pm-ps-organize">
              {organizeOffer.status === 'planned' ? (
                <>
                  <p className="pm-ps-estimate-line">{passageSearchOrganizeEstimateLine(organizeOffer.estimate)}</p>
                  <p className="pm-ps-meta">{THINKING_PRICE_NOTE}</p>
                  {passageSearchOrganizeSample(organizeOffer.estimate.instances) && (
                    <p className="pm-ps-meta">{passageSearchOrganizeSample(organizeOffer.estimate.instances)}</p>
                  )}
                  <button type="button" className="btn btn-primary" onClick={passageSearch.runOrganize}>Organize</button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={organizeOffer.status === 'estimating' ? undefined : passageSearch.requestOrganizeEstimate}
                  aria-disabled={organizeOffer.status === 'estimating'}
                >
                  {organizeOffer.status === 'estimating' ? 'Estimating…' : 'Organize these results'}
                </button>
              )}
              {organizeOffer.status === 'refused' && <p className="pm-ps-refusal">{organizeOffer.message}</p>}
            </div>
          )}

          {openRefusal && <p className="pm-ps-refusal" role="alert">{openRefusal}</p>}
          <PassageSearchResult result={result} onOpen={passageSearch.openInstance} />
        </div>
      )}

      {!result && !running && plan.status === 'none' && !runRefusal && (
        <div className="placeholder-content text-gray-500">
          No results yet. Choose a scope, ask a question, then Estimate and Run.
        </div>
      )}
    </>
  );
};
