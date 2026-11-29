import * as React from 'react';

interface WorkshopReplyGroupProps {
  parts: readonly string[];
  speaker: string;
  turnIdentity?: Readonly<Record<string, string>>;
  partClassName?: string;
  renderPart: (content: string, index: number) => React.ReactNode;
}

/** The turn has one navigation target. Its individual bubbles only group their own content and controls. */
// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function WorkshopReplyGroup({ parts, speaker, turnIdentity, partClassName, renderPart }: WorkshopReplyGroupProps) {
  return (
    <div className="pm-ws-turn-reply-group" role="group" aria-label={`${speaker} reply in ${parts.length} parts`}
      {...turnIdentity} tabIndex={turnIdentity ? -1 : undefined}>
      {parts.map((content, index) => (
        <div key={index} role="group" aria-label={`Part ${index + 1} of ${parts.length}`}
          className={`pm-ws-turn pm-ws-turn-assistant pm-ws-turn-reply-part${partClassName ? ` ${partClassName}` : ''}`}
          data-pm-reply-part={index}>
          {renderPart(content, index)}
        </div>
      ))}
    </div>
  );
}
