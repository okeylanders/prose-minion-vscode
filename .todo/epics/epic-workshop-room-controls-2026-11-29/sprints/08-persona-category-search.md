# Sprint 08 · Persona Category Search requests

**Status** Planned after 07.\
**Priority** Medium.\
**Branch** `sprint/workshop-room-controls-08-persona-category-search`\
**PR base** `epic/workshop-room-controls`

Let a persona propose a paid Category Search and let the writer see its price before deciding to run it. [Category Search decisions C1–C3](../../../features/feature-workshop-persona-category-search/README.md) · [Passage Search ADR](../../../../docs/adr/2026-11-20-passage-search.md)

## Scope and related files

- Add the Passage Search ADR addendum for D16–D21. Share the paid-search card and its room-bound run slot, held results and delivery. Each search kind owns its trailer, records and codec.
- Admit category, scopes and the sidebar's closed options for relevance, word/ngram mode and word limit, using the sidebar default when no limit is named. Use the neutral scope module if Persona Measures A1 has landed. Otherwise use `PassageSearchScope` where it is and let A1 lift it. At settlement check form, scope and catalog without reading content or pricing calls.
- Give `CategorySearchService.ts` a plan for frozen text, unique words/ngrams, batches, calls, approximate price and a `planKey`. Run only the plan the writer priced, and dispatch only after Run. Bind the abort controller, progress listener, failure and terminal result to the initiating request and sidebar or room instance. Gate delivery after awaits and ignore stale callbacks when that operation is retired. Preserve the sidebar's direct flow and remove word bodies from logs on both paths.
- Extend `WorkshopPassageSearchHandler.ts` and related paid-search services and UI. Use the shared card actions and keep one search per room. Fit checked evidence by whole words to half the room left, with counts and a few lines of context. Open the full report from the card. Use the shared partial-outcome wording for word limit, failed batch or Stop and require Send partial results to deliver partial evidence. Bind held results to the room instance and keep them on Rewind when the searched card survives.
- Update Workshop help and the persona reference for requesting, pricing, running and delivering Category Search.

## Completion and PR evidence

- [ ] Interleave a sidebar search and two rooms with independent request ids. Deliver distinct progress updates, stop one, fail another and complete the third. Send delayed progress and completion after Stop or replacement. Assert each owner’s status, counts, error and terminal output independently.
- [ ] Price and rerun the same Category scope settings as the sidebar, including alias Automatic/explicit tier, reasoning and missing-rate cases. A changed tuple after pricing must invalidate the plan.
- [ ] Test trailer validation and settlement before commit, caller-bound plan and price, Run/Stop, concurrent sidebar and persona runs, room isolation and Rewind. Cover complete and partial evidence fit, delivery consent, report actions and counts-only content logging.
- [ ] Keep the Passage Search behavior tests passing. Test optional exact session fields and an authentic pre-feature fixture without a schema version bump.
- [ ] Attach before-and-after screenshots of the existing Passage Search card and the shared card with Category Search pricing and partial results. Verify narrow layout and accessible controls. Record focused tests, typecheck, changed-source lint, and build in the sprint PR.
