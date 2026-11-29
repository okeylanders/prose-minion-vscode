import * as React from 'react';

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
  const [open, setOpen] = React.useState<'closed' | 'transient' | 'pinned'>('closed');
  React.useEffect(() => {
    if (open === 'closed') return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen('closed');
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [open]);

  const reveal = () => setOpen(previous => previous === 'pinned' ? previous : 'transient');
  return (
    <span className="pm-ws-foot-item" onMouseEnter={reveal}
      onMouseLeave={event => {
        if (!event.currentTarget.contains(document.activeElement)) {
          setOpen(previous => previous === 'pinned' ? previous : 'closed');
        }
      }}>
      <button type="button" className={`pm-ws-foot-stat ${className}`.trimEnd()}
        aria-label={label} aria-describedby={id} aria-expanded={open !== 'closed'}
        onFocus={reveal} onBlur={() => setOpen('closed')}
        onClick={() => setOpen(previous => previous === 'pinned' ? 'closed' : 'pinned')}>
        {children}
      </button>
      <span className="pm-ws-foot-tip" role="tooltip" id={id} hidden={open === 'closed'}>
        {description}
      </span>
    </span>
  );
};
