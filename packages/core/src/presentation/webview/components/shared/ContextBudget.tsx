import * as React from 'react';
import {
  ContextBreakdown,
  ContextBudgetSnapshot,
  ContextSourceEntry,
  ContextSourceKind,
  ContextSourceOrigin,
  ModelOption
} from '@shared/types';
import {
  contextBudgetView,
  formatCompactTokens,
  participantIdentityColorIndex
} from '@utils/contextBudget';
import { partitionContextSources } from '@utils/workshop/contextSources';
import { modelOptionLabel } from '@utils/modelOptionLabel';
import { ContextBreakdownSummary } from '@components/shared/ContextBreakdownSummary';
import { WINDOW_TOKEN_USAGE_LABEL } from '@components/shared/windowTokenUsage';

interface ContextBudgetProps {
  /** Canonical persona id or a namespaced non-persona participant key. */
  participantIdentity: string;
  participantLabel: string;
  /** Scope copy lives elsewhere; false renders only the participant's name. */
  showsContextSuffix?: boolean;
  snapshot?: ContextBudgetSnapshot;
  modelOptions: readonly ModelOption[];
  cumulativeProcessedTokens: number;
  /** The active participant's context-source manifest (Sprint 12 Phase 7). */
  sources?: readonly ContextSourceEntry[];
  /** The participant's context by part (ADR 2026-11-18); absent for a tool sidecar. */
  breakdown?: ContextBreakdown;
  /** Host persona label for origin attribution ("Requested by Jill"). */
  requesterLabel?: string;
}

/** The parenthetical kind label (Phase 7): what each row IS. */
const kindLabel = (kind: ContextSourceKind): string => ({
  pin: 'pinned excerpt',
  attachment: 'standing context',
  'message-attachment': 'message attachment',
  resource: 'project resource',
  'tool-evidence': 'tool report',
  dictionary: 'dictionary',
  transcript: 'past session',
  memory: 'project note',
  history: 'file history'
})[kind];

const originLabel = (origin: ContextSourceOrigin, requesterLabel?: string): string => ({
  writer: 'added by you',
  host: `requested by ${requesterLabel ?? 'the host'}`,
  tool: 'fetched by the tool'
})[origin];

const formatSizeChars = (sizeChars: number): string =>
  sizeChars < 1000 ? `${sizeChars} chars` : `${(sizeChars / 1000).toFixed(1)}k chars`;

/** Measured cost when the engine attributed a round; honest size estimate otherwise. */
const sourceCost = (entry: ContextSourceEntry): string =>
  entry.promptTokensDelta !== undefined
    ? `${formatCompactTokens(entry.promptTokensDelta)} tokens${entry.isEstimate ? ' est.' : ''}`
    : `~${formatSizeChars(entry.sizeChars)}`;

/**
 * Writer material, then read-in material: the same partition the rail's Read
 * in block reads (ADR 2026-11-03 D2), so the two never disagree about a row.
 */
const orderedSources = (sources: readonly ContextSourceEntry[]): ContextSourceEntry[] => {
  const { writerMaterial, readIn } = partitionContextSources(sources);
  return [...writerMaterial, ...readIn];
};

const InContextSources: React.FC<{
  sources: readonly ContextSourceEntry[];
  requesterLabel?: string;
}> = ({ sources, requesterLabel }) => (
  <div className="pm-context-sources">
    <div className="pm-context-sources-head">In context</div>
    <ul className="pm-context-sources-list" aria-label="Material in this participant's context">
      {orderedSources(sources).map((entry, index) => (
        <li
          key={`${entry.kind}-${entry.label}-${entry.excerptVersion ?? index}`}
          className={`pm-context-source${entry.stale ? ' pm-context-source-stale' : ''}`}
        >
          <span className="pm-context-source-label" title={entry.configuredResource?.path ?? entry.label}>
            {entry.label}
            {entry.excerptVersion !== undefined ? ` · v${entry.excerptVersion}` : ''}
            {entry.stale ? <span className="pm-context-source-stale-tag">STALE</span> : null}
          </span>
          <span className="pm-context-source-meta">
            {sourceCost(entry)} · ({kindLabel(entry.kind)}) · {originLabel(entry.origin, requesterLabel)}
          </span>
        </li>
      ))}
    </ul>
  </div>
);

const compressionLabel = (value: ContextBudgetSnapshot['contextCompression']): string => ({
  applied: 'Applied',
  'not-applied': 'Not applied',
  unknown: 'Unknown'
})[value];

/** Applied compression is worth an amber glance; its absence is calm green. */
const compressionValueClass = (value: ContextBudgetSnapshot['contextCompression']): string => ({
  applied: 'pm-ctx-warn',
  'not-applied': 'pm-ctx-ok',
  unknown: 'pm-ctx-dim'
})[value];

const Chevron: React.FC = () => (
  <span className="pm-context-budget-chev" aria-hidden="true">
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
      <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
);

const IdentityDot: React.FC<{ identity: string }> = ({ identity }) => (
  <span
    className={`pm-context-budget-dot pm-context-budget-dot-${participantIdentityColorIndex(identity)}`}
    aria-hidden="true"
  />
);

const ParticipantLabel: React.FC<{
  participantLabel: string;
  showsContextSuffix: boolean;
}> = ({ participantLabel, showsContextSuffix }) => (
  <span className="pm-context-budget-name">
    <b>{participantLabel}</b>
    {showsContextSuffix ? <>&nbsp;context</> : null}
  </span>
);

export const ContextBudget: React.FC<ContextBudgetProps> = ({
  participantIdentity,
  participantLabel,
  showsContextSuffix = true,
  snapshot,
  modelOptions,
  cumulativeProcessedTokens,
  sources,
  breakdown,
  requesterLabel
}) => {
  const accessibleLabel = showsContextSuffix
    ? `${participantLabel} context`
    : participantLabel;
  if (!snapshot && breakdown) {
    // No total for this history, but the parts the host measured still open (PR #285 F-01).
    return (
      <details className="pm-context-budget pm-context-budget-empty">
        <summary className="pm-context-budget-row" aria-label={`${accessibleLabel}: total not measured yet; parts measured so far`}>
          <IdentityDot identity={participantIdentity} />
          <ParticipantLabel participantLabel={participantLabel} showsContextSuffix={showsContextSuffix} />
          <span className="pm-context-budget-track" />
          <span className="pm-context-budget-nums">Total not measured yet — parts so far</span>
          <Chevron />
        </summary>
        <div className="pm-context-budget-body" tabIndex={0} role="region" aria-label="Context details">
          <ContextBreakdownSummary breakdown={breakdown} />
          {sources && sources.length > 0 && <InContextSources sources={sources} requesterLabel={requesterLabel} />}
        </div>
      </details>
    );
  }
  if (!snapshot) {
    return (
      <div className="pm-context-budget pm-context-budget-empty" role="status" aria-label={`${accessibleLabel}: not measured yet`}>
        <div className="pm-context-budget-row">
          <IdentityDot identity={participantIdentity} />
          <ParticipantLabel
            participantLabel={participantLabel}
            showsContextSuffix={showsContextSuffix}
          />
          <span className="pm-context-budget-track" />
          <span className="pm-context-budget-nums">Not measured yet — updates after the first reply</span>
        </div>
      </div>
    );
  }

  const model = modelOptions.find(option => option.id === snapshot.modelId);
  const view = contextBudgetView(snapshot, model);
  const percent = view.utilizationPercent;
  const primary = view.usableInputTokens === undefined
    ? `Context ${formatCompactTokens(snapshot.contextTokens)} · Window unavailable`
    : `Context ${formatCompactTokens(snapshot.contextTokens)} / ${formatCompactTokens(view.usableInputTokens)} · ${percent}%`;
  const accessible = `${accessibleLabel}. ${primary}. ${snapshot.callsThisTurn} calls this turn, ` +
    `${snapshot.turnProcessedTokens.toLocaleString()} tokens processed. Compression ${compressionLabel(snapshot.contextCompression)}.`;

  return (
    <details className={`pm-context-budget pm-context-budget-${view.tone}`}>
      <summary
        className="pm-context-budget-row"
        aria-label={accessible}
        title="Retained context after the last committed reply — click for details"
      >
        <IdentityDot identity={participantIdentity} />
        <ParticipantLabel
          participantLabel={participantLabel}
          showsContextSuffix={showsContextSuffix}
        />
        <span className="pm-context-budget-track">
          {percent !== undefined && (
            <span
              className="pm-context-budget-fill"
              style={{ width: `${Math.min(100, Math.max(percent, 1.5))}%` }}
            />
          )}
        </span>
        {view.usableInputTokens === undefined ? (
          <span className="pm-context-budget-nums">
            <b>{formatCompactTokens(snapshot.contextTokens)}</b> · Window unavailable
          </span>
        ) : (
          <>
            <span className="pm-context-budget-nums">
              <b>{formatCompactTokens(snapshot.contextTokens)}</b> / {formatCompactTokens(view.usableInputTokens)}
            </span>
            <span className="pm-context-budget-pct">{percent}%</span>
          </>
        )}
        <Chevron />
      </summary>
      <div className="pm-context-budget-body" tabIndex={0} role="region" aria-label="Context details">
        <dl className="pm-context-budget-details">
          <div><dt>Measured model</dt><dd>{modelOptionLabel(modelOptions, snapshot.modelId)}</dd></div>
          <div>
            <dt>Model window</dt>
            <dd>{view.usableInputTokens === undefined ? 'Unavailable' : model?.contextLength?.toLocaleString()}</dd>
          </div>
          <div><dt>Usable input</dt><dd>{view.usableInputTokens?.toLocaleString() ?? 'Unavailable'}</dd></div>
          <div><dt>Output reserved</dt><dd>{snapshot.requestedMaxOutputTokens.toLocaleString()}</dd></div>
          <div><dt>Current context</dt><dd>{snapshot.contextTokens.toLocaleString()}</dd></div>
          <div><dt>Last request prompt</dt><dd>{snapshot.promptTokens.toLocaleString()}</dd></div>
          <div><dt>Last response</dt><dd>{snapshot.completionTokens.toLocaleString()}</dd></div>
          <div><dt>Peak this turn</dt><dd>{snapshot.peakPromptTokensThisTurn.toLocaleString()}</dd></div>
          <div>
            <dt>This turn</dt>
            <dd>{snapshot.callsThisTurn} {snapshot.callsThisTurn === 1 ? 'call' : 'calls'} · {snapshot.turnProcessedTokens.toLocaleString()} processed</dd>
          </div>
          <div><dt>{WINDOW_TOKEN_USAGE_LABEL} (this window)</dt><dd>{cumulativeProcessedTokens.toLocaleString()}</dd></div>
          <div>
            <dt>Compression</dt>
            <dd className={compressionValueClass(snapshot.contextCompression)}>{compressionLabel(snapshot.contextCompression)}</dd>
          </div>
        </dl>
        {breakdown ? <ContextBreakdownSummary breakdown={breakdown} contextTokens={snapshot.contextTokens} /> : null}
        {sources && sources.length > 0 && (
          <InContextSources sources={sources} requesterLabel={requesterLabel} />
        )}
        <div className="pm-context-budget-foot">
          Context measured on <b>{participantLabel}</b>&rsquo;s last committed reply. Each participant keeps
          its own conversation; switching targets never resets it.
        </div>
      </div>
    </details>
  );
};
