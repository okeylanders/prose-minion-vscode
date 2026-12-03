# Kickoff prompt: highlights in any configured file (#58)

Okey, 2026-12-02. For Astra.

> **Superseded in part (2026-12-03):** #58 is slice 7 of [Everyday Conveniences, round three](../../epics/epic-everyday-conveniences-round-three-2026-12-03/kickoff-prompt.md). Its "What to build", "Tests" and "Hard stops" below are that slice's spec. Its "Branch" and "Shipping" sections don't apply: the slice is a sprint PR into the epic, and the epic ships through the release reviewer.

---

You're extending persona highlights (#39, shipped in 2.17) so a persona can mark any configured project file, not only the pinned excerpt's.

**Read first:**
- The feature note `.todo/features/feature-workshop-highlights-any-file/README.md`: the request, what the code does today, the plan, and decisions HX1–HX3;
- `AGENTS.md`: **Workshop File Reads** (the S50 rule for a group and path), **Workshop Trailer Outcomes**, **Workshop Persona File Edits** and **Release branches**;
- the highlights epic `.todo/epics/epic-workshop-persona-highlights/`, and its runways for how highlights were built.

## Branch

1. Cut **`sprint/workshop-highlights-any-file`** from `release/v2.18.0`.
2. **Before opening the PR, and again before merging,** merge `release/v2.18.0` into the branch and run the full checks. Other work lands meanwhile, Cadence especially. Conflicts come mostly in shared lists (`PROMPT_BUDGETS`, the trailer-outcome words, the architecture tests' closed module lists, `help/index.json`, AGENTS.md). Keep both sides' entries.

## What to build

1. **An optional `file` field** on the `<prose-minion-highlights>` JSON, beside `title` and `places`: `{ "group": "...", "path": "..." }`. Both are nonempty text, with exact fields. Read it in `utils/workshopReplyHighlights.ts`.
2. **Resolve it only through `resolveConfiguredResource`** (`application/services/ConfiguredResourceLookup.ts`):
   - the group's listing first: the exact path, else the one case-folded match;
   - several matches are refused as **ambiguous**, never the first;
   - a listing that can't be read is refused as **unverified**, with no text read.

   An absolute path, a `..`, or a path in no configured group is in no listing, so it's refused. **Never resolve a group and path any other way.**
3. **Which file a set targets** (decisions HX1–HX3):
   - **`file` given, naming a configured file other than the excerpt's:** that file;
   - **`file` names the excerpt's own file (HX1):** treat it as the excerpt, with the excerpt version guard, exactly as today;
   - **`file` left out:** the pinned excerpt's file, exactly as today;
   - **`file` left out, and no excerpt** (or a manual one): drop the set as `no-target`;
   - **one file per set** (HX2). A reply still carries one highlights trailer; a second one stays `extra`;
   - **no `{"group": "excerpt"}` form** (HX3).
4. **New frame drop reasons:** `no-target`, `file-not-found`, `file-ambiguous` and `file-unverified`.
   - Each joins `WORKSHOP_HIGHLIGHT_FRAME_REASONS` (`shared/types/workshopTrailerOutcomes.ts`) and `trailerOutcomes/WorkshopTrailerDropReasons.ts` (the `never` default makes it compile only once mapped).
   - Each gets one fixed phrase in `shared/constants/workshopTrailerOutcomeWords.ts`.
   - Check whether a reply in a room with no excerpt is reported at all today. If it isn't, `no-target` is the fix.
5. **The freshness guard for a configured file.** Resolve it once when the reply settles and again at **Apply**; both must name the same host file (the same `fsPath`), or Apply refuses in host words.
   - The choice stays bound to the reply and the room revision.
   - The excerpt version applies only to the excerpt path.
   - The live quote check at Show stays as it is.
6. **The saved record:** `highlights.source` (`{ sourceUri, relativePath }`) already fits a configured file, so the session codec doesn't change. If you find you must add a field, it's optional and exact, with no `schemaVersion` bump, and an older session fixture must still read.
7. **Show and Clear** work on a configured file that isn't open. Check `VsCodeWorkshopHighlightDocuments` opens it, and test it.
8. **The prompt** (`workshop-personas/highlights.md`):
   - retitle the section "Highlighting passages in a file";
   - document `file`, the fallback to the excerpt, one file per set, and that a Selected Text pill can inform *what* to mark while `file` or the excerpt decides *where*;
   - remove the instruction to ask the writer to pin a file first;
   - keep the worked example without `file`, and add a second one with it;
   - `workshopHighlightsPromptSync.test.ts` decodes both examples through the production codec, and holds the field list.
9. **The help section** on highlights explains the new target.
10. **AGENTS.md:** add a short **Workshop Highlights** section, since there's none yet. It covers the target rule, the resolution through `resolveConfiguredResource`, the second resolve at Apply, the drop reasons and logs.
11. **Logs** carry counts and reasons only, never a path, quote, note or title.

## Tests

- A set with `file` is drawn and saved on that file.
- A set without `file` behaves exactly as today: the existing highlight tests pass unchanged.
- `no-target`, `file-not-found`, `file-ambiguous` and `file-unverified` are each dropped and counted, with their phrases.
- An absolute path, `..`, and a file outside the groups are each refused.
- `file` naming the excerpt's own file takes the excerpt path (HX1).
- Apply refuses when the file now resolves to another host file.
- Show opens a configured file that isn't open.

## Shipping

- Open the PR: **`sprint/workshop-highlights-any-file` → `release/v2.18.0`.** Its description gives what changed, the test counts before and after, and anything you defaulted.
- **The release reviewer** is a Claude session that checks for open PRs into `release/v2.18.0` every hour. It posts its verdict as a PR comment. The comment's first line is exactly `Release review: APPROVED` or `Release review: CHANGES NEEDED`, followed by a ledger ranked P1, P2 and P3.
  - It never pushes, merges or approves through GitHub's review API. Its comment is the approval.
- **On CHANGES NEEDED:** fix every P1 and P2 on the branch, push, and reply on the PR finding by finding. A P3 you leave gets a `.todo/tech-debt/` note named in the reply.
- **On APPROVED for the PR's current head commit:** merge with a **merge commit**, never squash or rebase.
- **Record the review** in `docs/pr-reviews/`, then update the feature note's status line with the PR number.
- **Never touch `main`. Don't wait on Okey.**

## Hard stops

Stop and say why on the PR if:
- a test can only pass by skipping, loosening or deleting it;
- a boundary test would need weakening rather than a deliberate list update;
- a group and path can't be resolved through `resolveConfiguredResource` without changing that rule.
