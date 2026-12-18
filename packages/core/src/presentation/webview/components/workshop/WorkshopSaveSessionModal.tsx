/**
 * Focused named-checkpoint flow from the approved Workshop sessions design.
 *
 * Autosave and browsing are intentionally explained but not performed here:
 * this sheet answers one question—what should this durable checkpoint be
 * called?—and shows exactly what the writer is about to preserve.
 */

import * as React from 'react';
import {
  WORKSHOP_INTERACTION_MODE_LABELS,
  WORKSHOP_RELATIONAL_DEPTH_LABELS,
  WorkshopConversationBehavior,
  WorkshopSessionSummary,
  type WorkshopSessionDescriptionView,
  type WorkshopSessionDraftTrigger
} from '@messages';
import { Icon } from '@components/shared/Icon';
import { WorkshopModalShell } from './WorkshopModalShell';
import { WorkshopSessionNameLine } from './sessionSummary/WorkshopSessionNameLine';
import { WorkshopSessionSummarySection } from './sessionSummary/WorkshopSessionSummarySection';
import type { WorkshopSessionDraftAnswer } from '@hooks/domain/workshop/useWorkshopSessionDraft';
import { useWorkshopSessionSheetDraft } from '@hooks/domain/workshop/controllers/useWorkshopSessionSheetDraft';
import { workshopNameKeyTouches } from '@utils/workshop/workshopSessionDraftSheet';
import { workshopTopicsCount, workshopTopicsOverSaveReason } from '@utils/workshop/workshopSessionSummaryView';

export interface WorkshopSaveSessionManifest {
  excerptVersion?: number;
  excerptWordCount: number;
  turnCount: number;
  hostLabel: string;
  guestCount: number;
  contextAttachmentCount: number;
  todoCount: number;
  behavior: WorkshopConversationBehavior;
}

interface WorkshopSaveSessionModalProps {
  open: boolean;
  available: boolean;
  unavailableReason?: 'no-workspace' | 'multi-root';
  suggestedTitle: string;
  activeNamedSession?: WorkshopSessionSummary;
  manifest: WorkshopSaveSessionManifest;
  saving: boolean;
  /** The open room's topics and changes, as the host derived them (ADR 2026-12-04 D3). */
  description?: WorkshopSessionDescriptionView;
  /** The room's turns now, for a machine's "N turns since". */
  roomTurns: number;
  /** Ask the helper on opening: an unnamed room with an exchange, drafts not off (ADR 2026-12-04 D7). */
  askDraftOnOpen: boolean;
  draftAnswer?: WorkshopSessionDraftAnswer;
  onAskDraft: (trigger: WorkshopSessionDraftTrigger) => string;
  onStopDraft: () => void;
  onClose: () => void;
  onSave: (title: string, sessionId: string | undefined, topics: string) => void;
}

const plural = (count: number, singular: string): string =>
  `${count.toLocaleString()} ${singular}${count === 1 ? '' : 's'}`;

const titleSlug = (title: string): string => {
  const slug = title
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'untitled-session';
};

const expressionLabel = (level: WorkshopConversationBehavior['expressionLevel']): string =>
  `${level.charAt(0).toLocaleUpperCase()}${level.slice(1)}`;

const unavailableCopy = (
  reason: WorkshopSaveSessionModalProps['unavailableReason']
): string => reason === 'multi-root'
  ? 'Named sessions require a single-root workspace. Open this manuscript as one workspace folder before saving.'
  : 'Open a workspace folder before saving a named Workshop session.';

export const WorkshopSaveSessionModal: React.FC<WorkshopSaveSessionModalProps> = ({
  open,
  available,
  unavailableReason,
  suggestedTitle,
  activeNamedSession,
  manifest,
  saving,
  description,
  roomTurns,
  askDraftOnOpen,
  draftAnswer,
  onAskDraft,
  onStopDraft,
  onClose,
  onSave
}) => {
  const draft = useWorkshopSessionSheetDraft({
    open,
    fallbackName: suggestedTitle,
    heldTopics: description?.topics,
    draftStatus: description?.draftStatus,
    askOnOpen: askDraftOnOpen,
    answer: draftAnswer,
    ask: onAskDraft,
    stop: onStopDraft
  });
  const title = draft.name.value;
  const inputRef = React.useRef<HTMLInputElement>(null);
  const nameLineId = React.useId();
  const overReasonId = React.useId();
  const topicsOver = workshopTopicsCount(draft.topics.text).over;

  React.useEffect(() => {
    if (!open) {
      return undefined;
    }
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  // A draft that lands in an untouched field keeps the whole name selected (design table row 2).
  React.useEffect(() => {
    const input = inputRef.current;
    if (draft.name.landed && !draft.name.touched && input && document.activeElement === input) {
      input.select();
    }
  }, [draft.name.landed, draft.name.touched, draft.name.value]);

  const closeIfIdle = React.useCallback(() => {
    if (!saving) {
      onClose();
    }
  }, [onClose, saving]);

  const blocked = !available || saving || !title.trim() || topicsOver > 0;
  const submit = React.useCallback((sessionId?: string) => {
    if (!blocked) {
      // Save what is on screen; a draft still out is dropped (design Q4).
      draft.stopDraft();
      onSave(title.trim(), sessionId, draft.topics.text.trim());
    }
  }, [blocked, draft, onSave, title]);
  const updating = activeNamedSession !== undefined;

  const participantDetail = manifest.guestCount > 0
    ? `${manifest.hostLabel} + ${plural(manifest.guestCount, 'guest')}`
    : `${manifest.hostLabel} (host, solo)`;
  const excerptDetail = manifest.excerptVersion === undefined
    ? 'none pinned yet'
    : `v${manifest.excerptVersion} · ${plural(manifest.excerptWordCount, 'word')}`;
  const roomSettings = [
    WORKSHOP_INTERACTION_MODE_LABELS[manifest.behavior.interactionMode],
    expressionLabel(manifest.behavior.expressionLevel),
    WORKSHOP_RELATIONAL_DEPTH_LABELS[manifest.behavior.relationalDepth]
  ].join(' · ');

  return (
    <WorkshopModalShell
      open={open}
      titleId="workshop-save-session-title"
      closeLabel="Close Save session"
      className="pm-ws-save-session-modal pm-ws-save-session-pinned"
      onClose={closeIfIdle}
    >
      <div className="pm-ws-session-sheet-head">
        <div>
          <div className="pm-ws-eyebrow">Workshop · Session</div>
          <h2 id="workshop-save-session-title">Save session</h2>
          <p id="workshop-save-session-description">
            {updating
              ? 'This named room already autosaves after each committed turn. Save now to update its title or force a checkpoint.'
              : 'Writes a complete snapshot you can reopen later. Once named, this room will keep that checkpoint updated automatically.'}
          </p>
        </div>
        <WorkshopModalShell.CloseButton />
      </div>

      <div className="pm-ws-save-session-body">
        {!available && (
          <div className="pm-ws-sessions-unavailable" role="status">
            <Icon name="doc" size={16} /> {unavailableCopy(unavailableReason)}
          </div>
        )}
        <label className="pm-ws-save-session-field">
          <span>Session name</span>
          <input
            ref={inputRef}
            value={title}
            disabled={!available || saving}
            aria-describedby={`workshop-save-session-description workshop-save-session-path-note ${nameLineId}`}
            onChange={(event) => draft.typeName(event.target.value)}
            onPaste={draft.touchName}
            onCut={draft.touchName}
            onPointerDown={draft.touchName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                submit(activeNamedSession?.sessionId);
              } else if (workshopNameKeyTouches(event.key)) {
                draft.touchName();
              }
            }}
          />
        </label>
        <WorkshopSessionNameLine id={nameLineId} state={draft.name} onUndo={draft.undoName} onUse={draft.useName} />
        <div className="pm-ws-save-session-path" id="workshop-save-session-path-note">
          <Icon name="doc" size={12} />
          <span>
            prose-minion/sessions/<strong>
              {activeNamedSession?.fileName ??
                `YYYYMMDD-HHMMSS-${titleSlug(title)}.json`}
            </strong>
          </span>
        </div>
        <p className="pm-ws-save-session-identity-note">
          {updating
            ? 'Updates this exact saved-session identity; another session with the same title is never selected by name.'
            : 'The timestamped filename is permanent. Renaming later changes the session title, not its storage identity.'}
        </p>

        <WorkshopSessionSummarySection
          state={draft.topics}
          roomTurns={roomTurns}
          changes={description?.changes}
          disabled={!available || saving}
          live={!draft.name.drafting && draft.name.suggestion === undefined}
          onType={draft.typeTopics}
          onDraft={draft.draftTopics}
          onUseOffer={draft.useOffer}
          onKeepOffer={draft.keepOffer}
        />

        <section className="pm-ws-save-session-manifest" aria-label="Included in this snapshot">
          <div className="pm-ws-save-session-manifest-title">Included in this snapshot</div>
          <ManifestRow label="Excerpt" detail={excerptDetail} />
          <ManifestRow label="Transcript" detail={`${plural(manifest.turnCount, 'turn')} · complete`} />
          <ManifestRow label="Participants" detail={participantDetail} />
          <ManifestRow
            label="Context"
            detail={plural(manifest.contextAttachmentCount, 'attachment')}
          />
          <ManifestRow label="To-do list" detail={plural(manifest.todoCount, 'item')} />
          <ManifestRow label="Room settings" detail={roomSettings} />
        </section>
      </div>

      <footer className="pm-ws-session-sheet-foot">
        {available && topicsOver > 0 && (
          <span id={overReasonId}>{workshopTopicsOverSaveReason(topicsOver)}</span>
        )}
        {available && topicsOver === 0 && (
          <span>
            {updating
              ? 'This room autosaves to this tab’s checkpoint and its named session.'
              : 'This room autosaves to this tab’s checkpoint. Save to create a named session.'}
          </span>
        )}
        <button
          className="pm-ws-session-secondary"
          type="button"
          disabled={saving}
          onClick={closeIfIdle}
        >
          Cancel
        </button>
        {updating && (
          <button
            className="pm-ws-session-secondary"
            type="button"
            disabled={!available || saving || !title.trim()}
            aria-disabled={topicsOver > 0 ? true : undefined}
            aria-describedby={topicsOver > 0 ? overReasonId : undefined}
            onClick={() => submit()}
          >
            Save as new
          </button>
        )}
        <button
          className="pm-ws-session-primary pm-ws-session-primary-large"
          type="button"
          disabled={!available || saving || !title.trim()}
          aria-disabled={topicsOver > 0 ? true : undefined}
          aria-describedby={topicsOver > 0 ? overReasonId : undefined}
          onClick={() => submit(activeNamedSession?.sessionId)}
        >
          <Icon name="save" size={14} />
          {saving ? 'Saving…' : updating ? 'Update session' : 'Save session'}
        </button>
      </footer>
    </WorkshopModalShell>
  );
};

const ManifestRow: React.FC<{ label: string; detail: string }> = ({ label, detail }) => (
  <div className="pm-ws-save-session-manifest-row">
    <Icon name="check" size={14} />
    <span>{label}</span>
    <span>{detail}</span>
  </div>
);
