/**
 * A reply's footer (ADR 2026-11-10 U1; epic Slice 3): one row under the
 * action row. At the left, what the persona offers to do next: a quiet lead
 * "As edits" and the edit-offer chips (fixes, then rewrites: one chip, or
 * one per alternative version the offer names), then the
 * persona's widget recommendation chip, which lives here now. At the right,
 * the reaction corner, composed as it is.
 *
 * - **No bubble gains a row.** The row wraps: in a narrow column the offers
 *   take the first line and the corner sits under them at the right.
 * - **Drawn from the host's view only** (U5): an offer the host did not send
 *   is not drawn, and there is no lead without one.
 * - **An empty footer takes no row:** with no offer, no widget chip and an
 *   empty corner (a tool report nobody reacted to), the row is hidden. The
 *   corner stays mounted inside it, as its own focus rules need.
 * - **One group** (U6) named for the persona holds the edit chips. Tab order
 *   is the DOM's: the action row above, these offers, then the reactions.
 */

import { STALE_ROOM_SEARCH_MESSAGE, type WorkshopRoomSearchNavigation } from '../WorkshopRoomSearchResults';
import type { WorkshopHighlightAction } from '@hooks/domain/workshop/useWorkshopHighlightAction';
import * as React from 'react';
import { WORKSHOP_EDIT_OFFER_KINDS, type WorkshopTurn } from '@messages';
import { Icon } from '@components/shared/Icon';
import { workshopEditOfferGroupLabel } from '@hooks/domain/workshop/editOffers/workshopEditOfferChipView';
import { isWorkshopReactableTurn } from '@shared/constants/workshopReactions';
import { type WorkshopReactionControls, WorkshopTurnReactionCorner } from '../reactions/WorkshopTurnReactions';
import { WorkshopEditOfferChip, type WorkshopEditOfferControls } from './WorkshopEditOfferChip';
import { workshopSavedSessionChipParts, type WorkshopSavedSessionOpenControls } from './WorkshopSavedSessionChip';

const WRITER = { kind: 'writer' } as const;

export interface WorkshopTurnFootProps {
  turn: WorkshopTurn;
  /** Absent reads as no offers drawn. */
  offers?: WorkshopEditOfferControls;
  onHighlightAction?: WorkshopHighlightAction;
  roomSearchNavigation?: WorkshopRoomSearchNavigation;
  /** The persona's widget recommendation chip, when the reply carries one. */
  widgetChip?: React.ReactNode;
  /** The reaction corner's controls; the corner is composed unchanged. */
  reactions?: WorkshopReactionControls;
  /** A persona's saved-session link (ADR 2026-12-04 D13): absent, no chip is drawn. */
  savedSessionOpen?: WorkshopSavedSessionOpenControls;
  wholeReplyReactionsOnly?: boolean;
}

// eslint-disable-next-line @typescript-eslint/naming-convention -- React components are PascalCase.
export const WorkshopTurnFoot: React.FC<WorkshopTurnFootProps> = ({
  turn, offers, widgetChip, reactions, onHighlightAction, roomSearchNavigation, savedSessionOpen, wholeReplyReactionsOnly = false
}) => {
  // Fixes, then rewrites, whatever order the reply declared them in (U1; PR #253 N1).
  const editOffers = offers && turn.personaLabel
    ? [...(turn.editOffers ?? [])].sort((left, right) =>
      WORKSHOP_EDIT_OFFER_KINDS.indexOf(left.kind) - WORKSHOP_EDIT_OFFER_KINDS.indexOf(right.kind))
    : [];
  const personaLabel = turn.personaLabel ?? '';
  const summary = turn.highlightSummary;
  const goTo = turn.goToTurn;
  const canGoTo = goTo && roomSearchNavigation?.canJump(goTo.ref);
  // A saved session's link: a chip in Go to message's place, and its line under the row (#70's design).
  const saved = savedSessionOpen ? workshopSavedSessionChipParts(turn, savedSessionOpen) : undefined;
  const hasOffers = !!goTo || !!saved || editOffers.length > 0 || !!widgetChip || (!!summary && !!onHighlightAction);
  const cornerDrawn = !!reactions && ((!wholeReplyReactionsOnly && isWorkshopReactableTurn(turn, WRITER))
    || reactions.reactionsOf(turn.id).some(reaction => reaction.part === undefined));
  return (
    <>
    <div className={`pm-ws-turn-foot${hasOffers || cornerDrawn ? '' : ' pm-ws-turn-foot-bare'}`}>
      {hasOffers && (
        <div className="pm-ws-turn-offers">
          {editOffers.length > 0 && offers && (
            <div className="pm-ws-offer-group" role="group" aria-label={workshopEditOfferGroupLabel(personaLabel)}>
              <span className="pm-ws-offer-lead" aria-hidden="true">
                <Icon name="pen" size={12} /> As edits
              </span>
              {editOffers.flatMap((offer) => offer.options
                // Alternative versions: a chip each, in the order declared (second addendum).
                ? offer.options.map((_label, option) => (
                    <WorkshopEditOfferChip
                      key={`${offer.kind}#${option}`}
                      turnId={turn.id}
                      personaLabel={personaLabel}
                      offer={offer}
                      option={option}
                      controls={offers}
                    />
                  ))
                : [(
                    <WorkshopEditOfferChip
                      key={offer.kind}
                      turnId={turn.id}
                      personaLabel={personaLabel}
                      offer={offer}
                      controls={offers}
                    />
                  )])}
            </div>
          )}
          {summary && onHighlightAction && (
            <div className="pm-ws-offer-group" role="group" aria-label={`Highlights · ${summary.title}`}>
              <span className="pm-ws-offer-lead">{summary.title} · {summary.count} {summary.count === 1 ? 'highlight' : 'highlights'}</span>
              <button className="pm-ws-offer" type="button" onClick={() => onHighlightAction('show', turn.id)}>Show</button>
              <button className="pm-ws-offer" type="button" onClick={() => onHighlightAction('clear', turn.id)}>Clear</button>
            </div>
          )}
          {goTo && (
            <button type="button" className="pm-ws-offer pm-ws-go-to-message" disabled={!canGoTo}
              title={canGoTo ? 'Show this message in the conversation' : STALE_ROOM_SEARCH_MESSAGE}
              onClick={() => roomSearchNavigation?.jump(goTo.ref)}>
              <Icon name="link" size={12} /> Go to message
            </button>
          )}
          {saved?.chip}
          {widgetChip}
        </div>
      )}
      {reactions && <WorkshopTurnReactionCorner turn={turn} controls={reactions} wholeReplyOnly={wholeReplyReactionsOnly} />}
    </div>
    {saved?.note}
    </>
  );
};
