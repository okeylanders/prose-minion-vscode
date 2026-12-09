import * as React from 'react';

interface WorkshopThreadAutoscrollInput {
  threadRef: React.RefObject<HTMLDivElement>;
  holdScroll?: React.RefObject<boolean>;
  latestTurnId?: string;
  streamingContent: string;
  isRunning: boolean;
  errorMessage: string;
}

/** Follow actual thread growth without reacting to unrelated session snapshots. */
export const useWorkshopThreadAutoscroll = ({
  threadRef,
  holdScroll,
  latestTurnId,
  streamingContent,
  isRunning,
  errorMessage
}: WorkshopThreadAutoscrollInput): void => {
  React.useEffect(() => {
    const thread = threadRef.current;
    if (thread && !holdScroll?.current) {
      thread.scrollTop = thread.scrollHeight;
    }
  }, [threadRef, holdScroll, latestTurnId, streamingContent, isRunning, errorMessage]);
};
