import * as React from 'react';
import type { LabeledContextBudgetSnapshot, OpenRouterBalance, TokenUsage } from '@messages';
import { fullTabBalanceTitle } from '@components/fulltab/FullTabHeaderStatus';
import { WINDOW_TOKEN_USAGE_LABEL, windowTokenUsageDescription } from '@components/shared/windowTokenUsage';
import { isGlm54CacheEstimateModel } from '@shared/constants/promptCacheEstimates';
import { WorkshopCacheIndicator, useCacheRemainingMs } from './WorkshopCacheIndicator';
import { WorkshopFooterStat } from './WorkshopFooterStat';

export interface WorkshopWindowStats {
  usage: TokenUsage;
  lastRequestCostUsd?: number;
  openrouter: OpenRouterBalance | null;
}

interface WorkshopComposerFooterProps extends WorkshopWindowStats {
  hintId: string;
  recipientLabel: string;
  coldDescriptionId: string;
  cacheEstimate?: LabeledContextBudgetSnapshot['cacheEstimate'];
}

export const WorkshopComposerFooter: React.FC<WorkshopComposerFooterProps> = ({
  hintId, coldDescriptionId, recipientLabel, cacheEstimate, usage, lastRequestCostUsd, openrouter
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
      <p className="pm-ws-composer-hint" id={hintId}>
        Enter to send · <span className="pm-ws-hint-key">Shift+Enter</span> for a new line
      </p>
      <span className="pm-ws-foot-right">
        <WorkshopFooterStat label={`${WINDOW_TOKEN_USAGE_LABEL}: ${total}`}
          description={<>{explanation} <small>{breakdown}</small></>}>
          {WINDOW_TOKEN_USAGE_LABEL} <b>{total}</b>
        </WorkshopFooterStat>
        <WorkshopFooterStat
          label={`OpenRouter balance: ${typeof remaining === 'number' ? `$${remaining.toFixed(2)}` : 'unavailable'}`}
          description={fullTabBalanceTitle(openrouter, lastRequestCostUsd)}>
          <span aria-hidden="true" className={`pm-ws-balance-dot ${openrouter?.status === 'ok' ? 'pm-ws-balance-dot-ok' : 'pm-ws-balance-dot-off'}`} />
          OpenRouter <b>{typeof remaining === 'number' ? `$ ${remaining.toFixed(2)}` : '$ —'}</b>
        </WorkshopFooterStat>
      </span>
    </div>
  );
};
