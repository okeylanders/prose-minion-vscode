import * as React from 'react';
import { WorkshopFooterStat } from './WorkshopFooterStat';
import { Icon } from '@components/shared/Icon';
import { isMetaMuseCacheEstimateModel } from '@shared/constants/promptCacheEstimates';

interface WorkshopCacheIndicatorProps {
  estimatedExpiresAt?: number;
  cacheRequestModelId?: string;
  recipientLabel: string;
}

/** Quiet wall-clock estimate, scoped by the host to the current recipient. */
export const WorkshopCacheIndicator: React.FC<WorkshopCacheIndicatorProps> = ({
  estimatedExpiresAt,
  cacheRequestModelId,
  recipientLabel
}) => {
  const [now, setNow] = React.useState(Date.now);
  const syncCacheClock = React.useCallback(() => {
    setNow(Date.now());
    if (estimatedExpiresAt === undefined || !Number.isFinite(estimatedExpiresAt)) {
      return undefined;
    }
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= estimatedExpiresAt) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [estimatedExpiresAt]);
  React.useEffect(syncCacheClock, [syncCacheClock]);

  if (estimatedExpiresAt === undefined || !Number.isFinite(estimatedExpiresAt)) {
    return null;
  }
  const remainingMs = Math.max(0, estimatedExpiresAt - now);
  const remaining = remainingMs === 0 ? 'window elapsed'
    : remainingMs < 60_000 ? '<1 min' : `${Math.ceil(remainingMs / 60_000)} min`;
  const isMetaEstimate = isMetaMuseCacheEstimateModel(cacheRequestModelId ?? '');
  const estimateBasis = isMetaEstimate
    ? `${recipientLabel}'s approximate five-minute cache window, based on the latest completed request. The guideline assumes the prompt was cached; Meta may evict cached content earlier.`
    : `${recipientLabel}'s estimated cache window, based on the latest confirmed cache activity.`;
  const label = `Est. Cache Time Remaining: ${remaining}`;
  const metaCaveat = 'Meta does not guarantee the cache window.';
  const description = `${estimateBasis} Timed conservatively from request start. OpenRouter does not report an expiry; matching content, model, and provider are still required for a hit.`;
  return (
    <>
      <WorkshopFooterStat
        className={`pm-ws-foot-stat-cache${remainingMs === 0 ? ' is-elapsed' : ''}`}
        label={label}
        description={isMetaEstimate ? `${description} ${metaCaveat}` : description}
      >
        <Icon name="clock" size={12} /> {label}
      </WorkshopFooterStat>
      {isMetaEstimate && <span className="pm-ws-foot-note">{metaCaveat}</span>}
    </>
  );
};
