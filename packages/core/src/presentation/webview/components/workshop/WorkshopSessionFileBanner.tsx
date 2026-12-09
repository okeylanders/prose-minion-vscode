/**
 * The banner a tab shows when its session file changed under kept work, or a
 * file it knew is gone (ADR 2026-12-09 D5, D7). It posts nothing: the choice
 * goes through `onChoose`. Drawn in the full tab's banner slot.
 */

import * as React from 'react';
import type { WorkshopSessionFileSyncChoice } from '@messages';
import { Icon } from '@components/shared/Icon';
import {
  WORKSHOP_SESSION_FILE_CHOICES,
  WORKSHOP_SESSION_FILE_CHOICE_LABELS,
  workshopSessionFileBannerLine,
  type WorkshopSessionFileBannerView
} from '@utils/workshop/workshopSessionFileSync';

interface WorkshopSessionFileBannerProps {
  banner: WorkshopSessionFileBannerView;
  pendingChoice?: WorkshopSessionFileSyncChoice;
  choiceError?: string;
  onChoose: (choice: WorkshopSessionFileSyncChoice) => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionFileBanner: React.FC<WorkshopSessionFileBannerProps> = ({
  banner, pendingChoice, choiceError, onChoose
}) => {
  const line = workshopSessionFileBannerLine(banner);
  return (
    <div
      className="pm-ws-provider-paused pm-ws-session-file-banner"
      role="alert"
      data-state={banner.state}
      aria-busy={pendingChoice !== undefined}
    >
      <Icon name={banner.state === 'changed' ? 'refresh' : 'alert'} size={14} />
      <span>
        <strong>{line.lead}</strong>
        {line.rest ? ` ${line.rest}` : ''}
        {choiceError ? <span className="pm-ws-session-file-banner-error" role="status">{choiceError}</span> : null}
      </span>
      <span className="pm-ws-session-file-banner-actions">
        {WORKSHOP_SESSION_FILE_CHOICES[banner.state].map((choice) => {
          const labels = WORKSHOP_SESSION_FILE_CHOICE_LABELS[choice];
          return (
            <button
              key={choice}
              type="button"
              disabled={pendingChoice !== undefined}
              onClick={() => onChoose(choice)}
            >
              {pendingChoice === choice ? labels.working : labels.label}
            </button>
          );
        })}
      </span>
    </div>
  );
};
