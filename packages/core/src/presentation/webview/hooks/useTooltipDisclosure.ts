import * as React from 'react';

/** A status explanation opens on hover or focus and can be held open by a press. */
export function useTooltipDisclosure() {
  const [open, setOpen] = React.useState<'closed' | 'transient' | 'pinned'>('closed');
  React.useEffect(() => {
    if (open === 'closed') {
      return;
    }
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen('closed');
      }
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [open]);

  const reveal = () => setOpen(previous => previous === 'pinned' ? previous : 'transient');
  const hideOnLeave = (event: React.MouseEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(document.activeElement)) {
      setOpen(previous => previous === 'pinned' ? previous : 'closed');
    }
  };
  const close = () => setOpen('closed');
  const toggle = () => setOpen(previous => previous === 'pinned' ? 'closed' : 'pinned');

  return { open, reveal, hideOnLeave, close, toggle };
}
