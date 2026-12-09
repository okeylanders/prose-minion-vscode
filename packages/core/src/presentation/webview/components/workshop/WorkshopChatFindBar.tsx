import * as React from 'react';
import { Icon } from '@components/shared/Icon';

interface WorkshopChatFindBarProps {
  inputRef: React.RefObject<HTMLInputElement>;
  query: string;
  countLabel: string;
  canNavigate: boolean;
  onQueryChange: (value: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function WorkshopChatFindBar({
  inputRef, query, countLabel, canNavigate, onQueryChange, onPrevious, onNext, onClose
}: WorkshopChatFindBarProps) {
  const navigate = (move: () => void) => {
    if (canNavigate) {
      move();
      inputRef.current?.focus({ preventScroll: true });
    }
  };
  return (
    <div role="search" aria-label="Find in chat" className="pm-ws-chat-find"
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) {
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        } else if (event.key === 'Enter' && event.target === inputRef.current) {
          event.preventDefault();
          navigate(event.shiftKey ? onPrevious : onNext);
        }
      }}>
      <label className="pm-ws-chat-find-field">
        <Icon name="search" size={14} />
        <input ref={inputRef} type="text" value={query} autoComplete="off" spellCheck={false}
          aria-label="Find in chat" placeholder="Find in chat"
          onChange={event => onQueryChange(event.target.value)} />
      </label>
      <span role="status" aria-live="polite" aria-atomic="true" className="pm-ws-chat-find-count">{countLabel}</span>
      <div className="pm-ws-chat-find-actions">
        <button type="button" aria-label="Previous result" title="Previous result (Shift+Enter)"
          disabled={!canNavigate} onClick={() => navigate(onPrevious)}><Icon name="chevLeft" size={16} /></button>
        <button type="button" aria-label="Next result" title="Next result (Enter)"
          disabled={!canNavigate} onClick={() => navigate(onNext)}><Icon name="chevRight" size={16} /></button>
        <button type="button" aria-label="Close find" title="Close find (Escape)"
          onClick={onClose}><Icon name="x" size={14} /></button>
      </div>
    </div>
  );
}
