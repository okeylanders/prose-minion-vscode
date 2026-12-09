import * as React from 'react';
import { MODEL_SERVICE_TIERS, usesModelReasoningPreference, type ModelRunPreferences, type ModelScope, type ModelServiceTier } from '@messages';
import { useModelRunPreferences } from '@hooks/domain/useModelRunPreferences';
import { MODEL_RUN_SCOPE_LABEL, MODEL_SERVICE_TIER_LABEL, modelReasoningLabel } from './modelRunCopy';

interface Segment<T extends string> {
  value: T;
  name: string;
  accessibleName?: string;
  note?: string;
  disabled?: boolean;
}

interface ModelRunSegmentsProps<T extends string> {
  label: string;
  options: readonly Segment<T>[];
  selected?: T;
  onSelect: (value: T) => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
function ModelRunSegments<T extends string>({ label, options, selected, onSelect }: ModelRunSegmentsProps<T>) {
  const group = React.useId();
  const keySelect = (event: React.KeyboardEvent<HTMLInputElement>, current: T) => {
    const enabled = options.filter(option => !option.disabled);
    const index = enabled.findIndex(option => option.value === current);
    const last = enabled.length - 1;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return;
    }
    const move = {
      /* eslint-disable @typescript-eslint/naming-convention -- DOM key names. */
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last
      /* eslint-enable @typescript-eslint/naming-convention */
    }[event.key];
    const next = move === undefined ? undefined : enabled[move];
    if (!next) {
      return;
    }
    event.preventDefault();
    document.getElementById(`${group}-${next.value}`)?.focus();
    if (next.value !== selected) {
      onSelect(next.value);
    }
  };

  return (
    <div className="mb-seg" role="radiogroup" aria-label={label}>
      {options.map(option => (
        <label className="mb-seg-opt" key={option.value} data-disabled={option.disabled || undefined}>
          <input
            type="radio"
            id={`${group}-${option.value}`}
            name={group}
            value={option.value}
            checked={selected === option.value}
            disabled={option.disabled}
            aria-disabled={option.disabled || undefined}
            aria-label={option.accessibleName ?? option.name}
            onChange={() => onSelect(option.value)}
            onKeyDown={event => keySelect(event, option.value)}
          />
          <span>{option.name}{option.note && <small>{option.note}</small>}</span>
        </label>
      ))}
    </div>
  );
}

function tierSegment(value: ModelServiceTier, offered: boolean, percent: number | undefined): Segment<ModelServiceTier> {
  const name = MODEL_SERVICE_TIER_LABEL[value];
  if (!offered) {
    return { value, name, note: 'not offered', accessibleName: `${name}, not offered for this model`, disabled: true };
  }
  if (!percent || !Number.isFinite(percent)) {
    return { value, name };
  }
  const magnitude = Math.abs(percent).toLocaleString(undefined, { maximumFractionDigits: 1 });
  return {
    value,
    name,
    note: `${percent < 0 ? '−' : '+'}${magnitude}%`,
    accessibleName: `${name}, ${magnitude}% ${percent < 0 ? 'less' : 'more'}`
  };
}

/** A caller with its own run settings supplies both the checked values and their writer. */
export interface ModelBrowserRunControls {
  label: string;
  preferences: ModelRunPreferences;
  onChange: (preferences: ModelRunPreferences) => void;
}

interface ModelBrowserOptionsProps {
  runControls?: ModelBrowserRunControls;
  scope: ModelScope;
  modelId: string;
  modelLabel: string;
  changedTier: boolean;
  onTierChanged: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export const ModelBrowserOptions: React.FC<ModelBrowserOptionsProps> = ({
  scope, modelId, modelLabel, changedTier, onTierChanged, runControls
}) => {
  const saved = useModelRunPreferences(scope, modelId);
  const { result, retry } = saved;
  const effective = runControls?.preferences ?? saved.effective;
  const choose = runControls?.onChange ?? saved.choose;
  const scopeName = runControls?.label ?? MODEL_RUN_SCOPE_LABEL[scope];
  const change = saved.change;
  const controlsReasoning = usesModelReasoningPreference(scope);
  const controlledTier = runControls?.preferences.serviceTier;
  const previousTier = React.useRef(controlledTier);
  const tierChange = change?.serviceTier;
  React.useEffect(() => {
    if (tierChange || (controlledTier && controlledTier !== previousTier.current)) {
      onTierChanged();
    }
    previousTier.current = controlledTier;
  }, [onTierChanged, tierChange, controlledTier]);
  const cacheChangeNote = scope === 'assistant' && result?.hasWorkshopConversation && changedTier;

  const capabilities = result?.status === 'ready' ? result.capabilities : undefined;
  const savedTier = runControls ? undefined : result?.preferences.serviceTier;
  const changed = [
    change?.serviceTier && `Speed and price: ${MODEL_SERVICE_TIER_LABEL[change.serviceTier]}, for ${scopeName}.`,
    change?.reasoningEffort && `Reasoning: ${modelReasoningLabel(change.reasoningEffort)}, for ${scopeName}.`
  ].filter(Boolean).join(' ');

  return (
    <div className="mb-choice" role="group" aria-label={`Options for ${modelLabel}`} aria-busy={!result || undefined}>
      <div className="mb-choice-head">
        <h2 className="pm-eyebrow mb-choice-model">Settings for {modelLabel}</h2>
        <span className="mb-choice-scope">For {scopeName}</span>
      </div>
      {!result ? <p className="mb-choice-quiet">Checking what this model offers…</p>
        : !capabilities ? (
          <div className="mb-choice-quiet">
            Couldn't check what this model offers. It uses {effective?.serviceTier === undefined ? 'automatic routing' : 'Standard'}.
            <button type="button" onClick={retry}>Try again</button>
          </div>
        ) : (
          <>
            <div className="mb-choice-row">
              <span className="mb-choice-label">Speed &amp; price</span>
              <ModelRunSegments label="Speed and price" selected={effective?.serviceTier}
                options={MODEL_SERVICE_TIERS.map(tier => tierSegment(tier, capabilities.tiers.includes(tier), capabilities.percentChange[tier]))}
                onSelect={serviceTier => choose({ serviceTier })} />
              {effective?.serviceTier === undefined && <p className="mb-choice-note">Automatic routing is active until you choose a speed.</p>}
              {capabilities.reducedPrecisionEconomy && (
                <p className="mb-choice-note">Economy isn't offered for open-weight models yet: their discounted hosts run reduced-precision builds.</p>
              )}
              {savedTier && savedTier !== 'standard' && !capabilities.tiers.includes(savedTier) && (
                <p className="mb-choice-note">{MODEL_SERVICE_TIER_LABEL[savedTier]} is no longer offered for this model. It runs at Standard.</p>
              )}
              {cacheChangeNote && (
                <p className="mb-choice-note is-change">A new speed starts a new cache. In an open room, the next turn reads at full price once.</p>
              )}
            </div>
            <div className="mb-choice-row">
              <span className="mb-choice-label">Reasoning</span>
              {!controlsReasoning ? (
                <p className="mb-choice-note">This tool manages reasoning for each pass or task.</p>
              ) : capabilities.reasoningEfforts.length ? (
                <ModelRunSegments label="Reasoning" selected={effective?.reasoningEffort}
                  options={capabilities.reasoningEfforts.map(value => ({ value, name: modelReasoningLabel(value) }))}
                  onSelect={reasoningEffort => choose({ reasoningEffort })} />
              ) : <span className="mb-choice-quiet">
                {capabilities.supportsReasoning === false ? "This model doesn't reason." : 'Uses the model’s default reasoning.'}
              </span>}
            </div>
          </>
        )}
      <span className="mb-choice-announcement" role="status">{changed}</span>
    </div>
  );
};
