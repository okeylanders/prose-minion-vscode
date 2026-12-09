/**
 * Close a popover on a press outside its element or on Escape, while it is
 * open: the composer's add menu. Listens on the document only while `open`.
 */

import * as React from 'react';

export function useCloseOnOutsideOrEscape(open: boolean, ref: React.RefObject<HTMLElement>, close: () => void): void {
  React.useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        close();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, ref, close]);
}
