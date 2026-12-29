import * as React from 'react';

/**
 * In a sidebar a panel opens below what can be seen. It comes into view on the
 * press that opened it, and once more when its price has made it taller. A
 * panel that was open already moves nothing.
 */
export function useOpenedIntoView(panel: React.RefObject<HTMLElement>, pressedOpen: React.MutableRefObject<boolean>, filled: boolean): void {
  React.useLayoutEffect(() => {
    if (!pressedOpen.current) { return; }
    pressedOpen.current = !filled;
    panel.current?.scrollIntoView?.({ block: 'nearest' });
  }, [filled, panel, pressedOpen]);
}
