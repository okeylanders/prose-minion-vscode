/**
 * The Material tab's Searched well, under Read in (ADR 2026-11-03 D11;
 * feature #57): each search a persona ran, oldest first.
 *
 * It records and never controls. Every row is a button that shows its card
 * in the thread; the full ask is on the card (S4). The rows are the host's,
 * derived from the whole ledger. A card outside the window is tagged
 * "earlier in thread"; while its earlier turns load the row is busy
 * (`loadingTurnId`), a second press does nothing, and Escape on it stops the
 * load (`onCancelLoad`), as a bookmark's row does.
 */

import * as React from 'react';
import { Icon } from '@components/shared/Icon';
import type { IconName } from '@components/shared/Icon';
import type { WorkshopSearchedKind, WorkshopSearchedRow } from '@messages';
import { participantIdentityColorIndex } from '@utils/contextBudget';
import { formatReadInTime } from '@utils/workshop/contextSources';
import {
  WORKSHOP_SEARCHED_KIND_LABELS,
  workshopSearchedFoundLine,
  workshopSearchedOmittedLine
} from '@utils/workshop/searchedWell';

export interface WorkshopSearchedPanelProps {
  rows: readonly WorkshopSearchedRow[];
  /** Earlier searches the host left out. */
  omitted: number;
  /** Shows a row's card: in the window, or through the earlier-turns jump. */
  onOpen: (row: WorkshopSearchedRow) => void;
  /** The turn whose earlier turns are loading, while they load. */
  loadingTurnId?: string;
  /** Stops that load. */
  onCancelLoad?: () => void;
}

const KIND_ICONS: Record<WorkshopSearchedKind, IconName> = {
  // eslint-disable-next-line @typescript-eslint/naming-convention -- WorkshopSearchedKind ids are kebab-case protocol literals.
  'passage-search': 'search',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- WorkshopSearchedKind ids are kebab-case protocol literals.
  'category-search': 'grid',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- WorkshopSearchedKind ids are kebab-case protocol literals.
  'session-search': 'history'
};

export const WorkshopSearchedPanel: React.FC<WorkshopSearchedPanelProps> = ({ rows, omitted, onOpen, loadingTurnId, onCancelLoad }) => {
  const idPrefix = React.useId();
  return (
    <section className="pm-ws-block pm-ws-readin pm-ws-searched" aria-label="Searched">
      <div className="pm-ws-block-head pm-ws-readin-head">
        <div className="pm-ws-eyebrow">
          <Icon name="search" size={12} /> Searched
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="pm-ws-readin-empty">
          When a persona runs a Passage Search, a Category Search or a session search, it shows here.
        </p>
      ) : (
        <>
          {omitted > 0 ? <p className="pm-ws-readin-empty">{workshopSearchedOmittedLine(omitted)}</p> : null}
          <ul className="pm-ws-readin-list">
            {rows.map((row, index) => {
              const kind = WORKSHOP_SEARCHED_KIND_LABELS[row.kind];
              const metaId = `${idPrefix}-meta-${index}`;
              const loading = loadingTurnId === row.turnId;
              return (
                <li key={`${row.kind}-${row.turnId}`}>
                  <button
                    type="button"
                    className="pm-ws-readin-row pm-ws-readin-row-action pm-ws-searched-row"
                    aria-label={`Show the card for ${kind}: ${row.ask}`}
                    aria-describedby={metaId}
                    aria-busy={loading || undefined}
                    aria-disabled={loading || undefined}
                    onClick={() => {
                      if (!loading) {
                        onOpen(row);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (loading && event.key === 'Escape' && onCancelLoad) {
                        event.preventDefault();
                        onCancelLoad();
                      }
                    }}
                  >
                    <span className={`pm-ws-readin-icon pm-ws-searched-icon-${row.kind}`} aria-hidden="true">
                      <Icon name={KIND_ICONS[row.kind]} size={13} />
                    </span>
                    <span className="pm-ws-readin-text">
                      <span className="pm-ws-readin-label pm-ws-searched-ask" title={row.ask}>{row.ask}</span>
                      <span className="pm-ws-searched-meta" id={metaId}>
                        <span className="pm-ws-readin-meta pm-ws-searched-part">{kind} · {workshopSearchedFoundLine(row)}</span>
                        <span className="pm-ws-readin-meta pm-ws-searched-part">
                          {formatReadInTime(row.at)}{' · '}
                          <span
                            className={`pm-context-budget-dot pm-context-budget-dot-${participantIdentityColorIndex(row.personaId)}`}
                            aria-hidden="true"
                          />
                          by {row.byLabel}
                        </span>
                        {loading || !row.inWindow ? (
                          <span className="pm-ws-readin-meta pm-ws-searched-part pm-ws-searched-outside">
                            {loading ? 'loading earlier turns…' : 'earlier in thread'}
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span className="pm-ws-readin-trail" aria-hidden="true">
                      <Icon name="link" size={13} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
};
