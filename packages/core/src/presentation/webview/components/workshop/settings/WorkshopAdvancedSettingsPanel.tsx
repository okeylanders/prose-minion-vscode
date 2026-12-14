/** Conversation settings · Advanced: live web research, and one row per optional instruction set (ADR 2026-12-09 D8). */

import * as React from 'react';
import { WorkshopWebResearchSettings } from '@messages';
import {
  WORKSHOP_OPTIONAL_INSTRUCTIONS,
  type WorkshopOptionalInstructionId,
  type WorkshopOptionalInstructionSet,
  type WorkshopOptionalInstructionStates
} from '@shared/constants/workshopOptionalInstructions';
import { Switch } from './WorkshopConversationSettingsControls';

interface WorkshopAdvancedSettingsPanelProps {
  draft: WorkshopWebResearchSettings;
  disabled: boolean;
  onDraftChange: React.Dispatch<React.SetStateAction<WorkshopWebResearchSettings>>;
  /**
   * The optional instruction sets as the host holds them: one row each, which
   * saves at once (not a draft). Absent: no rows are drawn.
   */
  optionalInstructions?: WorkshopOptionalInstructionStates;
  optionalInstructionsDisabled?: boolean;
  onSelectOptionalInstruction?: (id: WorkshopOptionalInstructionId, enabled: boolean) => void;
}

interface OptionalInstructionRowProps {
  entry: WorkshopOptionalInstructionSet;
  on: boolean;
  disabled: boolean;
  onSelect: (enabled: boolean) => void;
}

/** The one component every optional instruction set's row is drawn with. */
const OptionalInstructionRow: React.FC<OptionalInstructionRowProps> = ({ entry, on, disabled, onSelect }) => (
  <div className="pm-ws-profile-share-row" data-pm-optional-instruction={entry.id}>
    <div>
      <div className="pm-ws-behavior-row-name">{entry.label}</div>
      <div className="pm-ws-behavior-row-desc">
        {entry.description} Saved as soon as you change it; applies from your next message.
      </div>
    </div>
    <Switch checked={on} disabled={disabled} label={entry.label} onClick={() => onSelect(!on)} />
  </div>
);

export const WorkshopAdvancedSettingsPanel: React.FC<WorkshopAdvancedSettingsPanelProps> = ({
  draft,
  disabled,
  onDraftChange,
  optionalInstructions,
  optionalInstructionsDisabled = false,
  onSelectOptionalInstruction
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
    {optionalInstructions && onSelectOptionalInstruction && WORKSHOP_OPTIONAL_INSTRUCTIONS.map((entry) => (
      <OptionalInstructionRow
        key={entry.id}
        entry={entry}
        on={optionalInstructions[entry.id]}
        disabled={optionalInstructionsDisabled}
        onSelect={(enabled) => onSelectOptionalInstruction(entry.id, enabled)}
      />
    ))}
  </>
);
