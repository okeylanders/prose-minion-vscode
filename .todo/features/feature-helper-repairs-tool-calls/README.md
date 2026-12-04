# Feature #71: The Helper Repairs a Persona's Failed Tool Call

**Date Identified:** 2026-12-04
**Status:** Idea. Medium. H1 decided (Okey, 2026-12-04, with Ada's lean); H2–H6 are Ada's leans, open. A helper task under ADR 2026-11-05 (one more policy), plus one engine seam.
**Priority:** Medium
**Origin:** Okey, 2026-12-04: "helper agent is expanded to allow a persona to correct a tool call. I noticed some models were occasionally having trouble calling passage search, opening a file, etc, even after several turns of me telling it that it failed. It'd be cool if the persona could pass its attempt to the helper agent and it passes back the correct request with commentary."

## What exists (checked on `release/v2.18.0`)

- **Two kinds of request can fail, and they fail differently:**
  - **A capability call** (`resource.read`, `transcript.search`, …) is checked by `WorkshopCapabilityXmlCodec`. A rejected call takes the engine's correction path (`AgentRunEngine.recoverInvalidRequest`): the persona gets `capability.invalidRequestInstruction(rejection)`, fixed host words, and tries again, up to `maxCorrectionTurns`. Then the reply ends with "The assistant could not complete its tool request…".
  - **A trailer** (Passage Search's `<prose-minion-passage-search>`, file edits, highlights…) is settled when the reply commits. A bad frame is dropped and counted, and the persona hears it the next turn through `<workshop-trailer-outcomes>`, as a closed reason.
- **A call can also pass the codec and still miss:** a path or group the catalog doesn't have ("opening a file"). That's a refusal in the result, not a rejection.
- **The helper agent** runs small model jobs as policies (`HELPER_TASK_POLICIES`: `memory-draft`, `project-locations`). It proposes and never writes, has no tools, and decodes its reply exactly. It runs on the cheap `helper` model scope.

## Idea

1. **When a request fails, the host asks the helper for a corrected one** (H1):
   - **A rejected capability call:** before the correction turn, so the correction message carries "A corrected request, checked by the host:" with the call, then a one-line "What changed", under the existing host words.
   - **A dropped trailer frame:** the next turn's `<workshop-trailer-outcomes>` line for that frame carries the corrected trailer the same way.
2. **The helper's suggestion is checked by the production codec** before the persona sees it (H2). One that doesn't decode is never shown; the persona gets today's words alone.
3. **The persona sends it, never the host** (H3). The call stays the persona's own: the helper may have picked a different group or file, and "What changed" says so.
4. **Wrong names are fixed by host code first, no model** (H4): a path or group the catalog doesn't have gets "Did you mean…" with the nearest configured names, computed deterministically. The helper handles form: the XML, fields, attributes, the operation's grammar.
5. **What the helper is given:** the failed text (bounded), the codec's reason, that operation's or trailer's grammar section from its prompt file, and for name faults the nearest names host code found. Never file contents, the conversation or the writer's text.
6. **Okey's version, a persona asks for it** (H5): a `repair.call` operation (name open) the persona can send its attempt to, getting the corrected call and commentary as evidence. Useful when the persona knows it's stuck. But a model that can't form a Passage Search trailer may also fail to form this call, so the automatic path comes first.
7. **Logs** carry the operation, the fault kind and the outcome (suggested, not decodable, not needed), never the text.

## Decisions

| # | Question | Decision or lean |
|---|---|---|
| H1 | Automatic, or the persona asks? | **Decided (Okey, 2026-12-04, with Ada's lean):** automatic on the first rejection of a call, and on a dropped trailer, since the models that need it most are the ones least able to ask. H5's persona-invoked call is a second slice. |
| H2 | Can a suggestion reach the persona unchecked? | No. It must decode through the same codec the real request goes through. |
| H3 | Does the host run the corrected call itself? | No. The persona resends it, so every call stays the persona's, and a changed file or group is its choice. |
| H4 | Model for names? | No. Nearest configured names by host code ("Did you mean chapters/ch07.md?"). The helper only fixes form. |
| H5 | Name of the persona-invoked operation | Open; not `help.*`, which is the Prose Minion help reference. |
| H6 | A setting? | On by default, with `proseMinion.workshop.toolCallRepair` (`auto`, `off`), since it's one small call on the helper's cheap model per failure. |

## How it fits the engine

- **The engine gets one seam, never a branch:** `invalidRequestInstruction` may return a promise, so the Workshop's capability can ask the helper inside it. `AgentRunEngine` names no feature and no operation (`boundaries.test.ts`).
- **The repair spends no correction turn of its own.** It enriches the turn the persona already gets.
- **The helper stays the helper:** a new `tool-call-repair` policy with its prompt section, an exact decoder, bounds in `PROMPT_BUDGETS.helper`, and a worked example that decodes through the production codec.

## Completion criteria

- [ ] A rejected call's correction message carries a codec-checked corrected call and what changed; an undecodable suggestion is never shown (tests).
- [ ] A dropped trailer's outcome line carries a checked corrected trailer (tests).
- [ ] Unknown paths and groups get host-computed "Did you mean" names, with no model call (tests).
- [ ] The persona's resend is what runs; the host never runs a suggestion (test).
- [ ] Logs carry kinds and outcomes only (test). Help and `AGENTS.md`.

## Related files

- `packages/core/src/infrastructure/api/orchestration/AgentRunEngine.ts` (`recoverInvalidRequest`), `AgentRunContracts.ts`
- `packages/core/src/application/services/workshop/WorkshopCapabilityXmlCodec.ts`, `WorkshopPersonaCapability.ts`
- `packages/core/src/application/services/workshop/trailerOutcomes/` (the outcomes frame)
- `packages/core/src/infrastructure/api/services/helper/` (`HELPER_TASK_POLICIES`)
- [ADR 2026-11-05](../../../docs/adr/2026-11-05-helper-agent.md); [native tool calls](../feature-workshop-native-tool-call-adapter/README.md)
