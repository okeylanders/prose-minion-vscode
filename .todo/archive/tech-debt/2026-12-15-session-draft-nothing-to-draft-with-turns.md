# Save session says "Nothing to draft from yet" in a room that plainly has a conversation

**Date:** 2026-12-15
**Status:** **Resolved** in 2.20 by [#496](https://github.com/okeylanders/prose-minion-vscode/pull/496) (`c02fba9`, 2026-12-15): one shared `workshopSessionDraftStatus` for the host, the room view and the sheet's ask-on-open; a Tools run with a public report or synthesis counts; private instrument turns are skipped; the nothing-to-draft answer says why; Suggest stays. The cause was confirmed by Okey, and the release reviewer approved with no findings.
**Priority:** Medium (a writer-visible failure of a 2.18 feature; no data at risk)
**Found by:** Okey, 2026-12-15: "after a long period of time in a new workshop tab (like overnight) … when I go to save it for the first time with a name the auto naming and summary feature doesn't work. Even when I click suggest." With a screenshot (not stored here because it shows the manuscript). In it:
- the Save session sheet's Summary reads "Nothing to draft from yet: the helper drafts once you and a persona have each said something";
- the sheet's own snapshot list says the room holds 5 complete turns, with Jill as host and a Dialogue & Beats instrument in the room;
- above the sheet are a Dialogue & Beats report card, with "Talk directly to Dialogue & Beats" among its actions, and a long reply from Jill.

**Release review** · [#496](https://github.com/okeylanders/prose-minion-vscode/pull/496) targets `release/v2.20.0`. See the [manual pass](../releases/v2.20.0-bundle-handoff.md#standalone-fix-for-save-session) and [Save session screenshots](https://github.com/okeylanders/prose-minion-vscode/blob/f91cce29129364f22e2adee5821f4dd00f22f6b9/docs/pr-reviews/evidence/workshop-session-draft-tools/README.md).

## Problem

The words come from the host's answer `nothing-to-draft` (`WorkshopSessionDraftHandler.handleRequest`). The host decides with `workshopSessionHasExchange(facts.turns)` (`sessionDraft/WorkshopSessionDraftInput.ts`) over the room's whole ledger, read through the transcript projection (`projectWorkshopTranscriptTurn`).

That rule counts only:
- **on the writer's side,** a public writer message (`turn.kind === 'message'`, not `direct_tool_message`);
- **on the persona's side,** a public host or guest reply.

So a room whose conversation came through the instruments has nothing the rule counts. That covers a Tools run on the excerpt (a "direct run" event), a tool's report, a persona's synthesis of that run, and "Talk directly to <instrument>" (`direct_tool_message` and `direct_tool_response`, marked private). The host answers `nothing-to-draft` while the screen shows a full conversation.

Three things make it worse:
1. **The two sides use different rules.** The webview's `workshopTurnsHoldExchange` (`utils/workshop/workshopSessionDraftSheet.ts`), which decides whether the sheet asks when it opens, counts any writer `message` turn, private or not. The host's projection excludes private turns and turns with no text. So the sheet can ask on opening and get "nothing to draft" back.
2. **Suggest disappears.** `workshopTopicsLine` returns no control for `nothing-to-draft`, so after one refusal the writer can't ask again from the sheet.
3. **The words contradict the screen.** "Once you and a persona have each said something" is wrong when a persona plainly has.

**Why "overnight"?** Likely incidental. Long sessions are where a room tends to start with a Tools run or an instrument and continue from there. A second hypothesis to rule out: an overnight extension-host restart or webview revival that left the tab's host room different from the turns on screen. The context meter in the screenshot (133K tokens on Jill's conversation) argues against it, since the host's room plainly holds the history.

## Recommendation

- **Confirmed by Okey** (2026-12-15): no message was typed in that room.
- **One rule for both sides.** Move "does this room have something to draft from" into one pure function, used by the webview's ask-on-open and the host's check, so they can't disagree.
- **Widen what counts, deliberately:**
  - a writer's Tools run counts as the writer's side;
  - a tool's public report or a persona's synthesis counts as the reply side.

  Keep private instrument conversations out of the helper's input: they stay private, as in export and recall. A room that has only private turns says so.
- **Honest words, and Suggest stays.** When there truly is nothing, say why ("Only tool runs so far…" or "Only private messages with an instrument…"), and keep "Suggest a draft" so the writer can ask again after the next message.
- **Tests:** a room that is only a tool run and a persona's synthesis drafts; a room with only private instrument turns says why; the webview and the host agree on a table of room shapes.

## Related Files

- `packages/core/src/application/handlers/domain/workshop/WorkshopSessionDraftHandler.ts`
- `packages/core/src/application/services/workshop/sessionDraft/WorkshopSessionDraftInput.ts`
- `packages/core/src/application/services/workshop/transcript/WorkshopTranscript.ts` (`projectWorkshopTranscriptTurn`, `privateWith`)
- `packages/core/src/presentation/webview/utils/workshop/workshopSessionDraftSheet.ts` (`workshopTurnsHoldExchange`, `workshopTopicsLine`)
- `packages/core/src/presentation/webview/WorkshopApp.tsx` (`draftsOnOpen`)
- The 2.18 session name and summary epic (#3, #18)

## Completion Criteria

- Okey's room shape drafts a name and topics, or the sheet says exactly why it can't.
- The webview and the host share one rule.
- Suggest stays available after "nothing to draft".
