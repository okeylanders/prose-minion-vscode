import type { InferenceCostView } from '@shared/utils/inferenceCost';
import * as React from 'react';
import type { LabeledContextBudgetSnapshot, OpenRouterBalance, TokenUsage } from '@messages';
import { fullTabBalanceTitle } from '@components/fulltab/FullTabHeaderStatus';
import { WINDOW_TOKEN_USAGE_LABEL, windowTokenUsageDescription } from '@components/shared/windowTokenUsage';
import { isGlm54CacheEstimateModel } from '@shared/constants/promptCacheEstimates';
import { WorkshopCacheIndicator, useCacheRemainingMs } from './WorkshopCacheIndicator';
import { WorkshopFooterStat } from './WorkshopFooterStat';

export interface WorkshopWindowStats {
  usage: TokenUsage;
  lastRequestCost?: InferenceCostView;
  openrouter: OpenRouterBalance | null;
}

interface WorkshopComposerFooterProps extends WorkshopWindowStats {
  recipientLabel: string;
  coldDescriptionId: string;
  cacheEstimate?: LabeledContextBudgetSnapshot['cacheEstimate'];
}

export const WorkshopComposerFooter: React.FC<WorkshopComposerFooterProps> = ({
  coldDescriptionId, recipientLabel, cacheEstimate, usage, lastRequestCost, openrouter
}) => {
  const remainingMs = useCacheRemainingMs(cacheEstimate?.estimatedCacheExpiresAt);
  const expired = remainingMs === 0;
  const total = usage.totalTokens.toLocaleString();
  const [explanation, breakdown] = windowTokenUsageDescription(usage);
  const remaining = openrouter?.credits?.remaining;
  return (
    <div className={`pm-ws-composer-foot${expired ? ' has-cold-line' : ''}`}>
      {cacheEstimate && <span role="status" className="pm-ws-visually-hidden">
        {expired && (isGlm54CacheEstimateModel(cacheEstimate.cacheRequestModelId)
          ? 'The cache estimate has elapsed.' : 'The cache has likely expired.')}
      </span>}
      <span className="pm-ws-foot-left">
        <WorkshopCacheIndicator
          recipientLabel={recipientLabel}
          remainingMs={remainingMs}
          estimate={cacheEstimate}
          coldDescriptionId={coldDescriptionId}
        />
      </span>
      <span className="pm-ws-foot-right">
        <WorkshopFooterStat label={`${WINDOW_TOKEN_USAGE_LABEL}: ${total}`}
          description={<>{explanation} <small>{breakdown}</small></>}>
          {WINDOW_TOKEN_USAGE_LABEL} <b>{total}</b>
        </WorkshopFooterStat>
        <WorkshopFooterStat
          label={`OpenRouter balance: ${typeof remaining === 'number' ? `$${remaining.toFixed(2)}` : 'unavailable'}`}
          description={fullTabBalanceTitle(openrouter, lastRequestCost)}>
          <span aria-hidden="true" className={`pm-ws-balance-dot ${openrouter?.status === 'ok' ? 'pm-ws-balance-dot-ok' : 'pm-ws-balance-dot-off'}`} />
          OpenRouter <b>{typeof remaining === 'number' ? `$ ${remaining.toFixed(2)}` : '$ —'}</b>
        </WorkshopFooterStat>
      </span>
    </div>
  );
};
