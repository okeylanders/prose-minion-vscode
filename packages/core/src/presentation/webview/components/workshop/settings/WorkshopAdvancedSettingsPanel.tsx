/** Conversation settings · Advanced: live web research, and drawings in replies. */

import * as React from 'react';
import { WorkshopWebResearchSettings } from '@messages';
import { Switch } from './WorkshopConversationSettingsControls';

interface WorkshopAdvancedSettingsPanelProps {
  draft: WorkshopWebResearchSettings;
  disabled: boolean;
  onDraftChange: React.Dispatch<React.SetStateAction<WorkshopWebResearchSettings>>;
  /**
   * `proseMinion.workshop.drawings` as the host holds it (ADR 2026-12-09 D4):
   * the Drawings in replies row, which saves at once (not a draft). Absent
   * handler: the row is not drawn.
   */
  drawings?: boolean;
  drawingsDisabled?: boolean;
  onSelectDrawings?: (enabled: boolean) => void;
}

export const WorkshopAdvancedSettingsPanel: React.FC<WorkshopAdvancedSettingsPanelProps> = ({
  draft,
  disabled,
  onDraftChange,
  drawings,
  drawingsDisabled = false,
  onSelectDrawings
}) => (
  <>
    <div className="pm-ws-profile-share-row">
      <div>
        <div className="pm-ws-behavior-row-name">Allow live web research</div>
        <div className="pm-ws-behavior-row-desc">
          Persona conversations may search current web information when it helps. Search queries can draw on the active room, excerpt, attachments, and shared profile, then run through OpenRouter and its search providers. Enable it only for material you are comfortable sharing. It can add latency and provider charges; Grok can also search X when supported.
        </div>
      </div>
      <Switch
        checked={draft.enabled}
        disabled={disabled}
        label="Allow live web research"
        onClick={() => onDraftChange((current) => ({ enabled: !current.enabled }))}
      />
    </div>
    {onSelectDrawings && drawings !== undefined && (
      <div className="pm-ws-profile-share-row">
        <div>
          <div className="pm-ws-behavior-row-name">Drawings in replies</div>
          <div className="pm-ws-behavior-row-desc">
            Personas may draw a small picture when it explains better than prose: an arc, a timeline, a map of who wants what. Drawings cost output tokens. Off, personas only know drawings exist, and a drawing one writes anyway still shows. Saved as soon as you change it; applies from your next message.
          </div>
        </div>
        <Switch
          checked={drawings}
          disabled={drawingsDisabled}
          label="Drawings in replies"
          onClick={() => onSelectDrawings(!drawings)}
        />
      </div>
    )}
  </>
);
