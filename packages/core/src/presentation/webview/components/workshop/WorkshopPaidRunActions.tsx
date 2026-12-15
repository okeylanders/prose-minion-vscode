import * as React from 'react';

/** A price is a read. The owner deduplicates it by room, card and scope. */
export function useWorkshopPaidEstimate(turnId: string, enabled: boolean, onEstimate: (turnId: string) => void): void {
  React.useEffect(() => {
    if (enabled) {
      onEstimate(turnId);
    }
  }, [enabled, onEstimate, turnId]);
}

export interface WorkshopPaidRunActionsProps {
  onRun?: () => void;
  onCancel?: () => void;
  onStop?: () => void;
  onEstimate?: () => void;
  disabled?: boolean;
  starting?: boolean;
  stopping?: boolean;
  estimateLabel?: string;
  className?: string;
}

/** The owner supplies the available actions. Stop remains usable during a long-running mutation. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React component
export function WorkshopPaidRunActions({
  onRun, onCancel, onStop, onEstimate, disabled = false, starting, stopping,
  estimateLabel = 'Check the price again', className = 'settings-button'
}: WorkshopPaidRunActionsProps) {
  const button = (action: string, label: string, onClick: () => void, off: boolean) => (
    <button type="button" data-action={action} className={className} onClick={onClick} aria-disabled={off || undefined} disabled={off}>
      {label}
    </button>
  );
  return <>
    {onRun && button('run', starting ? 'Starting…' : 'Run', onRun, disabled || !!starting)}
    {onEstimate && button('estimate', estimateLabel, onEstimate, disabled)}
    {onCancel && button('cancel', 'Cancel', onCancel, disabled)}
    {onStop && button('stop', stopping ? 'Stopping…' : 'Stop', onStop, !!stopping)}
  </>;
}
