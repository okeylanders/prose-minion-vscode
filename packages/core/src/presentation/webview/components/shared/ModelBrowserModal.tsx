import * as React from 'react';
import { ModelOption, ModelParameterConfidence, ModelScope } from '@shared/types';
import { Icon } from '@components/shared/Icon';
import { useOverlayDismiss } from '@hooks/useOverlayDismiss';
import { ModelBrowserOptions, type ModelBrowserRunControls } from './ModelBrowserOptions';

type ModelBrowserPivot = 'provider' | 'family' | 'release-date';

const RELEASE_DATE_UNAVAILABLE = 'Release date unavailable';

/**
 * A following scope's first card (Lightbox Slice 4L): no model of its own,
 * the model of the scope it follows instead. Checked while it follows.
 */
export interface ModelBrowserFollow {
  /** The choice with the followed model's name: "Same as Workshop (the Workshop's model)". */
  label: string;
  description: string;
  following: boolean;
  onFollow: () => void;
}

interface ModelBrowserModalProps {
  open: boolean;
  scope: ModelScope;
  options: ModelOption[];
  value?: string;
  label: string;
  onClose: () => void;
  onSelect: (scope: ModelScope, modelId: string) => void;
  follow?: ModelBrowserFollow;
  notice?: string;
  runControls?: ModelBrowserRunControls;
}

const PROVIDER_LABELS: Record<string, string> = {
  'aion-labs': 'Aion Labs',
  'anthropic': 'Anthropic',
  'arcee-ai': 'Arcee',
  'deepcogito': 'DeepCogito',
  'deepseek': 'DeepSeek',
  'google': 'Google',
  'inclusionai': 'InclusionAI',
  'mistralai': 'Mistral',
  'moonshotai': 'Moonshot',
  'nousresearch': 'Nous Research',
  'openai': 'OpenAI',
  'qwen': 'Qwen',
  'sakana': 'Sakana',
  'sao10k': 'Sao10K',
  'stepfun': 'StepFun',
  'thedrummer': 'TheDrummer',
  'x-ai': 'xAI',
  'z-ai': 'Z.AI',
};

const getProviderId = (model: ModelOption): string => model.provider ?? model.id.split('/')[0] ?? 'custom';

const getProviderLabel = (provider: string): string => {
  return PROVIDER_LABELS[provider] ?? provider;
};

const getGroupLabel = (model: ModelOption, pivot: ModelBrowserPivot): string => {
  if (pivot === 'family') {
    return model.family ?? 'Other';
  }
  if (pivot === 'release-date') {
    return formatReleaseMonth(model.releaseDate) ?? RELEASE_DATE_UNAVAILABLE;
  }
  return getProviderLabel(getProviderId(model));
};

const formatReleaseDate = (releaseDate?: string): string | undefined => {
  if (!releaseDate) {
    return undefined;
  }
  const date = new Date(`${releaseDate}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
};

const formatReleaseMonth = (releaseDate?: string): string | undefined => {
  if (!releaseDate) {
    return undefined;
  }
  const date = new Date(`${releaseDate}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date);
};

const formatPrice = (price?: string): string => {
  const value = Number(price);
  if (!Number.isFinite(value)) {
    return '-';
  }

  const perMillion = value * 1_000_000;
  if (perMillion >= 10) {
    return `$${Math.round(perMillion).toLocaleString()}`;
  }
  if (perMillion >= 1) {
    return `$${perMillion.toFixed(2).replace(/\.00$/, '')}`;
  }
  return `$${perMillion.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}`;
};

const formatContext = (contextLength?: number): string | undefined => {
  if (!contextLength || !Number.isFinite(contextLength)) {
    return undefined;
  }

  if (contextLength >= 1_000_000) {
    const millions = contextLength / 1_000_000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}M ctx`;
  }

  if (contextLength >= 1_000) {
    return `${Math.round(contextLength / 1_000)}K ctx`;
  }

  return `${contextLength.toLocaleString()} ctx`;
};

const getParameterCountTitle = (confidence: ModelParameterConfidence): string => {
  switch (confidence) {
    case 'published':
      return 'Parameter count published by the provider or model author';
    case 'estimated':
      return 'Approximate total from public model-weight metadata';
    case 'not-applicable':
      return 'This routed system does not have one meaningful parameter count';
    default:
      return 'The provider has not published a parameter count';
  }
};

const normalize = (value: string | undefined): string => value?.toLowerCase() ?? '';

const modelMatchesSearch = (model: ModelOption, query: string): boolean => {
  if (!query) {
    return true;
  }

  const haystack = [
    model.id,
    model.label,
    model.description,
    model.family,
    model.parameterCount?.label,
    getProviderLabel(getProviderId(model)),
    getProviderId(model),
  ].map(normalize).join(' ');

  return haystack.includes(query);
};

const sortModels = (a: ModelOption, b: ModelOption): number => {
  const dateCompare = (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '');
  if (dateCompare !== 0) {
    return dateCompare;
  }
  return a.label.localeCompare(b.label);
};

export const ModelBrowserModal: React.FC<ModelBrowserModalProps> = ({
  open,
  scope,
  options,
  value,
  label,
  onClose,
  onSelect,
  follow,
  notice,
  runControls,
}) => {
  const noticeId = React.useId();
  const [query, setQuery] = React.useState('');
  const [pivot, setPivot] = React.useState<ModelBrowserPivot>('provider');
  const [activeGroup, setActiveGroup] = React.useState('All');
  const [picked, setPicked] = React.useState<{ previous?: string; modelId: string }>();
  const localModelId = picked && picked.previous === value ? picked.modelId : undefined;
  const selectedId = localModelId ?? value;
  const following = follow?.following === true && localModelId === undefined;
  const [changedTier, setChangedTier] = React.useState(false);
  const noteTierChange = React.useCallback(() => setChangedTier(true), []);
  React.useEffect(() => {
    if (!open) {
      setChangedTier(false);
    }
  }, [open]);
  React.useEffect(() => {
    setPicked(undefined);
  }, [open, value]);
  /* The shared overlay stack (PR #150 F-07): Escape closes this browser only
     when it is on top, a handed-over seed sees it as open, and focus returns
     to whatever opened it, in the sidebar, the Workshop header or a sheet. */
  const closeButtonRef = useOverlayDismiss({ open, onClose });

  React.useEffect(() => {
    setActiveGroup('All');
  }, [pivot]);

  if (!open) {
    return null;
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredModels = options
    .filter(model => modelMatchesSearch(model, normalizedQuery))
    .sort(sortModels);

  const groups = Array.from(new Set(filteredModels.map(model => getGroupLabel(model, pivot))));
  if (pivot !== 'release-date') {
    groups.sort((a, b) => a.localeCompare(b));
  }

  const groupCounts = new Map<string, number>();
  filteredModels.forEach(model => {
    const group = getGroupLabel(model, pivot);
    groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
  });

  // If a search (or pivot switch) leaves the selected group with no matches, fall
  // back to showing every group rather than rendering a misleading "no models" empty
  // state while matches sit one chip over. Derived during render — no flash, no setState.
  const effectiveActiveGroup = activeGroup === 'All' || groups.includes(activeGroup) ? activeGroup : 'All';
  const visibleGroups = effectiveActiveGroup === 'All' ? groups : groups.filter(group => group === effectiveActiveGroup);

  const selectModel = (modelId: string) => {
    // A caller that owns a session confirms the selected card and its controls together.
    if (!runControls) {
      setPicked({ previous: value, modelId });
    }
    onSelect(scope, modelId);
  };

  const chooseFollow = () => {
    setPicked(undefined);
    follow?.onFollow();
  };

  const modelLabel = options.find(option => option.id === selectedId)?.label ?? selectedId;

  return (
    <div className="tm-backdrop mb-backdrop" role="dialog" aria-modal="true" aria-label={`${label} browser`} aria-describedby={notice ? noticeId : undefined} onClick={onClose}>
      <div className="tm mb" onClick={(event) => event.stopPropagation()}>
        <div className="tm-head mb-head">
          <div>
            <div className="pm-eyebrow">{label}</div>
            <div className="tm-title">Choose a Model</div>
            <div className="tm-subtitle">Live OpenRouter pricing and context, with curated parameter disclosures.</div>
          </div>
          <button ref={closeButtonRef} type="button" className="btn ghost tm-close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </div>

        {notice && <p id={noticeId} className="tm-subtitle mb-room-notice">{notice}</p>}

        <label className="mb-search" aria-label="Search models">
          <Icon name="search" size={15} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search models, providers, families, sizes..."
          />
        </label>

        <div className="mb-pivots" role="tablist" aria-label="Model grouping">
          <button
            type="button"
            role="tab"
            aria-selected={pivot === 'provider'}
            className={`mb-pivot ${pivot === 'provider' ? 'active' : ''}`}
            onClick={() => setPivot('provider')}
          >
            By Provider
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pivot === 'family'}
            className={`mb-pivot ${pivot === 'family' ? 'active' : ''}`}
            onClick={() => setPivot('family')}
          >
            By Family
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pivot === 'release-date'}
            className={`mb-pivot ${pivot === 'release-date' ? 'active' : ''}`}
            onClick={() => setPivot('release-date')}
          >
            By Release Date
          </button>
        </div>

        <div className="mb-chips" aria-label="Model groups">
          <button
            type="button"
            className={`mb-chip ${effectiveActiveGroup === 'All' ? 'active' : ''}`}
            onClick={() => setActiveGroup('All')}
          >
            All <span>{filteredModels.length}</span>
          </button>
          {groups.map(group => (
            <button
              type="button"
              key={group}
              className={`mb-chip ${effectiveActiveGroup === group ? 'active' : ''}`}
              onClick={() => setActiveGroup(group)}
            >
              {group} <span>{groupCounts.get(group) ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="mb-list">
          {follow && (
            <div className="mb-grid mb-follow">
              <button
                type="button"
                className={`tm-card mb-card ${following ? 'selected' : ''}`}
                aria-pressed={following}
                onClick={chooseFollow}
              >
                {following && (
                  <span className="mb-selected" aria-hidden="true">
                    <Icon name="check" size={13} />
                  </span>
                )}
                <span className="mb-card-head">
                  <span className="tm-n">{follow.label}</span>
                </span>
                <span className="tm-d mb-desc">{follow.description}</span>
              </button>
            </div>
          )}
          {visibleGroups.length === 0 && (
            <div className="mb-empty">No models match that search.</div>
          )}
          {visibleGroups.map(group => {
            const models = filteredModels.filter(model => getGroupLabel(model, pivot) === group);
            return (
              <React.Fragment key={group}>
                <div className="pm-rule-row mb-rule">
                  <span className="pm-eyebrow">{group}</span>
                  <span className="mb-count">{models.length}</span>
                  <hr />
                </div>
                <div className="mb-grid">
                  {models.map(model => {
                    const selected = !following && model.id === selectedId;
                    const context = formatContext(model.contextLength);
                    const releaseDate = formatReleaseDate(model.releaseDate);
                    const parameterCount = model.parameterCount ?? {
                      label: 'params undisclosed',
                      confidence: 'undisclosed' as const
                    };
                    return (
                      <button
                        type="button"
                        key={model.id}
                        className={`tm-card mb-card ${selected ? 'selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => selectModel(model.id)}
                      >
                        {selected && (
                          <span className="mb-selected" aria-hidden="true">
                            <Icon name="check" size={13} />
                          </span>
                        )}
                        <span className="mb-card-head">
                          <span className="tm-n">{model.label}</span>
                          <span className={`mb-price ${model.pricingAvailable ? '' : 'unavailable'}`}>
                            {model.pricingAvailable && model.pricing ? (
                              <>
                                <strong>{formatPrice(model.pricing.prompt)}</strong>
                                <span>/</span>
                                <strong>{formatPrice(model.pricing.completion)}</strong>
                                <em>{model.pricingBasis === 'standard' ? 'Standard' : 'Catalog'} / 1M</em>
                              </>
                            ) : (
                              <>
                                <strong>-</strong>
                                <span>/</span>
                                <strong>-</strong>
                                <em>pricing unavailable</em>
                              </>
                            )}
                          </span>
                        </span>
                        <span className="mb-badges">
                          {model.family && <span className="mb-badge">{model.family}</span>}
                          {releaseDate && <span className="mb-badge">{releaseDate}</span>}
                          {context && <span className="mb-badge accent">{context}</span>}
                          {/* Which models can take an image on a Workshop message (ADR 2026-12-09 D9; design C15). */}
                          {model.seesImages && <span className="mb-badge">sees images</span>}
                          <span
                            className={`mb-badge parameter ${parameterCount.confidence}`}
                            title={getParameterCountTitle(parameterCount.confidence)}
                          >
                            {parameterCount.label}
                          </span>
                          {model.knowledgeCutoff && <span className="mb-badge">cutoff {model.knowledgeCutoff}</span>}
                          {model.expirationDate && <span className="mb-badge warn">expires {model.expirationDate}</span>}
                        </span>
                        <span className="tm-d mb-desc">{model.description ?? model.id}</span>
                      </button>
                    );
                  })}
                </div>
              </React.Fragment>
            );
          })}
        </div>

        {selectedId && modelLabel && (
          <ModelBrowserOptions
            key={`${scope}:${selectedId}`}
            scope={scope}
            modelId={selectedId}
            modelLabel={modelLabel}
            runControls={runControls}
            changedTier={changedTier}
            onTierChanged={noteTierChange}
          />
        )}
        <div className="mb-foot">
          <span className="mb-live-dot" />
          <span>OpenRouter</span>
          <span>{options.length} models</span>
          <span>prices per 1M tokens (input / output)</span>
          <button type="button" className="mb-choice-done" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
