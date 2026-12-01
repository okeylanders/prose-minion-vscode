# Persona Measures change runway

**Ready for implementation on the sprint branches.** The reviewer can start with this map and open the sprint documents for file-level changes and executable witnesses. The base is `265aa5208`. [Declared] The addendum delegates defaults through B2 and reserves integration to main for Okey.

## Change card

| Move | Ownership today [Observed] | Ownership after the slice [Proposed] |
|---|---|---|
| A1 | Passage Search owns the resolver used by two paid callers. | A neutral project scope reader freezes named sources for both callers and the new measures port. |
| A2 | A persona dispatches a closed union of typed XML and translated native calls. | A per-turn measure adapter owns decode, result admission and publication policy. |
| A3 | Metrics and Search own sidebar entry points to deterministic services. | The adapter uses the same service instances on frozen text and returns bounded pages. Host sentence and pause spans survive pagination. |
| B1–B2 | Readability estimates syllables for a score. | A separate host engine joins the measures port for phonetic evidence. Readability keeps its existing counter. |

The highest-risk changes are widening a narrowed group, publishing evidence from a cancelled reply, giving two callers different metric values, and putting the dictionary in the webview bundle. Each risk has a witness below. Okey's remaining product choices concern C and D. [Questions for Okey](questions-for-okey.md)

## Delta map

Which components own the path from a persona to its numbers? This file-level map uses `[>]` for a move, `[+]` for new code, `[~]` for an existing contract that widens and `[=]` for a preserved owner.

```text
apps/vscode-extension/src/extension.ts [~] builds the host ports
packages/core/src/
  application/services/passageSearch/PassageSearchScopeFiles.ts [>] projectScopes/ProjectScopeFiles.ts
  application/services/passageSearch/PassageSearchRequest.ts [>] scope union and checks into projectScopes/ProjectScope.ts
  application/services/workshop/measure/ [+] decodes, dispatches and fits evidence
  application/services/workshop/reads/WorkshopReadWindowFit.ts [=] measures rendered candidates
  application/services/workshop/WorkshopRoomAudience.ts [~] grants visibility after reply commit
  infrastructure/api/services/{measurement,search,resources}/ [=] owns figures and Settings comparison
  tools/measure/cadence/ [+] measures from pronunciations, tags and shared pause spans
  shared/types/workshopCapabilities.ts [~] names exact operations and request fields
```

**Runtime.** [Observed] In a paid search, the caller prices frozen sources, authorizes a run on the same plan, and owns delivery. [Proposed] When a persona asks for word search, the codec accepts a configured group or key, the room excerpt or a sent selection. One resolver call reads the authorized scopes. Search indexes each source separately. The adapter renders a complete page including its next call and measures that frame. The caller admits it or substitutes its context-limit notice. The ledger publishes admitted evidence when the participant reply commits. A guest's catch-up reads that same card. [Passage Search D2–D3a](../../../docs/adr/2026-11-20-passage-search.md) · [A2 contract and test paths](sprint-a2.md)

## Risks and witnesses

| Dimension | Failure scenario | Response and evidence |
|---|---|---|
| Structural / high | A paid search reaches into the Workshop or a measure imports a handler. | Closed import and module lists plus the single construction check in `passageSearchBoundaries.test.ts` and the family checks in `boundaries.test.ts`. |
| Scope / high | A narrowing partially fails, two roots share a name, or the selected editor changes while a request runs. | Preserve the refusal, ordering and editor snapshot tests for both callers. A measure's selection is the sent, bounded attachment body. [A1](sprint-a1.md) |
| Runtime / high | A file changes between result pages or a hint repeats an oversized row. | Hold per-turn numbered rows. Decode every emitted hint and require forward progress to a terminal page or an explicit refusal. [A3](sprint-a3.md) |
| Data / high | A failed, cancelled or rewound reply exposes the requester's result to another persona. | The ledger owns publication, its integrity check owns links and the existing rewind operation owns cuts. Save/reopen and guest tests exercise both sides of commit. [A2](sprint-a2.md) |
| Contracts / moderate | Native calls, saved artifacts, grammar or help fall behind an operation. | Closed schema, storage round-trip and worked production decode tests. Preserve unknown-operation probes. [B2](sprint-b2.md) |
| Operations / high | A dictionary update changes stress, logs a name, or increases every startup by several MB. | Pin inputs, preserve notices and unknowns, count actual bundle bytes, test cold activation, concurrent first scans and webview exclusion. [B1](sprint-b1.md) |
| Coordination / high | A concurrent main change alters Passage Search underneath A1. | Compare main with the epic fork before the A1 merge. A conflict invokes the addendum's stop. Preserve the release point by branching B from the merged A3. |

## Review and decisions

[Inferred] Calling MetricsHandler would reuse an entry point but would bring message routing and filesystem re-reads into a per-turn operation. `WordSearchService.searchFrozenWords` and `StandardsService.enrichWithStandards` already own the semantics the adapter needs. A dynamic capability registry would remove some switch edits but would give up the current exhaustive checks and persisted operation validation. A narrow port and deliberate registry edits keep both properties visible.

**Re-plan verdict — refined.** The outline described a second family as the reason to lift the resolver. Category Search already uses it. It also named the comparison service directly, while the Settings-aware adapter already owns that service. The revised plan protects both paid callers, uses the existing enrichment seam and keeps file boundaries for search. The neutral reader knows identity, limits and omission reasons. The caller owns price, room visibility, target words and refusal copy. Adding cadence exercises that boundary without changing either paid plan. The A0 review also exposed two differences between the intended contract and the old wire: keyed native arrays cannot interleave repeated scope kinds, and a global paid read limit cannot bound measure I/O. D1–D2 specify per-call limits inside the reader, ordered native scope expansion and outcome-only logging at the standards failure site. A mistaken split can be reverted with its sprint ahead of an epic release. Old sessions continue to load. Older builds can refuse newer artifact variants, in line with the other families.

## File-level runway and merge order

Each linked sprint identifies existing paths, new seams, help ownership, intentional boundary-list changes and named tests. The full suite, typecheck, lint, production build and a diff review gate every merge.

1. [A1 — lift the resolver](sprint-a1.md)
2. [A2 — introduce the family](sprint-a2.md)
3. [A3 — run measures and fit sentence tables](sprint-a3.md)
4. [B1 — build and verify the pronunciation engine](sprint-b1.md)
5. [B2 — publish cadence through the family](sprint-b2.md)
