# Feature #71: A Dropped Trailer Shows in the Thread, and the Helper Repairs Failed Requests

**Date Identified:** 2026-12-04
**Status:** Built in the 2.18 bundle's lane B (`epic/workshop-trailer-repair`, slices 1–3: PRs #401, #408, #413; ADR 2026-12-04 D1–D10); in `release/v2.18.0` through release PR #417 (merge 4cf5e96); slice 3 (H5) deferred to a [follow-up](../feature-helper-persona-asks-repair/README.md). H7 merged into `release/v2.18.0` through PR #383 (2026-12-04, merge `4145778`). Medium. H1a, H1b, the trailer warning's shape and H2–H10 decided by Okey on 2026-12-04; H3 leaves room for a confidence-scored auto-send later, and slice 3 (H5) is deferred until after the live pass. One more helper policy (ADR 2026-11-05), one engine seam, and a third directed-run kind beside edit offers and results delivery.
**Epic:** [epic-workshop-trailer-repair-2026-12-04](../../epics/epic-workshop-trailer-repair-2026-12-04/README.md) (2.18 bundle, 2026-12-04).
**Leans decided (Okey, 2026-12-04):** "yes on all": H2–H10 as written below. **H3 keeps the door open:** "leave the door open for future auto bc we may give a confidence score back from helper agent then auto based on that". So the host doesn't run a suggestion in 2.18, but the design mustn't rule it out: the helper's reply format and the directed run should leave room for a later confidence score that could let the host send a high-confidence fix on its own. **Slice 3 (the persona asks, H5)** becomes a follow-up after the live pass, the orchestrator's lean, taken in the same yes.
**Priority:** Medium. Okey has seen this in use with Passage Search: the persona says "I'm running the passage search now…" and nothing happens.
**Origin:** Okey, 2026-12-04:

> helper agent is expanded to allow a persona to correct a tool call. I noticed some models were occasionally having trouble calling passage search, opening a file, etc, even after several turns of me telling it that it failed. It'd be cool if the persona could pass its attempt to the helper agent and it passes back the correct request with commentary.

> trailers are the most problematic bc nothing happens and persona talk like something happened so the user is confused.. example: "im running the passage search now.." and that's it. I think if a trailer is dropped (i know that's the end of the turn) the user should see a warning and button(s) in the chat maybe centered that asks the model to try again (helper agent data included) or dismiss. if tried again, and only trailer response just append to original bubble without all the retries and asks on the screen.. if the model also chats with the retry then just show new bubbles.

## What exists (checked on `release/v2.18.0`)

- **Two kinds of request fail, and they fail differently:**
  - **A capability call** (`resource.read`, `transcript.search`, …) fails *inside* the run. `WorkshopCapabilityXmlCodec` rejects it, and the engine's correction path (`AgentRunEngine.recoverInvalidRequest`) sends fixed host words (`invalidRequestInstruction`) and lets the persona try again, up to `maxCorrectionTurns`. The writer sees only a delay, or at the end "The assistant could not complete its tool request…".
  - **A trailer** (Passage Search, Category Search, file edits, memory notes, context paths, to-do status, go-to, highlights) fails *after* the run. It's settled when the reply commits; a bad frame is dropped and counted in `trailerOutcomes`, which the webview never sees (`workshopTurnForWebview` strips it). The persona hears of it only in its next message (`<workshop-trailer-outcomes>`), and only if the writer sends one.
- **Worse than silence: the bubble can claim a dropped trailer happened.** A reply whose only content was a trailer gets a host line (`workshopTrailersOnlyReplyLine`). For Passage Search, Category Search, file edits, memory, context paths and to-dos, the line is chosen from the frames *found*, not the ones kept (`WorkshopRunCompletion`, `kinds`). So a reply that was only a dropped Passage Search frame reads "Asked for a passage search." with no card. Reactions, go-to and highlights already name only what landed.
- **A misspelled tag is never found.** The extractor matches exact trailer names only (`findWorkshopReplyTrailerFrames`), so `<prose-minion-passage_search>` or `<passage-search>` is neither a card nor a drop: nothing tells anyone.
- **A trailer written as a call** (`<prose-minion-tool-call>` with an operation like `passage.search`) is a capability rejection, an unknown operation, and gets the generic correction words, which don't say Passage Search is a trailer.
- **The helper agent** runs small model jobs as policies (`HELPER_TASK_POLICIES`: `memory-draft`, `project-locations`). It proposes and never writes, has no tools, decodes its reply exactly, and runs on the cheap `helper` model scope.

## Idea

### Slice 1: a dropped trailer shows in the thread (Okey's design)

1. **The bubble names only what landed** (H7). A dropped frame no longer earns "Asked for a passage search." or "Proposed an edit to a project file." The host line is chosen from what was kept, as reactions, go-to and highlights already are; a reply of nothing kept reads "Replied without a message." Retained history keeps the reply's intent, as today.
2. **A warning under the reply, centered** (H1b), like the thread's other host lines: what didn't work, in host words ("Jill's passage search couldn't run: "drafts" isn't one of your context groups."), with **Try again** and **Dismiss**.
   - Derived from the reply's `trailerOutcomes`, never stored: the webview gets a display view (the kind, counts and the reason's fixed phrase from `workshopTrailerOutcomeWords`), never the frame's text.
   - **Which kinds warn** (H8): every kind that would have made a card or a change, so all but reactions. A dropped reaction stays silent.
3. **Try again** is the writer's press, a directed run (`WorkshopDirectedRun`'s third kind, beside an edit offer's press and results delivery). The persona is asked again with the helper's data:
   - the dropped frame as the persona wrote it (bounded), and the host's reason;
   - host-computed "Did you mean…" names for an unknown group or file (H4);
   - the helper's corrected trailer, checked by the production codec and settlement (H2), with a one-line "What changed".
4. **How the answer draws** (Okey's rule):
   - **Trailers only:** the card lands in the original bubble. The ask and the retry turn don't draw.
   - **Trailers and prose:** new bubbles, as any reply.
   - **Dropped again:** the warning comes back under the reply, Try again included. Each press is one attempt; there is no automatic retry.
   - **Stored honestly:** the ask and the answer are their own turns in the ledger, so Rewind, retained history and the provider conversation stay true; only the drawing merges, as a split reply's parts are drawn. Transcript export shows one event line for the retry.
5. **Try again is offered while the reply is the room's latest** (H9). Once the writer sends something else, the warning keeps only Dismiss, and the persona hears of the drop in that next message, as today. A drop no retry can fix (the feature's setting is off) offers only Dismiss.
6. **Dismiss** is the writer's answer, kept on the turn, optional and exact (no `schemaVersion` bump), and never told to the persona.
7. **Misspelled tags count as drops** (H10): a tag at the tail whose name folds (case, `-`, `_`, the `prose-minion` prefix) to a trailer's name is recorded as that kind's `malformed`, so it warns too.

### Slice 2: failed tool calls, automatically (H1a)

8. **A rejected capability call:** the correction turn the persona already gets carries "A corrected request, checked by the host:" with the call and a one-line "What changed", under the existing host words. No turn of its own; the writer still sees only the delay.
9. **A trailer written as a call:** when the unknown operation names a trailer kind (`passage.search`, `file.edit`, …), host code says it's a trailer and shows that trailer's form, with no model call.

### Slice 3: the persona asks (H5)

10. **Okey's first version:** a persona-callable operation (name open) that sends its own attempt to the helper and gets back the corrected request with commentary, as evidence. Second to the automatic paths, since a model that can't form a trailer may not form this call either.

### Every slice

- **What the helper is given:** the failed text (bounded), the codec's or settlement's reason, that operation's or trailer's grammar section from its prompt file, and the names host code found. Never file contents, the conversation or the writer's text.
- **Logs** carry the kind, the reason, the outcome (suggested, not decodable, not needed) and counts, never the frame's text.

## Design

[On-screen design](design.md) for slice 1. Okey approved it on 2026-12-04, as drawn: "these look good! approved!"

- **The warning is a centered host line under the reply,** with Try again and Dismiss on the full tab's button tokens.
- **Try again keeps its place while the persona is asked.** A request-only answer puts its card in the original bubble; an answer with prose draws a request line and a new bubble.
- **It draws H7–H10 as decided,** and settles four questions as drawn: the warning uses fixed words and never names the bad group or file (its Q1, so ADR 2026-11-17 D14 stands); a hidden retry's usage counts in the original bubble's line; Rewind cuts after the retry's answer; Dismiss leaves no mark.

## Decisions

| # | Question | Decision or lean |
|---|---|---|
| H1a | Tool calls: automatic, or the persona asks? | **Decided (Okey, 2026-12-04, with Ada's lean):** automatic, inside the correction turn the run already takes. |
| H1b | Trailers: how does a drop reach anyone? | **Decided (Okey, 2026-12-04):** a centered warning in the thread with Try again (helper data included) and Dismiss. A trailer-only retry lands in the original bubble with the asks hidden; a retry with prose draws new bubbles. (Ada's first lean, the correction riding the next message's outcomes frame, only reached the persona once the writer wrote again and left the writer seeing nothing.) |
| H2 | Can a suggestion reach the persona unchecked? | No. It must decode through the same codec, and a trailer pass the same settlement, as the real request. |
| H3 | Does the host run a corrected request itself? | No. The persona sends it, so every request stays the persona's, and a changed file or group is its choice. |
| H4 | A model for names? | No. Nearest configured names by host code ("Did you mean chapters/ch07.md?"). The helper fixes form. |
| H5 | Name of the persona-invoked operation | Open; not `help.*`, which is the Prose Minion help reference. |
| H6 | A setting? | `proseMinion.workshop.toolCallRepair` (`auto`, `off`), on by default, for the helper's part: one small call on the helper's model per failure. The warning itself has no setting. |
| H7 | The host line for a dropped trailer | Names only what landed, from slice 1. This fixes a bug on its own, so it can ship before the rest of slice 1. |
| H8 | Which trailer kinds warn? | All but reactions. |
| H9 | Try again after the room moves on? | No; the warning keeps Dismiss only. A card landing in a reply far up the thread is easy to miss. |
| H10 | Misspelled trailer tags | Folded name matches count as that kind's `malformed`, so they warn. A reply that promises an action and holds no frame at all can't be detected without a model; revisit if the live pass shows it's common. |

## How it fits the engine and the room

- **The engine gets one seam, never a branch:** `invalidRequestInstruction` may return a promise, so the Workshop's capability can ask the helper inside it. `AgentRunEngine` names no feature and no operation (`boundaries.test.ts`).
- **The retry is a directed run,** like an edit offer's press: ids only from the webview (`turnId`, `roomRevision`, a `requestId`), the host finds the reply and its outcomes in the ledger, and `completeWorkshopRun` settles the answer's trailers as any reply's. A Rewind that cuts the retry brings the warning back, with nothing to repair.
- **The helper stays the helper:** a new `tool-call-repair` policy with its prompt section, an exact decoder, bounds in `PROMPT_BUDGETS.helper`, and a worked example that decodes through the production codec.

## Completion criteria

- [x] A reply of only dropped trailers reads "Replied without a message.", never a line claiming the request (H7, PR #383: `WorkshopTrailersOnlyHostLine.test.ts`).
- [x] A dropped trailer draws the warning with Try again and Dismiss, in host words; reactions don't warn (slices 1–2: `WorkshopTrailerWarningView.test.ts`, `WorkshopTrailerWarning.test.tsx`, `WorkshopTrailerWarningHandler.test.ts`).
- [x] Try again asks the persona with the dropped frame, the reason, host names and a checked suggestion; an undecodable suggestion is never shown (slice 2: `WorkshopRoutes.trailerRetry.test.ts`, `WorkshopTrailerFrameHelperService.test.ts`, `WorkshopTrailerNearNames.test.ts`, `WorkshopRepairSkeleton.test.ts`).
- [x] A trailer-only retry lands in the original bubble and the asks don't draw; a retry with prose draws new bubbles; a second drop warns again (slice 2: `workshopTrailerRetryDrawing.test.ts`).
- [x] Misspelled trailer tags warn (slice 1: `workshopReplyTrailerFold.test.ts`).
- [x] A rejected call's correction carries a checked corrected call; a trailer written as a call gets that trailer's form (slice 3: `WorkshopCapabilityCorrection.test.ts`, `workshopTrailerForms.test.ts`).
- [x] The host never runs a suggestion (slice 2's H3 test, slice 3's `AgentRunEngine.test.ts`). Logs carry kinds, reasons and counts only (`WorkshopTrailerFrameHelperService.test.ts`, `WorkshopCapabilityCorrection.test.ts`).
- [x] Help ("When a persona's request doesn't go through", "Try again on a request") and `AGENTS.md` (**Workshop Trailer Outcomes**, **Workshop Native Tool Calls**, **Helper Agent**).
- Slice 3 (H5, the persona asks) is deferred: [follow-up note](../feature-helper-persona-asks-repair/README.md).

## Related files

- `packages/core/src/application/services/workshop/WorkshopRunCompletion.ts` (`kinds`, the host line)
- `packages/core/src/utils/workshopReplyControls.ts` (`workshopTrailersOnlyReplyLine`), `workshopReplyTrailerFrames.ts`
- `packages/core/src/application/services/workshop/trailerOutcomes/`, `shared/constants/workshopTrailerOutcomeWords.ts`
- `packages/core/src/infrastructure/api/orchestration/AgentRunEngine.ts` (`recoverInvalidRequest`), `AgentRunContracts.ts`
- `packages/core/src/application/services/workshop/WorkshopCapabilityXmlCodec.ts`, `WorkshopPersonaCapability.ts`
- `packages/core/src/infrastructure/api/services/helper/` (`HELPER_TASK_POLICIES`)
- [ADR 2026-11-05](../../../docs/adr/2026-11-05-helper-agent.md); [ADR 2026-11-17](../../../docs/adr/2026-11-17-everyday-conveniences-round-two.md) D13–D15 (trailer outcomes); [ADR 2026-11-10](../../../docs/adr/2026-11-10-workshop-reply-edit-actions.md) (directed runs)
