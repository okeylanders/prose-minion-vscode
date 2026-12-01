# A1 · Share the project scope resolver

**Deliverable.** One host resolver reads all six scope kinds. Passage Search and the Workshop Category Search card share its window-owned instance. Each paid caller keeps its existing consent, pricing, plan keys, result and refusal wording. This refactor precedes the first measure call.

## Implementation runway

Paths below are relative to `packages/core/src/` unless they start with `apps/`.

| Current owner | Change |
|---|---|
| `application/services/passageSearch/PassageSearchRequest.ts` | Extract the six-kind union and the scope form check to new `application/services/projectScopes/ProjectScope.ts`. Preserve scope count, group, narrowing, file key, safe path and writer-typed-pattern checks. Keep question validation and the request in Passage Search. Validate before the engine touches the editor, model or listing. |
| `application/services/passageSearch/PassageSearchScopeFiles.ts` | Move the resolver, its ports, snapshot and safe display-label helper to new `application/services/projectScopes/ProjectScopeFiles.ts`. Apply per-resolution file count and UTF-8 byte limits, capped at the configured defaults. Check the whole listing before content reads, then check the actual bytes of each returned file for growth. A tighter caller budget never alters a concurrent caller's policy. Return closed scope faults with counts. A neutral resolver can then serve a measure without importing paid-search copy. |
| `infrastructure/api/services/search/passage/PassageSearchContracts.ts`, `PassageSearchRefusals.ts` in that directory | Put the host-read source record in new `shared/types/projectScopeFile.ts` and use that type in the paid planning contract. Scope faults map back through the existing `passageSearchRefusal(reason, count)`. Planning still owns unsplittable and empty files. The resolver reports unreadable inputs with their host identities. |
| `application/services/passageSearch/PassageSearchEngine.ts`, `application/handlers/domain/PassageSearchViews.ts` | Retarget type and label imports and map scope faults. Preserve the synchronous editor snapshot, then the model lookup, then resolution. Preserve the view's exterior-path treatment. |
| `application/services/workshop/passageSearch/WorkshopPassageSearchEngineRequest.ts`, `application/services/workshop/categorySearch/WorkshopCategorySearchPort.ts` | The paid cards currently translate excerpt, group and configured file. Keep that set, the narrowing patterns and the identity-bearing omitted file list used in Category Search's price key. Both callers use their existing refusal words. |
| `index.ts`, `apps/vscode-extension/src/extension.ts` | The adapter consumes the core barrel. Build `ProjectScopeFiles` once over the existing context resolver and platform ports, configured with today's read limits. Pass that instance to both existing callers. |
| `__tests__/architecture/passageSearchBoundaries.test.ts` | Remove the moved filename from the closed engine list. Add an independently closed two-module projectScopes list. Keep the name, external import, relative import, 500-line, host independence and single-constructor checks over the moved code. Allow the engine only its neutral imports and remove its obsolete direct resolver dependencies. Allow the neutral directory only its grammar, safe-path, matching, identity, order, type and platform dependencies. Assert no search engine/service import there and no upward application import in infrastructure. |
| Existing direct resolver tests and fixtures | Update imports and construction in the `PassageSearchScopeFiles`, `PassageSearchEngine`, `PassageSearchGroupMatch`, `PassageSearchExteriorPaths`, `WorkshopPassageSearchCombinedAcceptance`, `WorkshopPassageSearchNarrowedReplan`, `WorkshopCategorySearchIsolation`, `WorkshopCategorySearchPort`, `WorkshopPassageSearchGroupMatch` and `WorkshopResourceCatalog` suites. Format raw faults through the production paid adapter where an existing test checks displayed words. Keep its expected wording and every behavioral assertion. |

**Correction to the outline.** Category Search already uses the same instance through `ProjectWorkshopCategorySearch`. It is a second production caller today. The catalog for resolving scopes is the authoritative `ContextResourceResolver.listGroupFiles` listing. The browse catalog coalesces entries and would lose multi-root ambiguity. The current paid Workshop cards translate only their excerpt by value. A3 must obtain Selected Text from the message's host snapshot. [Passage Search ADR, D2–D3a and S42–S53](../../../docs/adr/2026-11-20-passage-search.md)

## Help, sync and completion

| Acceptance criterion | Test or review evidence |
|---|---|
| One authoritative read per file, first scope wins, natural order, byte bounds before reads and after file growth, fatal UTF-8, and distinct multi-root or ambiguous files | `PassageSearchScopeFiles.test.ts`; retain count and refusal-message assertions. |
| All narrowing patterns stay within their group. A failed walk or an unmatched pattern refuses. Repricing after files change preserves consent. | `PassageSearchGroupMatch.test.ts`, `WorkshopPassageSearchNarrowedReplan.test.ts`, `WorkshopPassageSearchCombinedAcceptance.test.tsx`. |
| Scope form and editor snapshot timing, public refusal text and exterior labels survive the move | `PassageSearchEngine.test.ts`, `PassageSearchExteriorPaths.test.ts`. |
| Category Search keeps every scoped file, skipped identity, price key and room-specific result | `WorkshopCategorySearchPort.test.ts`, `WorkshopCategorySearchIsolation.test.ts`. |
| New module ownership and existing search boundaries are enforced together | Extend `passageSearchBoundaries.test.ts` with the closed list and import/construction checks above, including a check that both paid callers receive the same instance. |
| The existing paid scope grammar and help examples still describe both callers | Run `passageSearchRequestPromptSync.test.ts`, `categorySearchRequestPromptSync.test.ts` and `helpReferenceSync.test.ts`. A1 preserves the public grammar and instructions. A2 introduces the measures help section. |

Before merge, fetch `origin/main` and compare changes to the scope contracts, clients and guards above since the epic base. The addendum requires a stop if a conflicting change has landed. Run the full suite, lint and build, and review the diff against this table.
