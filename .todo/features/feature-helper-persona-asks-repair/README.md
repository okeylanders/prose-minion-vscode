# Feature: A Persona Asks the Helper to Repair Its Own Request

**Date Identified:** 2026-12-04
**Status:** Follow-up from #71. Deferred until after the 2.18 live pass (Okey, 2026-12-04). Not started; the name is open.
**Priority:** Low
**Origin:** Okey's first version of #71, item 10 ([feature #71](../feature-helper-repairs-tool-calls/README.md), slice 3, H5). Recorded by `epic-workshop-trailer-repair-2026-12-04`'s closing work, as [ADR 2026-12-04](../../../docs/adr/2026-12-04-workshop-trailer-repair.md) D11 says.

## Problem

#71 built the automatic paths. A dropped trailer warns the writer, and Try
again sends the persona the dropped frame, the reason, host names and a
checked suggestion (D4–D8). A rejected capability call's correction can carry
a checked corrected call (D9, D10). The persona itself still can't ask for
help: it can't say "here is what I tried; what's wrong with it?" before the
host rejects anything.

The automatic paths were built first on purpose: a model that can't form a
trailer may not form a call that asks about one either. The live pass should
show whether that is so before anything is built here.

## Idea

A persona-callable operation that sends the persona's own attempt (a
trailer or a capability call) to the helper's `tool-call-repair` task and
returns the corrected request with a one-line "What changed", as evidence.

- **The name is open** (H5). It is not `help.*`, which is the Prose Minion
  help reference.
- **It joins `WORKSHOP_CAPABILITY_OPERATIONS`** and every family switch
  (ADR 2026-11-17 D16). It is private and unpublishable, composed for host
  and guest only, never a tool sidecar.
- **It reuses D8's task and rules unchanged.** The helper sees only the
  attempt's skeleton (`WorkshopRepairSkeleton`). Its answer is refilled, then
  checked by the same extractor and settlement
  (`WorkshopTrailerSuggestionCheck`) or the capability codec. The host never
  runs or sends what comes back; the persona resends it.
- **`proseMinion.workshop.toolCallRepair`** turns it off with the rest.
- **Logs** carry the kind, the reason, the outcome and counts, never the
  attempt's text.

## Before building

- Read the live pass's notes on Try again and the capability correction
  (`.todo/epics/epic-workshop-trailer-repair-2026-12-04/live-pass.md`). If
  personas recover through the automatic paths, this may not be worth an
  operation.
- Write the decision as an amendment to ADR 2026-12-04 D11 first.

## Related files

- `packages/core/src/infrastructure/api/services/helper/` (`tool-call-repair` policy)
- `packages/core/src/application/services/workshop/trailerOutcomes/` (`WorkshopRepairSkeleton`, `WorkshopTrailerSuggestionCheck`, `WorkshopTrailerFrameHelperService`)
- `packages/core/src/application/services/workshop/WorkshopCapabilityCorrection.ts`
- `packages/core/src/application/services/workshop/WorkshopPersonaCapability.ts`
- `packages/core/resources/system-prompts/workshop-personas/` (a grammar file for the operation, with its sync test)

## Completion criteria

- [ ] The live pass's evidence says whether it is needed, and an ADR amendment decides the operation and its name.
- [ ] The operation is in `WORKSHOP_CAPABILITY_OPERATIONS`, every family switch and `WORKSHOP_NATIVE_CALL_FIELDS`; it is not publishable (tests).
- [ ] It returns only an answer the production check accepts; anything else is answered in host words (tests).
- [ ] The host never runs or sends the answer (test). Logs carry kinds, reasons and counts only (test).
- [ ] Its grammar is taught, with a sync test that decodes every taught form; help and `AGENTS.md` are updated.
