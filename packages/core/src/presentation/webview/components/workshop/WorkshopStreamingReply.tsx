import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import { MarkdownRenderer } from '@components/shared/MarkdownRenderer';
import { StreamingContent } from '@components/shared/StreamingContent';
import { WorkshopReplyGroup } from './WorkshopReplyGroup';

interface WorkshopStreamingReplyProps extends Omit<React.ComponentProps<typeof StreamingContent>, 'content'> {
  parts: readonly string[];
  speaker?: string;
  modelLabel?: string;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React component.
export function WorkshopStreamingReply({ parts, speaker, modelLabel, ...stream }: WorkshopStreamingReplyProps) {
  if (parts.length < 2 || !speaker) {
    return (
      <div className="pm-ws-turn pm-ws-turn-assistant pm-ws-turn-live">
        <StreamingContent content={parts[0] ?? ''} {...stream} />
      </div>
    );
  }
  return (
    <WorkshopReplyGroup parts={parts} speaker={speaker} partClassName="pm-ws-turn-live"
      renderPart={(content, index) => index === 0 ? (
        <>
          <div className="pm-ws-turn-head">
            <span className="pm-ws-eyebrow">
              <Icon name="person" size={12} /> {speaker}
              {modelLabel && <span className="pm-ws-turn-model">· {modelLabel}</span>}
            </span>
          </div>
          <StreamingContent content={content} {...stream} />
        </>
      ) : <MarkdownRenderer content={content} className="pm-ws-turn-body" />}
    />
  );
}
