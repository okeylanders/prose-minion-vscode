import * as React from 'react';
import type { WorkshopEffectiveModel, WorkshopSetModelPinMessage, WorkshopUnpinMode } from '@messages';
import { FullTabModelChip, type FullTabModelChipProps } from '@components/fulltab/FullTabHeaderStatus';
import { Icon } from '@components/shared/Icon';
import { MODEL_SERVICE_TIER_LABEL, modelReasoningLabel } from '@components/shared/modelRunCopy';
import { WorkshopConfirmDialog } from './WorkshopConfirmDialog';

interface WorkshopModelPinProps {
  models: FullTabModelChipProps['models'];
  model?: WorkshopEffectiveModel;
  roomRevision: number;
  disabledReason?: string;
  announcement: string;
  pinRef: React.Ref<HTMLButtonElement>;
  onSetPinned: (pinned: boolean, unpinMode?: WorkshopUnpinMode, pick?: WorkshopSetModelPinMessage['payload']['pick']) => void;
}

function unpinChoice(model: WorkshopEffectiveModel) {
  const tier = model.serviceTier ?? 'standard';
  const settingTier = model.settingServiceTier ?? 'standard';
  const tierLabel = MODEL_SERVICE_TIER_LABEL[tier];
  const settingTierLabel = MODEL_SERVICE_TIER_LABEL[settingTier];
  const reasoning = model.reasoningEffort ? `${modelReasoningLabel(model.reasoningEffort)} reasoning` : undefined;
  const settingReasoning = model.settingReasoningEffort
    ? `${modelReasoningLabel(model.settingReasoningEffort)} reasoning` : undefined;
  const modelChanged = model.modelId !== model.settingModelId;
  const tierChanged = tier !== settingTier;
  const reasoningChanged = reasoning !== settingReasoning;
  const settingChanges = [
    tierChanged ? settingTierLabel : undefined,
    reasoningChanged ? settingReasoning ?? 'Default reasoning' : undefined
  ].filter(Boolean);
  const settingChoice = [settingTierLabel, settingReasoning].filter(Boolean).join(' at ');
  const currentChoice = [tierLabel, reasoning].filter(Boolean).join(' at ');
  const next = modelChanged ? model.settingLabel : settingChoice;
  const previous = modelChanged ? model.label : currentChoice;
  const cacheChange = modelChanged ? ' A new model starts a new provider cache.'
    : tierChanged ? ' A new speed starts a new provider cache.' : '';
  return {
    tier,
    tierLabel,
    reasoning,
    changed: modelChanged || tierChanged || reasoningChanged,
    settingNote: modelChanged ? model.settingLabel : settingChanges.join(' · '),
    settingDescription: modelChanged ? model.settingLabel : settingChanges.join(', '),
    confirmation: `The next reply will use ${next}, the Workshop model setting, instead of ${previous}.${cacheChange}`
  };
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopModelPin: React.FC<WorkshopModelPinProps> = ({
  models, model, roomRevision, disabledReason, announcement, pinRef, onSetPinned
}) => {
  const [confirmation, setConfirmation] = React.useState<string>();
  const reasonId = React.useId();
  const choice = model && unpinChoice(model);
  const unavailable = model?.pinned === true && model.available === false;
  const settingDiffers = model?.pinned === true && choice?.changed;
  const confirmationKey = model && JSON.stringify([
    roomRevision, model.modelId, model.settingModelId,
    choice?.tier, model.reasoningEffort, model.settingServiceTier ?? 'standard', model.settingReasoningEffort
  ]);
  const canConfirm = confirmation !== undefined && confirmation === confirmationKey
    && settingDiffers === true && !unavailable && !disabledReason;
  React.useEffect(() => {
    if (confirmation && !canConfirm) {
      setConfirmation(undefined);
    }
  }, [canConfirm, confirmation]);

  const effectiveOptions = choice ? [choice.tierLabel, choice.reasoning].filter(Boolean).join(', ') : undefined;
  let chipDetail = effectiveOptions ? `, ${effectiveOptions}` : '';
  if (model?.pinned) {
    chipDetail += ', pinned to this session';
    if (unavailable) {
      chipDetail += ', no longer available';
    } else if (settingDiffers) {
      chipDetail += `. Workshop setting: ${choice?.settingDescription}`;
    }
  }

  const targetName = model ? `${model.label}, ${effectiveOptions}` : 'the current Workshop model';
  const pinLabel = model?.pinned ? `Pinned to ${targetName}. Unpin this session` : `Pin this session to ${targetName}`;
  const pinTitle = model?.pinned
    ? `This session stays on ${targetName}. Press to unpin and follow the Workshop model setting.`
    : `${pinLabel}. It stays on this model when the Workshop model setting changes.`;
  const toggle = () => {
    if (!model || disabledReason) {
      return;
    }
    if (settingDiffers && !unavailable) {
      setConfirmation(confirmationKey);
    } else {
      onSetPinned(!model.pinned, unavailable ? 'unavailable' : undefined);
    }
  };
  const closeConfirmation = () => setConfirmation(undefined);
  const acceptConfirmation = () => {
    closeConfirmation();
    if (canConfirm) {
      onSetPinned(false, 'confirmed');
    }
  };

  return (
    <div className={`pm-ws-model-pin-group${model?.pinned ? ' pm-ws-model-pinned' : ''}${unavailable ? ' pm-ws-model-gone' : ''}`}>
      <div className="pm-ws-model-pin-row">
        <FullTabModelChip key={`${roomRevision}:${model?.pinned === true}`} models={models} selectorOverrides={model && {
          value: model.modelId,
          trigger: {
            modelLabel: model.label,
            detail: chipDetail,
            leadingIcon: unavailable ? <Icon name="alert" size={14} /> : undefined,
            badge: choice && choice.tier !== 'standard' ? (
              <span aria-hidden="true" className={`pm-ws-model-tier pm-ws-model-tier-${choice.tier}`}>{choice.tierLabel}</span>
            ) : undefined
          },
          ...(model.pinned && {
            browserNotice: `This session is pinned. A choice here changes this session's model; the Workshop setting stays ${model.settingLabel}. A new model starts a new cache. In an open room, the next turn reads at full price once.`,
            disabled: !!disabledReason,
            onChange: (_scope, modelId) => onSetPinned(true, undefined, { modelId }),
            runControls: {
              label: 'this session',
              preferences: { serviceTier: model.serviceTier ?? 'standard', reasoningEffort: model.reasoningEffort },
              onChange: preferences => onSetPinned(true, undefined, { modelId: model.modelId, preferences })
            }
          })
        }} />
        <button
          ref={pinRef}
          type="button"
          className="pm-ws-model-pin"
          aria-label={pinLabel}
          aria-disabled={!model || Boolean(disabledReason)}
          aria-describedby={disabledReason ? reasonId : undefined}
          title={disabledReason ?? pinTitle}
          onClick={toggle}
        >
          <Icon name="pin" size={14} />
          {model?.pinned ? 'Pinned' : 'Pin'}
        </button>
      </div>
      {unavailable
        ? <span className="pm-ws-model-pin-note">Not available</span>
        : settingDiffers && <span className="pm-ws-model-pin-note">Workshop setting: <b>{choice?.settingNote}</b></span>}
      {disabledReason && <span className="pm-ws-visually-hidden" id={reasonId}>{disabledReason}</span>}
      <span className="pm-ws-visually-hidden" role="status">{announcement}</span>
      <WorkshopConfirmDialog
        open={canConfirm}
        title="Unpin this session?"
        body={choice?.confirmation ?? ''}
        confirmLabel="Unpin"
        cancelLabel="Keep pinned"
        onConfirm={acceptConfirmation}
        onCancel={closeConfirmation}
      />
    </div>
  );
};

interface WorkshopModelPinUnavailableProps {
  model?: WorkshopEffectiveModel;
  disabledReason?: string;
  onUnpin: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopModelPinUnavailable: React.FC<WorkshopModelPinUnavailableProps> = ({
  model, disabledReason, onUnpin
}) => {
  if (!model?.pinned || model.available !== false) {
    return null;
  }
  return (
    <div className="pm-ws-provider-paused pm-ws-pin-unavailable" role="alert">
      <Icon name="alert" size={14} />
      <span>
        <strong>This session is pinned to {model.label}</strong>{' '}
        (<code>{model.modelId}</code>), which OpenRouter no longer offers. Nothing is sent while the pin stands.
        Unpin to continue on the Workshop model setting, {model.settingLabel}.
      </span>
      <button type="button" disabled={Boolean(disabledReason)} title={disabledReason} onClick={onUnpin}>
        Unpin and use {model.settingLabel}
      </button>
    </div>
  );
};
