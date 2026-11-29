import * as React from 'react';
import type { TokenUsage } from '@messages';
import { useTooltipDisclosure } from '@hooks/useTooltipDisclosure';
import { WINDOW_TOKEN_USAGE_LABEL, windowTokenUsageDescription } from './shared/windowTokenUsage';

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function SidebarWindowTokens({ usage }: { usage: TokenUsage }) {
  const descriptionId = React.useId();
  const { open, reveal, hideOnLeave, close, toggle } = useTooltipDisclosure();
  const total = usage.totalTokens.toLocaleString();
  const [scope, breakdown] = windowTokenUsageDescription(usage);
  return (
    <span className="pm-header-tokens-wrap" onMouseEnter={reveal} onMouseLeave={hideOnLeave}>
      <button type="button" className="pm-header-tokens"
        aria-label={`${WINDOW_TOKEN_USAGE_LABEL}: ${total}`} aria-describedby={descriptionId}
        aria-expanded={open !== 'closed'} onFocus={reveal} onBlur={close} onClick={toggle}>
        <span>{WINDOW_TOKEN_USAGE_LABEL}</span>
        <strong>{total}</strong>
      </button>
      <span className="pm-header-tokens-tip" role="tooltip" id={descriptionId} hidden={open === 'closed'}>
        <span>{scope}</span>
        <small>{breakdown}</small>
      </span>
    </span>
  );
}
