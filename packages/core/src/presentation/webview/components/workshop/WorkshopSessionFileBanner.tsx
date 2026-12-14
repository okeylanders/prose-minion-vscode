/**
 * The banner a tab shows when its session file changed under kept work, or a
 * file it knew is gone (ADR 2026-12-09 D5, D7). It posts nothing: the choice
 * goes through `onChoose`. Drawn in the full tab's banner slot.
 *
 * Announced once (PR #445 release review P3-6): only the line is an alert, so
 * a press's working label never re-announces it; a choice's error goes to a
 * status region that is always mounted; and a choice in flight leaves its
 * buttons `aria-disabled`, focusable, so focus stays where it was.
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
      data-state={banner.state}
      aria-busy={pendingChoice !== undefined}
    >
      <Icon name={banner.state === 'removed' ? 'alert' : 'refresh'} size={14} />
      <span>
        <span role="alert">
          <strong>{line.lead}</strong>
          {line.rest ? ` ${line.rest}` : ''}
        </span>
        <span className="pm-ws-session-file-banner-error" role="status">{choiceError ?? ''}</span>
      </span>
      {WORKSHOP_SESSION_FILE_CHOICES[banner.state].length > 0 && <span className="pm-ws-session-file-banner-actions">
        {WORKSHOP_SESSION_FILE_CHOICES[banner.state].map((choice) => {
          const labels = WORKSHOP_SESSION_FILE_CHOICE_LABELS[choice];
          return (
            <button
              key={choice}
              type="button"
              aria-disabled={pendingChoice !== undefined}
              onClick={() => { if (pendingChoice === undefined) { onChoose(choice); } }}
            >
              {pendingChoice === choice ? labels.working : labels.label}
            </button>
          );
        })}
      </span>}
    </div>
  );
};
