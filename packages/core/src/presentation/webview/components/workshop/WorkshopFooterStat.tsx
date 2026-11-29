import * as React from 'react';
import { useTooltipDisclosure } from '@hooks/useTooltipDisclosure';

interface WorkshopFooterStatProps {
  label: string;
  description: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Hover and focus reveal the explanation. Press keeps it open for touch readers. */
export const WorkshopFooterStat: React.FC<WorkshopFooterStatProps> = ({
  label, description, children, className = ''
}) => {
  const id = React.useId();
  const { open, reveal, hideOnLeave, close, toggle } = useTooltipDisclosure();
  return (
    <span className="pm-ws-foot-item" onMouseEnter={reveal} onMouseLeave={hideOnLeave}>
      <button type="button" className={`pm-ws-foot-stat ${className}`.trimEnd()}
        aria-label={label} aria-describedby={id} aria-expanded={open !== 'closed'}
        onFocus={reveal} onBlur={close} onClick={toggle}>
        {children}
      </button>
      <span className="pm-ws-foot-tip" role="tooltip" id={id} hidden={open === 'closed'}>
        {description}
      </span>
    </span>
  );
};
