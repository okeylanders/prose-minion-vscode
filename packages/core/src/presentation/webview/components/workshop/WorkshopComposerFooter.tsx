import * as React from 'react';
import type { OpenRouterBalance, TokenUsage } from '@messages';
import { fullTabBalanceTitle } from '@components/fulltab/FullTabHeaderStatus';
import { WINDOW_TOKEN_USAGE_LABEL, windowTokenUsageDescription } from '@components/shared/windowTokenUsage';
import { WorkshopCacheIndicator } from './WorkshopCacheIndicator';
import { WorkshopFooterStat } from './WorkshopFooterStat';

export interface WorkshopWindowStats {
  usage: TokenUsage;
  lastRequestCostUsd?: number;
  openrouter: OpenRouterBalance | null;
}

interface WorkshopComposerFooterProps extends WorkshopWindowStats {
  hintId: string;
  recipientLabel: string;
  estimatedExpiresAt?: number;
  cacheRequestModelId?: string;
}

export const WorkshopComposerFooter: React.FC<WorkshopComposerFooterProps> = ({
  hintId, recipientLabel, estimatedExpiresAt, cacheRequestModelId, usage, lastRequestCostUsd, openrouter
}) => {
  const total = usage.totalTokens.toLocaleString();
  const [explanation, breakdown] = windowTokenUsageDescription(usage);
  const remaining = openrouter?.credits?.remaining;
  return (
    <div className="pm-ws-composer-foot">
      <span className="pm-ws-foot-left">
        <WorkshopCacheIndicator
          recipientLabel={recipientLabel}
          estimatedExpiresAt={estimatedExpiresAt}
          cacheRequestModelId={cacheRequestModelId}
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
