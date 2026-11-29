import * as React from 'react';

interface WorkshopFooterStatProps {
  label: string;
  description: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** For thread statistics whose scroll container would clip an anchored tooltip. */
  floating?: boolean;
}

/** Hover and focus reveal the explanation. Press keeps it open for touch readers. */
export const WorkshopFooterStat: React.FC<WorkshopFooterStatProps> = ({
  label, description, children, className = '', floating = false
}) => {
  const id = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const tipRef = React.useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/naming-convention -- dynamic JSX tag.
  const Item = floating ? 'div' : 'span';
  const [open, setOpen] = React.useState<'closed' | 'transient' | 'pinned'>('closed');
  React.useEffect(() => {
    if (open === 'closed') return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen('closed');
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [open]);

  React.useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const tip = tipRef.current;
    if (open === 'closed' || !trigger || !tip) {
      return;
    }
    const update = () => {
      const anchor = trigger.getBoundingClientRect();
      const thread = trigger.closest('.pm-ws-thread')?.getBoundingClientRect();
      const margin = 8;
      const topEdge = Math.max(margin, thread?.top ?? 0);
      const bottomEdge = Math.min(window.innerHeight - margin, thread?.bottom ?? window.innerHeight);
      tip.style.visibility = anchor.height > 0 && (anchor.top < topEdge || anchor.bottom > bottomEdge) ? 'hidden' : '';
      const above = anchor.top - topEdge;
      const below = bottomEdge - anchor.bottom;
      const openBelow = below >= tip.scrollHeight || below >= above;
      const maxHeight = Math.max(0, openBelow ? below : above);
      tip.style.maxHeight = `${maxHeight}px`;
      const width = tip.offsetWidth;
      const x = Math.max(margin, Math.min(anchor.right - width, window.innerWidth - margin - width));
      const y = openBelow ? anchor.bottom : anchor.top - tip.offsetHeight;
      tip.style.left = `${x}px`;
      tip.style.top = `${y}px`;
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [floating, open]);

  const reveal = () => setOpen(previous => previous === 'pinned' ? previous : 'transient');
  return (
    <Item className={floating ? 'pm-ws-turn-usage-item' : 'pm-ws-foot-item'} onMouseEnter={reveal}
      onMouseLeave={event => {
        if (!event.currentTarget.contains(document.activeElement)) {
          setOpen(previous => previous === 'pinned' ? previous : 'closed');
        }
      }}>
      <button ref={triggerRef} type="button" className={`pm-ws-foot-stat ${className}`.trimEnd()}
        aria-label={label} aria-describedby={id} aria-expanded={open !== 'closed'}
        onFocus={reveal} onBlur={() => setOpen('closed')}
        onClick={() => setOpen(previous => previous === 'pinned' ? 'closed' : 'pinned')}>
        {children}
      </button>
      {floating
        ? <div ref={tipRef} className="pm-ws-foot-tip pm-ws-usage-tip" role="tooltip" id={id} hidden={open === 'closed'}>{description}</div>
        : <span className="pm-ws-foot-tip" role="tooltip" id={id} hidden={open === 'closed'}>{description}</span>}
    </Item>
  );
};
