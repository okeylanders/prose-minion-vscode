# Feature #58: Personas Highlight Any Configured File, Not Only the Excerpt's

**Date Identified:** 2026-12-02
**Status:** Decided (Okey, 2026-12-02: Ada's leans on HX1–HX3). In [Everyday Conveniences, round three](../../epics/epic-everyday-conveniences-round-three-2026-12-03/README.md), slice 7 (kickoff 2026-12-03). Its [kickoff](kickoff-prompt.md) gives the slice's "What to build" and "Tests"; its branch and shipping sections are superseded.
**Priority:** Medium
**Origin:** Okey, 2026-12-02, with a request Jill (a persona) drafted. Extends [#39, persona highlights](../../epics/epic-workshop-persona-highlights/README.md), shipped in 2.17.

## Jill's request (as Okey passed it on)

> Let the trailer target any configured project file, not just the pinned excerpt. Add an optional top-level `file` field, `{"group": "...", "path": "..."}`, using the same group and path that `resource.catalog` and `resource.read` use. It should resolve against the configured context groups, case-insensitively, the way the `prose-minion-file-edit` trailer does.
> - If `file` is omitted, fall back to the pinned excerpt's file, so current behavior is unchanged.
> - If `file` is omitted and there is no excerpt, drop the set and report it in `<workshop-trailer-outcomes>`.
> - Refuse absolute paths, `..`, and files outside configured groups.
> - Keep all existing quote verification, protected-range skipping, and the Apply-to-save flow.
> - Update the system-prompt section "Highlighting passages in the excerpt's file" to document the new field, and drop its instruction to ask the writer to pin a file first.

## What the code does today (checked on `release/v2.18.0`)

Jill's description is accurate.
- **The trailer** is read by `utils/workshopReplyHighlights.ts`: `title` and `places`, with exact fields. Its prompt is `workshop-personas/highlights.md`, held by `workshopHighlightsPromptSync.test.ts`.
- **The target is always the excerpt's file** (`services/workshop/highlights/WorkshopReplyHighlights.ts`):
  - a reply in a room with no excerpt, or a manual excerpt, gets nothing;
  - the excerpt's file is authorized twice through `authorizeExcerptReread`, once before the prompt and once at Apply;
  - a choice is bound to the reply, the room revision and the **excerpt version**.
- **Apply stores** `highlights.source` (`{ sourceUri, relativePath }`) on the turn. Show and Clear draw on that file through `VsCodeWorkshopHighlightDocuments`.
- **Frame drop reasons** are `malformed`, `misplaced`, `extra`, `unavailable` and `skipped` (`shared/types/workshopTrailerOutcomes.ts`). Place reasons are `unanchored`, `ambiguous`, `unordered`, `protected` and `display-failed`.

## Idea

Jill's request, plus what the code adds:

1. **The `file` field** is `{ "group", "path" }`, both nonempty text, exact fields.
   - **It resolves through `resolveConfiguredResource`,** the one rule every reader of a group and path uses (AGENTS.md, Workshop File Reads, S50). That covers `resource.read`, `history.*`, the Read in reader, file edits and edit offers.
   - The order is the group's listing first: the exact path, else the one case-folded match. Several matches are **ambiguous** and refused, never the first. An unreadable listing is **unverified** and refused.
   - An absolute path, a `..` or a path in no configured group is in no listing, so it's refused.
2. **New frame drop reasons:**
   - `no-target`: no `file`, and no excerpt;
   - `file-not-found`, `file-ambiguous` and `file-unverified`.

   Each joins `WorkshopTrailerDropReasons` and gets its one fixed phrase in the trailer-outcome words (AGENTS.md, Trailer Outcomes).
3. **The freshness guard for a configured file:**
   - resolve it again at Apply, with the same result required (the same host file), as the excerpt path authorizes twice today;
   - bind the choice to the reply and room revision, as now; the excerpt version doesn't apply;
   - the live quote check at Show stays the last word on placement.
4. **The saved record is unchanged:** `highlights.source` already holds a file's URI and relative path. Show opens the file if it isn't open; check that `VsCodeWorkshopHighlightDocuments` does.
5. **The prompt:**
   - retitle the section "Highlighting passages in a file";
   - document `file` and the fallback to the excerpt;
   - drop the "pin a file first" instruction;
   - add `file` to the worked example, and keep a second example without it;
   - say that a Selected Text pill can still inform *what* to mark, while `file` or the excerpt decides *where*;
   - the sync test holds the field and both examples to the codec.
6. **The help section** on highlights explains the new target. Logs carry counts and reasons only, never a path.

## Decisions (Okey, 2026-12-02: Ada's leans, taken)

| # | Question | Decision |
|---|---|---|
| HX1 | If `file` names the excerpt's own file, is that the excerpt (with its version guard) or a configured file? | The excerpt, so one file has one behavior. |
| HX2 | One file per set, or several? | One per set, as now. A reply still carries one highlights trailer; a second file waits for the next reply. |
| HX3 | Should `{"group": "excerpt"}` name the excerpt, as `history.*` allows? | No. Leaving `file` out already means the excerpt. |

## Completion criteria

- [ ] A set with `file` resolves through `resolveConfiguredResource`, and is drawn and saved on that file (tests).
- [ ] A set without `file` behaves exactly as today (the existing tests pass unchanged).
- [ ] No `file` and no excerpt drops the set as `no-target`. A missing, ambiguous or unverified file drops it with its own reason (tests).
- [ ] An absolute path, `..`, or a file outside the configured groups is refused (tests).
- [ ] Apply resolves again and refuses a file that changed identity (test).
- [ ] The prompt and its sync test hold the field and both examples, and the help section is updated.

## Related files

- `packages/core/src/utils/workshopReplyHighlights.ts`
- `packages/core/src/application/services/workshop/highlights/` (`WorkshopReplyHighlights.ts`, `WorkshopHighlightService.ts`, `WorkshopHighlightRecord.ts`)
- `packages/core/src/application/handlers/domain/workshop/WorkshopHighlightHandler.ts`, `WorkshopHighlightProposal.ts`
- `packages/core/src/application/services/ConfiguredResourceLookup.ts` (`resolveConfiguredResource`)
- `packages/core/resources/system-prompts/workshop-personas/highlights.md`
- `apps/vscode-extension/src/platform/vscode/VsCodeWorkshopHighlightDocuments.ts`
