# BYOK costs: estimates read "unavailable" until something loads the model catalog

**Date:** 2026-12-17
**Status:** Identified
**Priority:** Low
**Found in:** [#510 release review](https://github.com/okeylanders/prose-minion-vscode/pull/510#issuecomment-7792218659) (P3-3; a note was asked for before merge)

## Problem

`getCachedTokenRates` reads only the in-memory catalog and starts no fetch. A view built before any catalog load shows a part that could be estimated as "unavailable". Examples are a turn, a report row or a board summary, say when a saved session is reopened just after activation. Nothing re-derives that view when the catalog arrives.

It fails safe: it says "unavailable", never a wrong figure.

## Recommendation

Either warm the catalog at activation, or re-post the affected views once it loads. Test a view sent before the catalog that updates once the catalog arrives.

## Related Files

`packages/core/src/infrastructure/api/providers/OpenRouterModels.ts` (`getCachedTokenRates`), `packages/core/src/infrastructure/api/providers/CatalogInferenceRates.ts`, `packages/core/src/shared/utils/inferenceCost.ts`

## Completion Criteria

An estimate that can be made shows once the catalog has loaded, whatever the order. A test covers the order where the view comes first.
