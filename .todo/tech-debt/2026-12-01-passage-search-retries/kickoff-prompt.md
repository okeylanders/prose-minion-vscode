# Kickoff prompt: Passage Search read reliability, and naming what went unsearched

Okey, 2026-12-01. For Astra, in its own thread, separate from the Persona Measures and Cadence work. Run it unattended. The ground rules of [the Persona Measures unattended addendum](../../epics/epic-persona-measures-2026-11-27/unattended-addendum.md) apply where they fit. **Merge-on-green inside an epic doesn't apply:** this is one sprint, with one PR straight into the release branch, through the release reviewer loop below.

---

Okey wants three changes to Passage Search: retries, naming the files a search skipped, and "Retry failed reads". A Claude thread found the cause and wrote what follows. The names below were checked against `release/v2.18.0` on 2026-12-01. The scope reader now lives in `application/services/projectScopes/ProjectScopeFiles.ts` (Persona Measures A1); Passage Search reads through it.

**Category Search's card behaves as before.** It shares the card, run slot and held results with Passage Search, but its failures and retries aren't this sprint's. Its tests pass unchanged. If a shared piece has to change, keep Category Search's behavior identical and say so in the PR.

## Branch

1. Cut **`sprint/passage-search-reliability`** from `release/v2.18.0`.
2. Write the ADR 2026-11-20 amendment first (see Docs).
3. **Before opening the PR, and again before merging,** merge `release/v2.18.0` into the branch and run the full checks.

   Other work lands in the release branch while this runs: Persona Measures B3c and the Cadence sidebar. Conflicts come mostly in shared lists: `PROMPT_BUDGETS`, `MessageType`, the architecture tests' closed module lists, `help/index.json` and AGENTS.md. **Keep both sides' entries.**

## The symptom

A persona's Passage Search card read:

> Found 44 instances in 8 files. 9 of 22 files were searched. 13 reads did not finish, so the text they cover was not searched. Sent to Jill.

The writer could not tell which 13 files were missing or why. Jill could not tell either.

## What the code does today (verified on `main`, 2026-12-01; the names still hold on `release/v2.18.0`)

- **No timer is involved.** `PassageSearchService.run` sends one call per chunk, 4 at a time (`PROMPT_BUDGETS.passageSearch.concurrency`), and passes no `timeoutMs`.
- **A failed call is never retried.** In `PassageSearchService.read()`, a thrown error goes through `classifyPassageSearchCallFailure` (`PassageSearchCallFailures.ts`). Anything except `missing-credentials`, `context-window-exceeded` or an abort is `provider-failed`, which increments `tally.failed`. That covers:
  - `AgentRunUnavailableError('rate-limited', …, retryAfterSeconds)`, from a 429. The engine parses `Retry-After` into `retryAfterSeconds`, and nothing reads it.
  - `AgentRunUnavailableError('provider-unavailable', …)`, from a 408, a 5xx, or a `network`, `provider_overloaded`, `provider_unavailable`, `timeout` or `server` error type.
  - Any other thrown error.
- **An unreadable reply is also a failure,** with no retry: `PassageSearchReplyError` with fault `too-long`, `unparseable` or `no-instances`, from `PassageSearchReplyCodec.ts`.
- **The streak stop rarely fires.** `failureStreak: 5` ends a run only after 5 provider failures in a row with no answer between them. With 4 calls in flight, intermittent throttling keeps landing a success between failures, so the streak keeps resetting. The run ends `complete` with holes in it, which is exactly the screenshot (`missing = failed + unsent + cancelled` in `workshopPassageSearchCountsWords`).
- **Per-file outcome exists, then is thrown away.** The engine's `PassageSearchResultFile` carries `searched: 'full' | 'partial' | 'none'` and `chunks: { planned, admitted, answered }` for each file. `PassageSearchResultView.files` (`shared/types/messages/passageSearch.ts`) keeps only counts. The sidebar report (`shared/utils/passageSearchReport.ts`), the shared words (`shared/utils/passageSearchWords.ts`: `passageSearchCoverageLines`, `passageSearchMissingLines`), the Workshop card (`workshopPassageSearchWords.ts`) and the persona's directive (`WorkshopPassageSearchDirective.ts`) can therefore say only "13 calls failed".
- **Why each call failed is only in the Output log** (the `failures <kind> N` part of `[PassageSearch] Run ended …`).

## 1. Retry transient failures, with backoff, inside the run

- **Retry these:** `rate-limited` and `provider-unavailable`. Also retry an unreadable reply (`unparseable`, `no-instances`) once, at temperature 0, since a flaky reply is usually a one-off. Do not retry `too-long`; it will just happen again.
- **Never retry these:** `missing-credentials` (key changed), `context-window-exceeded` (too large), `insufficient-credits`, `authentication`, `token-budget-exceeded`, or a call stopped in flight.
- **Bounds go in `PROMPT_BUDGETS.passageSearch`,** not as literals. Suggested starting values, open to change:
  - `retryAttempts: 2`, meaning up to 3 tries per chunk;
  - `retryBaseMs: 2000`, exponential with jitter;
  - `retryMaxWaitMs: 30000`.
- **Honor `retryAfterSeconds`** when it is present, up to `retryMaxWaitMs`. Past that ceiling, give up on the chunk rather than waiting.
- **Throttle the whole run on a 429,** not just the one call. Use a shared "not before" time that every queued call waits on, and consider dropping concurrency (for example to 1) for the rest of the run once a 429 is seen. Four calls retrying independently against a rate limit is the same stampede again.
- **The wait must be abortable,** so Stop, a key change and panel close all work during a backoff:
  - Stop during a backoff ends that chunk `unsent` if no further attempt was dispatched, never `cancelled`.
  - `isProviderAvailable()` is checked again before each retry, exactly as it is before each admission.
- **Failure streak:** count a chunk toward `failureStreak` only after its retries are exhausted. A run that stops because of the streak still says `provider-failed`.
- **Keep the accounting invariants honest** (ADR 2026-11-20 D7, D11; PR #295 and #297 reviews):
  - `answered + failed + cancelled + unsent + tooLarge = planned` stays per chunk, not per attempt.
  - Every attempt that was dispatched leaves exactly one usage entry (known, or `undefined` when unknown), and `requests` counts every attempt. `requests` already promises "retries included".
  - `calls.dispatched` is currently `tally.usages.length` and is documented as `answered + failed + cancelled`. Retries break that equation. Pick one definition (chunks that reached the provider, or attempts), make the view's doc comment say it, and add a separate `calls.retries` count if that is clearer. Do not leave the doc comment wrong.
  - Engine detail you may want: `providerCallCouldHaveRun` in `AgentRunEngine.ts` says a 429, or any `AgentRunUnavailableError`, did not start inference. Passage Search's classifier currently counts these as dispatched with unknown usage, which is conservative. Keep it that way unless you deliberately tighten it in the classifier and its test.
- **Pricing:** retries can add cost. The estimate is already approximate ("≈", never a cap). Add one line to the estimate details saying failed reads may be retried. Do not change `planKey` for this: the plan has not changed.
- **Logs** add the retry count and the wait kinds (`rate-limited 3`, `provider-unavailable 1`, `reply 2`). As always, never a path, quote or question.

## 2. Name the files that were not fully searched, and why

- **Engine result:** for each file that is not `searched: 'full'`, record why its unanswered chunks failed. Use a closed reason set, one entry per chunk outcome, for example:
  - `rate-limited`
  - `provider-unavailable`
  - `provider-error` (any other thrown error)
  - `unreadable-reply`
  - `too-large`
  - `stopped`, for both stopped in flight and never sent after Stop
  - `not-sent`, for an instance limit, a failure streak or a key change
- **The view:** add an optional per-file list to `PassageSearchResultView.files`, for example `unsearched: Array<{ label: string; searched: 'partial' | 'none'; chunks: { planned: number; answered: number }; reasons: Partial<Record<Reason, number>> }>`.
  - `label` is a display label only: the same rule as `passageSearchDisplayLabel` / `displayPath`, workspace-relative, and the name alone for a file outside the workspace. Never an absolute path or URI.
  - Build it where the view is built (`PassageSearchViews.ts`, `WorkshopPassageSearchResultView`), so the sidebar and the Workshop read the same projection.
- **One set of words** (shared rule: never write these words twice). Add a function in `shared/utils/passageSearchWords.ts` that renders the list:
  - "Not searched: chapter-07.md (rate limited), chapter-12.md (provider error) …"
  - "Searched in part: chapter-03.md, 2 of 3 reads (rate limited)."
  - Cap what is shown at a bound in `PROMPT_BUDGETS` and say "and N more". Use it in:
    - the sidebar result and its Copy/Save report (`formatPassageSearchReport`);
    - the Workshop card, under the existing summary line (consider making the list expandable);
    - the persona's directive (`WorkshopPassageSearchDirective`), neutralized like every other string there, so Jill can tell the writer which files she did not see. Keep the summary fallback's coverage lines, sized in as they are today (PR #296 F4, re-review P3).
- **Persistence:** the held Workshop result and the `passageSearchResults` turn field (`WorkshopPassageSearchRecords.ts`) gain an optional, exact, additive field. Per ADR 2026-07-30 that means no `schemaVersion` bump, `__tests__/fixtures/workshop-session-v2-before-passage-search.json` and its siblings must keep reading, and the field is forward only. Decide deliberately whether the persisted receipt holds labels or counts only. Transcript and export stay counts only (D21). Logs stay counts only (D22): no file names in Output.
- **Status:** `isWorkshopPassageSearchFullyRead` (`WorkshopPassageSearchCoverage.ts`) still decides whether the host sends on its own. A search with any unsearched file still waits on the card for "Send partial results". Now the card shows which files.

## 3. "Retry failed reads": re-run only the missing chunks

- **Plan:** from a held result (sidebar `resultId`, or a Workshop card that is `ready` and not yet delivered), plan only the chunks that were not answered.
  - Re-read those files and re-chunk them. If a file's text changed since the original plan, refuse that file in words ("changed since the search") rather than mixing old and new offsets. Quotes are anchored against the plan's frozen text (D9a), so mixing would place them wrongly.
  - Price it like any plan: Estimate, then Run with the same `planKey`, and `price-changed` otherwise. The price is never skipped.
- **Merge:** fold the new instances into the held result with the existing merge (`mergePassageSearchInstances`), so duplicates merge, the instance limit holds, and numbering stays stable or is rebuilt deliberately.
  - Update per-file coverage and the counts.
  - Any analysis from an organizing pass is now stale: drop it, and offer "Organize" again where it is offered today.
- **Run slot:** the retry uses the same one-search-per-room slot (`WorkshopPassageSearchRunSlot`) and the same held-results holder (`heldResults` places, room-instance rules from PR #296 F3). A Rewind or room replacement drops it like any search.
- **Controls:** on the sidebar, beside the result whenever `files.unsearched` is non-empty. On the Workshop card, beside "Send partial results" while the card is `ready`. Its accessible name says how many reads it will retry, and the price.
- **Sending:** after a successful retry that reads everything, the host's own send rule applies again, so the card may become fully read and send normally.

## Tests to add or update

- **Classifier and retry:**
  - 429 with `Retry-After` waits that long, capped, then succeeds;
  - 5xx is retried, then exhausted and counted `failed` with reason `provider-unavailable`;
  - `unparseable` is retried once;
  - `too-long`, credits and authentication errors are not retried;
  - Stop during a backoff gives `unsent` and no further dispatch;
  - a key change during a backoff gives `key-changed`;
  - every dispatched attempt leaves one usage entry, and `requests` equals attempts.
  - Use fake timers; never a real clock.
- **Streak:** interleaved transient failures that each succeed on retry end `complete` with `failed = 0`. A streak counts only exhausted chunks.
- **The sum invariant holds per chunk across retries.** If `PassageSearchCallFailures.test.ts` has a `Record` over reasons, any new reason joins it.
- **View and words:** the unsearched list renders with reasons, respects its cap, and never carries an absolute path. The directive includes it and stays within its bound. The card words and the shared words agree.
- **Codec:** the new optional field round-trips, an old fixture still reads, and malformed data is refused per the exact codec.
- **Retry failed reads:** it plans only the missing chunks, refuses a changed file, merges without duplicates, clears the analysis, and respects the run slot and price-changed rule.
- **Boundaries:** `passageSearchBoundaries.test.ts` module lists are updated deliberately if you add modules. The engine still names no sidebar, Workshop or persona.

## Docs

- Amend ADR 2026-11-20 (Passage Search) with the retry policy, the per-file unsearched list and its privacy rule, and the retry-failed-reads action. Follow ADR-first: write the amendment before the code.
- Update the AGENTS.md "Passage Search" and "Workshop Passage Search Requests" bullets to match: what a failed call is, retries, the unsearched list's words living in one place, and the accounting rule for `dispatched` and `requests`.
- Update the help reference section for Passage Search (`packages/core/resources/help/`) so the writer knows what "Retry failed reads" does and what each reason means.


## Shipping

- Open the PR: **`sprint/passage-search-reliability` → `release/v2.18.0`.** Its description gives:
  - what changed;
  - the test counts before and after;
  - what `calls.dispatched` now means;
  - the retry bounds you chose.
- **The release reviewer** is a Claude session that checks for open PRs into `release/v2.18.0` every hour. It posts its verdict as a PR comment. The comment's first line is exactly `Release review: APPROVED` or `Release review: CHANGES NEEDED`. The ledger follows, with findings ranked P1, P2 and P3.
  - It never pushes, merges or approves through GitHub's review API, because it works under the same account. Its comment is the approval.
- **On CHANGES NEEDED:** fix every P1 and P2 on the branch, push, and reply on the PR finding by finding. A P3 you leave gets a `.todo/tech-debt/` note named in the reply. The reviewer looks again on its next check.
- **On APPROVED for the PR's current head commit:** merge with a **merge commit**, never squash or rebase. An approval of an earlier commit doesn't count.
- **Record the review** in `docs/pr-reviews/`, with its ledger and your resolutions.
- **Then mark the tech-debt note resolved:** `.todo/tech-debt/2026-12-01-passage-search-retries/README.md`, with the PR number.
- **Never touch `main`. Don't wait on Okey.**

## Hard stops

Stop and say why on the PR if:
- a test can only pass by skipping, loosening or deleting it;
- a boundary test would need weakening rather than a deliberate list update;
- the accounting invariant (`answered + failed + cancelled + unsent + tooLarge = planned`, per chunk) can't hold with retries.
