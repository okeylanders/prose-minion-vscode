/**
 * AllToolsModal — guide-style picker for the Assistant's writing tools
 * (Pass-2 Wave-3c, FM design language). Mirrors the handoff's "Writing Tools"
 * modal: grouped cards (icon tile + name + one-line description). Every tool
 * here maps to a REAL PM analysis handler — no invented tools.
 *
 * The Assistant tab keeps the three primary actions inline; this modal holds
 * the full set (focused dialogue variants + craft & voice + technical).
 */
import * as React from 'react';
import { DialogueFocus, WritingToolsFocus } from '@shared/types';
import { Icon, IconName } from '@components/shared/Icon';
import { WORKSHOP_TOOL_ICONS } from '@components/workshop/workshopToolIcons';
import { WRITING_TOOL_DEFINITIONS, WRITING_TOOL_IDS } from '@shared/constants/writingTools';

type ToolAction =
  | { kind: 'dialogue'; focus: DialogueFocus }
  | { kind: 'prose' }
  | { kind: 'writingTool'; focus: WritingToolsFocus };

interface ToolDef {
  group: string;
  name: string;
  icon: IconName;
  desc: string;
  action: ToolAction;
}

/** The sidebar's own rows: Dialogue & Beats, Prose and the two focused dialogue passes. */
const PASSAGE_TOOLS: readonly ToolDef[] = [
  { group: 'Primary', name: 'Dialogue & Beats', icon: 'dialogue', desc: 'Dialogue quality and action beats in equal measure — what\'s said and how it\'s embodied.', action: { kind: 'dialogue', focus: 'both' } },
  { group: 'Primary', name: 'Prose', icon: 'pen', desc: 'Diction, imagery, and cadence — with creative sampling across multiple stylistic approaches.', action: { kind: 'prose' } },

  { group: 'Dialogue (focused)', name: 'Dialogue Only', icon: 'dialogue', desc: 'Just the spoken words — diction, character voice, subtext, and line rhythm. No beats.', action: { kind: 'dialogue', focus: 'dialogue' } },
  { group: 'Dialogue (focused)', name: 'Microbeats Only', icon: 'sparkle', desc: 'Physical grounding only — beat placement, density, and spatial choreography. No dialogue changes.', action: { kind: 'dialogue', focus: 'microbeats' } }
];

/** Every writing tool, from the registry (ADR 2026-07-03, addendum W3), with the Workshop's icon. */
const TOOLS: readonly ToolDef[] = [
  ...PASSAGE_TOOLS,
  ...WRITING_TOOL_IDS.map((focus): ToolDef => {
    const { group, label, sidebarDescription } = WRITING_TOOL_DEFINITIONS[focus];
    return { group, name: label, icon: WORKSHOP_TOOL_ICONS[focus], desc: sidebarDescription, action: { kind: 'writingTool', focus } };
  })
];

const GROUP_ORDER = ['Primary', 'Dialogue (focused)', 'Craft & Voice', 'Technical'];

export interface AllToolsModalProps {
  open: boolean;
  disabled: boolean;
  onClose: () => void;
  onDialogue: (focus: DialogueFocus) => void;
  onProse: () => void;
  onWritingTool: (focus: WritingToolsFocus) => void;
}

export const AllToolsModal: React.FC<AllToolsModalProps> = ({
  open,
  disabled,
  onClose,
  onDialogue,
  onProse,
  onWritingTool
}) => {
  // Close on Escape while open.
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const run = (action: ToolAction) => {
    if (disabled) return;
    switch (action.kind) {
      case 'dialogue':
        onDialogue(action.focus);
        break;
      case 'prose':
        onProse();
        break;
      case 'writingTool':
        onWritingTool(action.focus);
        break;
    }
    onClose();
  };

  return (
    <div className="tm-backdrop" role="dialog" aria-modal="true" aria-label="Writing tools" onClick={onClose}>
      <div className="tm" onClick={(e) => e.stopPropagation()}>
        <div className="tm-head">
          <div>
            <div className="pm-eyebrow">Prose Excerpt Assistant</div>
            <div className="tm-title">Writing Tools</div>
            <div className="tm-subtitle">Pick an analysis. Each runs on your excerpt with the context brief attached.</div>
          </div>
          <button type="button" className="btn ghost tm-close" onClick={onClose} aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </div>

        {GROUP_ORDER.map((group) => {
          const tools = TOOLS.filter((t) => t.group === group);
          if (tools.length === 0) return null;
          return (
            <React.Fragment key={group}>
              <div className="pm-rule-row">
                <span className="pm-eyebrow">{group}</span>
                <hr />
              </div>
              <div className="tm-grid">
                {tools.map((t) => (
                  <button
                    type="button"
                    key={t.name}
                    className="tm-card"
                    onClick={() => run(t.action)}
                    disabled={disabled}
                    title={disabled ? 'Add an excerpt first' : t.desc}
                  >
                    <span className="tm-ic">
                      <Icon name={t.icon} size={20} />
                    </span>
                    <span className="tm-n">{t.name}</span>
                    <span className="tm-d">{t.desc}</span>
                  </button>
                ))}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
