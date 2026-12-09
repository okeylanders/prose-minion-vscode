/**
 * WorkshopConfirmDialog — in-webview replacement for `window.confirm`, which
 * VS Code's sandboxed webview iframe silently rejects (native dialogs return
 * false without ever rendering). State-replacing session actions (New
 * Session, Open prior session) confirm here instead.
 */

import * as React from 'react';
import { WorkshopModalShell } from './WorkshopModalShell';

interface WorkshopConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  alternative?: { label: string; onClick: () => void };
  onConfirm: () => void;
  onCancel: () => void;
}

export const WorkshopConfirmDialog: React.FC<WorkshopConfirmDialogProps> = ({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  alternative,
  onConfirm,
  onCancel
}) => {
  const titleId = React.useId();
  const descriptionId = React.useId();
  return (
    <WorkshopModalShell
      open={open}
      titleId={titleId}
      descriptionId={descriptionId}
      closeLabel="Dismiss confirmation"
      className="pm-ws-confirm-modal"
      onClose={onCancel}
    >
      <div className="pm-ws-session-sheet-head pm-ws-confirm-head">
        <div>
          <div className="pm-ws-eyebrow">Workshop</div>
          <h2 id={titleId}>{title}</h2>
          <p id={descriptionId}>{body}</p>
        </div>
        <WorkshopModalShell.CloseButton />
      </div>
      <footer className="pm-ws-session-sheet-foot pm-ws-confirm-foot">
        <button className="pm-ws-session-secondary" type="button" onClick={onCancel}>
          {cancelLabel}
        </button>
        {alternative && (
          <button className="pm-ws-session-secondary" type="button" onClick={alternative.onClick}>
            {alternative.label}
          </button>
        )}
        <button
          className="pm-ws-session-primary pm-ws-session-primary-large"
          type="button"
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </footer>
    </WorkshopModalShell>
  );
};
