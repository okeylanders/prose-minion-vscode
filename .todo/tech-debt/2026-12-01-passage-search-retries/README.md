# Tech debt: Passage Search reads fail without a retry, and the skipped files aren't named

**Date:** 2026-12-01
**Status:** Open. Astra builds it in its own thread from [kickoff-prompt.md](kickoff-prompt.md) (Okey, 2026-12-01): one sprint, `sprint/passage-search-reliability`, with its PR into `release/v2.18.0` through the release reviewer loop.
**Priority:** Medium
**Found in:** the thread "Files dropping on read timeout" (2026-12-01). A search's card read "ended complete, 13 failed" out of 22 reads. That thread wrote the build prompt, kept here as [kickoff-prompt.md](kickoff-prompt.md), with a new header for the release branch.

## Problem

- **No call is retried.** In `PassageSearchService.read()`, every error except Stop, a key change or a request too large to send goes straight to `failed`.
  - That covers rate limits (429), provider errors (5xx, 408, overloaded) and unreadable replies.
  - OpenRouter's `Retry-After` is read and then ignored.
- **The early stop rarely fires.** It's five failures in a row (`failureStreak`), but four calls run at once and every success resets the count. So a throttled run "completes" with holes in it.
- **The skipped files are never named.** The engine records each file's outcome (`searched: 'full' | 'partial' | 'none'`), but the display view keeps only counts. The writer and the persona both see counts only, so the persona can't say which files it never saw.

## Fix (the thread's three items, which Okey agreed to)

1. **Retry instead of failing:**
   - rate limits and provider errors, with backoff, waiting as long as `Retry-After` says, within a cap;
   - an unreadable reply, once;
   - when one call is rate-limited, slow the whole run down;
   - every wait can be stopped (Stop, a key change, closing the panel);
   - the numbers live in `PROMPT_BUDGETS`.
2. **Name the files that weren't fully searched,** each with its reason.
   - The words are written once and shared by the sidebar report, the Workshop card and the persona's directive.
   - Display names only, never full paths. Logs and the transcript stay counts only.
   - Any new session field is optional and exact.
3. **"Retry failed reads":** re-run only the missing chunks, priced first. A file that changed since the search is refused, never mixed with its old text. It shares the one-search-at-a-time slot and the room rules, for both the Passage Search and Category Search cards.

Amend ADR 2026-11-20 first. Retries change what `calls.dispatched` means, so say which meaning it takes.

## Completion criteria

- [ ] A run with throttled calls retries them and finishes with none failed, in a test with a mocked transport.
- [ ] Every file that wasn't fully searched is named, with its reason, in the sidebar report, the card and the directive. Logs carry counts only.
- [ ] "Retry failed reads" re-runs only the missing chunks, after showing their price.
- [ ] The help and AGENTS.md's Passage Search sections are updated.

## Related files

- `packages/core/src/infrastructure/api/services/search/passage/PassageSearchService.ts`, `PassageSearchCallFailures`
- `packages/core/src/shared/utils/passageSearchReport.ts`, `passageSearchWords.ts`
- `packages/core/src/application/handlers/domain/workshop/WorkshopPassageSearchResultView.ts`
- `docs/adr/2026-11-20-passage-search.md`
