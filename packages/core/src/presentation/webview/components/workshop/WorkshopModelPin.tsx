import * as React from 'react';
import type { WorkshopEffectiveModel, WorkshopUnpinMode } from '@messages';
import { FullTabModelChip, type FullTabModelChipProps } from '@components/fulltab/FullTabHeaderStatus';
import { Icon } from '@components/shared/Icon';
import { WorkshopConfirmDialog } from './WorkshopConfirmDialog';

interface WorkshopModelPinProps {
  models: FullTabModelChipProps['models'];
  model?: WorkshopEffectiveModel;
  roomRevision: number;
  disabledReason?: string;
  announcement: string;
  pinRef: React.Ref<HTMLButtonElement>;
  onSetPinned: (pinned: boolean, unpinMode?: WorkshopUnpinMode) => void;
}

interface UnpinConfirmation {
  roomRevision: number;
  modelId: string;
  settingModelId: string;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopModelPin: React.FC<WorkshopModelPinProps> = ({
  models, model, roomRevision, disabledReason, announcement, pinRef, onSetPinned
}) => {
  const [confirmation, setConfirmation] = React.useState<UnpinConfirmation>();
  const reasonId = React.useId();
  const unavailable = model?.pinned === true && model.available === false;
  const settingDiffers = model?.pinned === true && model.modelId !== model.settingModelId;
  const canConfirm = confirmation !== undefined && model?.pinned === true && !unavailable && !disabledReason
    && confirmation.roomRevision === roomRevision && confirmation.modelId === model.modelId
    && confirmation.settingModelId === model.settingModelId;
  React.useEffect(() => {
    if (confirmation && !canConfirm) {
      setConfirmation(undefined);
    }
  }, [canConfirm, confirmation]);

  let chipDetail = '';
  if (model?.pinned) {
    chipDetail = ', pinned to this session';
    if (unavailable) {
      chipDetail += ', no longer available';
    } else if (settingDiffers) {
      chipDetail += `. Workshop setting: ${model.settingLabel}`;
    }
  }

  const targetName = model?.label ?? 'the current Workshop model';
  const pinLabel = model?.pinned ? `Pinned to ${targetName}. Unpin this session` : `Pin this session to ${targetName}`;
  const pinTitle = model?.pinned
    ? `This session stays on ${targetName}. Press to unpin and follow the Workshop model setting.`
    : `${pinLabel}. It stays on this model when the Workshop model setting changes.`;
  const toggle = () => {
    if (!model || disabledReason) {
      return;
    }
    if (settingDiffers && !unavailable) {
      setConfirmation({ roomRevision, modelId: model.modelId, settingModelId: model.settingModelId });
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
        <FullTabModelChip models={models} selectorOverrides={model && {
          value: model.settingModelId,
          trigger: {
            modelLabel: model.label,
            detail: chipDetail,
            leadingIcon: unavailable ? <Icon name="alert" size={14} /> : undefined
          },
          browserNotice: model.pinned
            ? `This session is pinned to ${model.label}. A choice here changes the Workshop model setting; this session keeps its pin.`
            : undefined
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
        : settingDiffers && <span className="pm-ws-model-pin-note">Workshop setting: <b>{model.settingLabel}</b></span>}
      {disabledReason && <span className="pm-ws-visually-hidden" id={reasonId}>{disabledReason}</span>}
      <span className="pm-ws-visually-hidden" role="status">{announcement}</span>
      <WorkshopConfirmDialog
        open={canConfirm}
        title="Unpin this session?"
        body={model ? `The next reply will use ${model.settingLabel}, the Workshop model setting, instead of ${model.label}. A new model starts a new provider cache.` : ''}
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
