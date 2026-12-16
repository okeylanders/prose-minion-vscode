import type { InferenceCostView } from '@shared/utils/inferenceCost';
import * as React from 'react';
import { MODEL_SCOPE_FOLLOWS, type OpenRouterBalance } from '@messages';
import { ModelSelector } from '@components/shared/ModelSelector';
import { MODEL_FOLLOW_COPY, modelFollowLabel } from '@components/shared/modelFollowing';
import { WINDOW_TOKEN_USAGE_LABEL, windowTokenUsageDescription } from '@components/shared/windowTokenUsage';
import type { UseAccountBalanceReturn } from '@hooks/domain/useAccountBalance';
import type { UseModelsSettingsReturn } from '@hooks/domain/useModelsSettings';
import type { UseTokenTrackingReturn } from '@hooks/domain/useTokenTracking';

/** The model scope a full tab's chip picks. */
export type FullTabModelScope = 'assistant' | 'lightbox';

const CHIP_LABELS: Readonly<Record<FullTabModelScope, string>> = {
  assistant: 'Assistant Model',
  lightbox: 'Lightbox Model'
};

export interface FullTabModelChipProps {
  models: Pick<
    UseModelsSettingsReturn,
    | 'modelOptions'
    | 'modelSelections'
    | 'followingModelScopes'
    | 'setModelSelection'
    | 'followModelSelection'
    | 'requestModelData'
  >;
  /** The Workshop's assistant model unless named. */
  modelScope?: FullTabModelScope;
  selectorOverrides?: Partial<Pick<React.ComponentProps<typeof ModelSelector>, 'value' | 'trigger' | 'browserNotice' | 'onChange' | 'runControls' | 'disabled'>>;
}

export interface FullTabHeaderStatusProps extends Omit<FullTabModelChipProps, 'selectorOverrides'> {
  tokens: Pick<UseTokenTrackingReturn, 'usage' | 'lastRequestCost'>;
  balance: Pick<UseAccountBalanceReturn, 'openrouter'>;
}

/** The balance chip's tooltip: what is known about the account, or why not. */
export function fullTabBalanceTitle(
  openrouter: OpenRouterBalance | null,
  lastRequestCost: InferenceCostView | undefined
): string {
  if (!openrouter || openrouter.status === 'no_key') {
    return 'OpenRouter balance — no API key configured';
  }
  const remaining = openrouter.credits?.remaining;
  const parts: string[] = [];
  if (typeof remaining === 'number') {
    parts.push(`Credits remaining: $${remaining.toFixed(2)}`);
  }
  if (lastRequestCost) {
    parts.push(`Last request in this window: ${lastRequestCost.text}`);
  }
  if (openrouter.creditsStatus !== 'ok') {
    parts.push('Account balance unavailable');
  }
  return parts.join(' · ') || 'OpenRouter balance';
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const FullTabModelChip: React.FC<FullTabModelChipProps> = ({ models, modelScope = 'assistant', selectorOverrides }) => {
  const follow = modelScope === 'lightbox'
    ? {
        label: modelFollowLabel('lightbox', models.modelSelections[MODEL_SCOPE_FOLLOWS.lightbox], models.modelOptions),
        description: MODEL_FOLLOW_COPY.lightbox.description,
        following: models.followingModelScopes.includes('lightbox'),
        onFollow: () => models.followModelSelection('lightbox')
      }
    : undefined;

  return (
    <ModelSelector
      scope={modelScope}
      options={models.modelOptions}
      value={models.modelSelections[modelScope]}
      onChange={models.setModelSelection}
      onOpenBrowser={() => models.requestModelData(true)}
      label={CHIP_LABELS[modelScope]}
      follow={follow}
      {...selectorOverrides}
    />
  );
};

/** Lightbox keeps the model, window counter and balance together in its header. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const FullTabHeaderStatus: React.FC<FullTabHeaderStatusProps> = ({
  models,
  modelScope,
  tokens,
  balance
}) => {
  const openrouter = balance.openrouter;
  const remaining = openrouter?.credits?.remaining;

  return (
    <>
      <FullTabModelChip models={models} modelScope={modelScope} />
      {/* Cumulative processed traffic is cost/activity, not context size. */}
      <div
        className="pm-ws-balance"
        title={windowTokenUsageDescription(tokens.usage).join('\n\n')}
      >
        <span className="pm-ws-balance-label">{WINDOW_TOKEN_USAGE_LABEL}</span>
        <span className="pm-ws-balance-val">
          {tokens.usage.totalTokens.toLocaleString()}
        </span>
      </div>
      <div className="pm-ws-balance" title={fullTabBalanceTitle(openrouter, tokens.lastRequestCost)}>
        <span
          className={`pm-ws-balance-dot ${
            openrouter?.status === 'ok' ? 'pm-ws-balance-dot-ok' : 'pm-ws-balance-dot-off'
          }`}
        />
        <span className="pm-ws-balance-label">OpenRouter</span>
        <span className="pm-ws-balance-val">
          {typeof remaining === 'number' ? `$ ${remaining.toFixed(2)}` : '$ —'}
        </span>
      </div>
    </>
  );
};
