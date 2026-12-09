import * as React from 'react';
import type { LabeledContextBudgetSnapshot } from '@messages';
import { WorkshopFooterStat } from './WorkshopFooterStat';
import { Icon } from '@components/shared/Icon';
import { MODEL_SERVICE_TIER_LABEL } from '@components/shared/modelRunCopy';
import { formatCompactTokens } from '@utils/contextBudget';
import {
  GOOGLE_IMPLICIT_CACHE_ESTIMATE_SECONDS,
  isGlm54CacheEstimateModel,
  isGoogleImplicitCacheEstimateModel,
  isMetaMuseCacheEstimateModel
} from '@shared/constants/promptCacheEstimates';

/** One clock drives the footer layout, its announcement and the current recipient's countdown. */
export function useCacheRemainingMs(estimatedExpiresAt?: number): number | undefined {
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    if (estimatedExpiresAt === undefined || !Number.isFinite(estimatedExpiresAt)) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      const wait = estimatedExpiresAt - time;
      if (wait > 0) timer = setTimeout(tick, Math.min(1000, wait));
    };
    tick();
    return () => clearTimeout(timer);
  }, [estimatedExpiresAt]);
  return estimatedExpiresAt === undefined || !Number.isFinite(estimatedExpiresAt)
    ? undefined : Math.max(0, estimatedExpiresAt - now);
}

interface WorkshopCacheIndicatorProps {
  remainingMs?: number;
  estimate?: LabeledContextBudgetSnapshot['cacheEstimate'];
  coldDescriptionId: string;
  recipientLabel: string;
}

export const WorkshopCacheIndicator: React.FC<WorkshopCacheIndicatorProps> = ({
  remainingMs, estimate, coldDescriptionId, recipientLabel
}) => {
  // A stable description target also serves the textarea while the clock is warm or absent.
  const emptyDescription = <span id={coldDescriptionId} hidden />;
  if (remainingMs === undefined || !estimate) return emptyDescription;

  const meta = isMetaMuseCacheEstimateModel(estimate.cacheRequestModelId);
  const glm54 = isGlm54CacheEstimateModel(estimate.cacheRequestModelId);
  const glm54RetentionNote = 'GLM 5.4 cache retention is unpublished.';
  let basis = `${recipientLabel}'s estimated cache window, based on the latest confirmed cache activity.`;
  if (isGoogleImplicitCacheEstimateModel(estimate.cacheRequestModelId)) {
    basis = `${recipientLabel}'s estimated ${GOOGLE_IMPLICIT_CACHE_ESTIMATE_SECONDS}-second Google cache window starts at the first observed cache read. Later reads do not extend it.`;
  } else if (meta) {
    basis = `${recipientLabel}'s approximate five-minute cache window, based on the latest completed request. The guideline assumes the prompt was cached; Meta may evict cached content earlier. Meta does not guarantee the cache window.`;
  } else if (glm54) {
    basis = `${recipientLabel}'s five-minute estimate starts at the first observed cache read. Later reads do not extend it. ${glm54RetentionNote}`;
  }
  const expiryDescription = `${basis} Timed conservatively from request start. OpenRouter does not report an expiry; matching content, model, and provider are still required for a hit.`;
  const expired = remainingMs === 0;
  const cold = expired ? estimate.coldRead : undefined;
  const price = cold && Number.isFinite(cold.usd) && cold.usd >= 0
    ? `≈ $${cold.usd > 0 && cold.usd < 0.005 ? cold.usd.toPrecision(2) : cold.usd.toFixed(2)}`
    : undefined;
  const estimateBasis = cold && price
    ? `Estimated from this room's context, about ${formatCompactTokens(cold.contextTokens)} tokens, at ${cold.modelLabel}'s ${MODEL_SERVICE_TIER_LABEL[cold.serviceTier ?? 'standard']} input price. `
    : '';
  const lead = glm54 ? 'Cache estimate elapsed. The next turn may read the room at full price'
    : 'The cache has likely expired; this turn reads the room at full price';
  const remaining = remainingMs < 60_000 ? '<1 min' : `${Math.ceil(remainingMs / 60_000)} min`;
  const label = expired ? `${lead}${price ? `, ${price}` : ''}.` : `Est. Cache Time Remaining: ${remaining}`;
  const description = expired
    ? `${estimateBasis}A turn that reads files makes more than one call. ${expiryDescription}`
    : expiryDescription;
  return (
    <>
      {/* Keep the focused button and its open tooltip mounted across expiry. */}
      <WorkshopFooterStat className={expired ? 'pm-ws-foot-stat-cold' : 'pm-ws-foot-stat-cache'}
        label={label} description={description}>
        <Icon name="clock" size={12} /> {expired
          ? <span id={coldDescriptionId}>{lead}{price && <>, <b>{price}</b></>}.</span>
          : label}
      </WorkshopFooterStat>
      {meta && !expired && <span className="pm-ws-foot-note">Meta does not guarantee the cache window.</span>}
      {glm54 && !expired && <span className="pm-ws-foot-note">{glm54RetentionNote}</span>}
      {!expired && emptyDescription}
    </>
  );
};
