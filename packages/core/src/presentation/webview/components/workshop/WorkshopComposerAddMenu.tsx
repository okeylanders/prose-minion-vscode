/**
 * The composer's `+` menu (Phase 6B): attach to this message, attach an image
 * (ADR 2026-12-09 D3; design C6), or add to standing context. The two
 * one-shot items sit together; standing context is last.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { useCloseOnOutsideOrEscape } from '@hooks/useCloseOnOutsideOrEscape';

interface WorkshopComposerAddMenuProps {
  disabled: boolean;
  onAttachToMessage: () => void;
  /** Absent where the window keeps no image files: no item. */
  onAttachImage?: () => void;
  onOpenContext: () => void;
}

export const WorkshopComposerAddMenu: React.FC<WorkshopComposerAddMenuProps> = ({
  disabled, onAttachToMessage, onAttachImage, onOpenContext
}) => {
  const [open, setOpen] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  // Close the menu on any outside click or Escape.
  useCloseOnOutsideOrEscape(open, wrapRef, React.useCallback(() => setOpen(false), []));
  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };
  return (
    <div className="pm-ws-comp-add-wrap" ref={wrapRef}>
      <button
        className="pm-ws-comp-add"
        type="button"
        disabled={disabled}
        title="Add context"
        aria-label="Add context"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon name="plus" size={18} />
      </button>
      {open && (
        <div className="pm-ws-comp-add-menu" role="menu" aria-label="Add context options">
          <button type="button" role="menuitem" onClick={() => choose(onAttachToMessage)}>
            <Icon name="doc" size={13} />
            <span>
              Attach to this message
              <small>rides one message, then becomes history</small>
            </span>
          </button>
          {onAttachImage && (
            <button type="button" role="menuitem" onClick={() => choose(onAttachImage)}>
              <Icon name="image" size={13} />
              <span>
                Attach image…
                <small>rides one message; or paste or drop one</small>
              </span>
            </button>
          )}
          <button type="button" role="menuitem" onClick={() => choose(onOpenContext)}>
            <Icon name="pin" size={13} />
            <span>
              Add to standing context
              <small>stays attached for the whole session</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
