/**
 * Changes performed as the Save sheet and the row's editor draw them
 * (design table "Changes performed"): the host's own lines, file names as
 * code, read-only with no focus stop. None at all says so in one line.
 */

import * as React from 'react';
import type { WorkshopSessionChanges } from '@messages';
import { Icon } from '@components/shared/Icon';
import {
  WORKSHOP_SESSION_NO_CHANGES_YET,
  workshopSessionChangesLines,
  type WorkshopSessionChangeLine
} from '@shared/utils/workshopSessionChanges';

export interface WorkshopSessionChangesListProps {
  /** Undefined for a row from an index written before changes were counted. */
  changes: WorkshopSessionChanges | undefined;
}

function LineText({ line }: { line: WorkshopSessionChangeLine }): React.ReactElement {
  if (!line.files || line.files.length === 0) {
    return <span>{line.text}</span>;
  }
  const prefix = line.text.slice(0, line.text.indexOf(' to ') + ' to '.length);
  const names = line.files;
  const more = line.moreFiles ?? 0;
  return (
    <span>
      {prefix}
      {names.map((name, index) => (
        <React.Fragment key={name}>
          {index > 0 && (index === names.length - 1 && more === 0 ? ' and ' : ', ')}
          <code>{name}</code>
        </React.Fragment>
      ))}
      {more > 0 && ` and ${more} more`}
    </span>
  );
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionChangesList: React.FC<WorkshopSessionChangesListProps> = ({ changes }) => {
  const lines = changes ? workshopSessionChangesLines(changes) : [];
  if (lines.length === 0) {
    return (
      <p className="pm-ws-session-changes-none">
        {changes ? WORKSHOP_SESSION_NO_CHANGES_YET : 'Listed the next time this session is saved.'}
      </p>
    );
  }
  return (
    <ul className="pm-ws-session-changes">
      {lines.map((line) => (
        <li key={line.kind}><Icon name="check" size={13} /><LineText line={line} /></li>
      ))}
    </ul>
  );
};
