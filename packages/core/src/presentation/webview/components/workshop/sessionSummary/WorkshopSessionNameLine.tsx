/**
 * The name line under a sheet's name field (design "The name line"): what the
 * helper is doing with the name, and one control. A polite live region: it
 * speaks "Suggesting a name…" once, then its landing line once; a failure
 * says nothing (design "Accessibility").
 */

import * as React from 'react';
import { workshopNameLine, type WorkshopNameDraftState } from '@utils/workshop/workshopSessionDraftSheet';

export interface WorkshopSessionNameLineProps {
  id: string;
  state: WorkshopNameDraftState;
  onUndo: () => void;
  onUse: () => void;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopSessionNameLine: React.FC<WorkshopSessionNameLineProps> = ({ id, state, onUndo, onUse }) => {
  const line = workshopNameLine(state);
  // The region stays mounted, so its first words are announced.
  return (
    <p className="pm-ws-session-name-draft" id={id} role="status" hidden={line.kind === 'none'}>
      {line.kind === 'drafting' && (
        <><span className="pm-ws-session-draft-dot" aria-hidden="true" />{line.words}</>
      )}
      {line.kind === 'landed' && (
        <>
          {line.words}{' '}
          <button className="pm-ws-session-link" type="button" aria-label={line.controlName} onClick={onUndo}>{line.control}</button>
        </>
      )}
      {line.kind === 'offered' && (
        <>
          {line.words} <b>{line.name}</b>{' '}
          <button className="pm-ws-session-link" type="button" aria-label={line.controlName} onClick={onUse}>{line.control}</button>
        </>
      )}
    </p>
  );
};
