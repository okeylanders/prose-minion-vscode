# Writing tools: one registry, and the Workshop's four wrong descriptions

**Date:** 2026-12-19
**Status:** Resolved. [#514](https://github.com/okeylanders/prose-minion-vscode/pull/514) merged into `release/v2.21.0` as `1e1185a` (2026-12-19) after a release review with no findings: one `WRITING_TOOL_DEFINITIONS` table, six corrected Workshop descriptions, and a help list held to the registry. It ships in 2.21.0. Archived 2026-12-19.
**Priority:** Medium. The engine is sound, but the catalog around it has already drifted in what writers see.
**Found in:** Okey asked whether the Tools analyses are easy to extend (2026-12-19). Ada read `release/v2.21.0` at `ce1c457`.

## Problem

**The engine is shared and needs nothing.** Every Assistant tool runs through `PromptedPassageAssistant` (`packages/core/src/tools/assist/promptedPassageAssistant.ts`), one `PromptedPassageProfile` per product: Dialogue, Prose and Writing Tools.

- The 14 writing tools are focuses of one profile. Each gets `writing-tools-assistant/00-writing-tools-base.md` and its own `focus/<id>.md`.
- Their role, instruction and fallback live in `Record<WritingToolsFocus, string>` tables, which the compiler keeps complete.
- Host-measured input, such as Scansion's, goes through the profile's `supplements`.
- The Workshop, saved reports, batches and `analysis.run` all reach the runner through `AssistantToolService`.

**The catalog is copied in about eight places, and half of them aren't checked:**

| Where | Holds | Compiler-checked? |
|---|---|---|
| `presentation/webview/components/workshop/workshopToolIcons.ts` | icon | Yes (`Record<WorkshopToolId>`) |
| `isWritingToolsFocus` (`tools/assist/writingToolsAssistant.ts`, end of file) | a hand-typed id list | No |
| `WORKSHOP_TOOL_CATALOG` (`shared/constants/workshopTools.ts`) | Workshop label, group and description; also what `isWorkshopToolId` accepts, which the saved-report, report-batch and session codecs use | No |
| `presentation/webview/components/tabs/AllToolsModal.tsx` | a second label, group, description and icon, for the sidebar | No |
| `AnalysisHandler.ts` `focusLabels` | the "Streaming …" status label | No (`Record<string>`, falls back to the id) |
| `shared/constants/resultToolNames.ts` `ASSISTANT_RESULT_FILE_PREFIXES` | saved file names | No (`Record<string>`) |
| `resources/system-prompts/workshop-personas/analysis-capability.md` | "Allowed tool ids", read by personas | No; no test holds it to the catalog |
| help, `workshopQuickActions.ts` | docs; optional chips (`Partial`) | No |

`WORKSHOP_RESULT_TOOL_NAMES` is built by reducing over the catalog and cast to a `Record`. A tool that is in the union but missing from the catalog compiles, and reads as `undefined` at runtime.

**The drift writers can see.** The Workshop palette shows `WORKSHOP_TOOL_CATALOG`'s descriptions. Four of them describe a different tool from the one that runs; the sidebar's copy and the prompts agree with each other:

| Tool | Workshop palette says | The prompt (and the sidebar) does |
|---|---|---|
| Placeholders | "Find TODOs, [brackets], and unfinished seams." | Vague language (somethings, noun fog, weak gradients) to sharpen, and over-precise moments to soften |
| Decision Points | "Moments where a character chooses — and the stakes." | Middle-gradient word defaults and semantic airlocks |
| Style | "Weak verbs, adverbs, filler, and passive voice." | Tense drift, POV breaks, register shifts |
| Continuity | "Contradictions against characters and prior chapters." | Logic inside one scene: spatial, props, timeline |

Also check Gestures: the palette says "Body language — variety, repetition, and intent", while the prompt converts static states into live events.

## Recommendation

1. **One table, `WRITING_TOOL_DEFINITIONS`,** declared `satisfies Record<WritingToolsFocus, WritingToolDefinition>`, holding:
   - the label and group;
   - one description, written from what the prompt does; the sidebar may keep a longer one, as a second field of the same entry;
   - the status label and the saved-file prefix;
   - the role, instruction and fallback, moved from `writingToolsAssistant.ts`.

   Derive `WritingToolsFocus` from its keys, or keep the union and let `satisfies` force the entry.
2. **Derive from it:** `isWritingToolsFocus`, `WORKSHOP_TOOL_CATALOG` (with `dialogue` and `prose` added beside it), the sidebar modal's writing-tool rows, `focusLabels` and the file prefixes. Icons stay a webview-side `Record<WorkshopToolId, IconName>`, since they're presentation.
3. **A sync test** that `analysis-capability.md`'s "Allowed tool ids" equal the catalog's ids, in order. Use a test, not generation, if the prompt stays hand-written.
4. **Fix the four descriptions,** and check Gestures and Fresh too.
5. **Behavior stays the same:** the same ids, labels, file prefixes, prompts and saved-report tool ids. Saved reports, sessions and report batches keep reading. This is a refactor, apart from the description text.
6. **Add an AGENTS.md note on adding a writing tool:** one table entry, one `focus/<id>.md`, then the help section.

## Related files

The table above, plus `packages/core/src/shared/types/messages/analysis.ts` (`WritingToolsFocus`) and `packages/core/src/infrastructure/api/services/analysis/AssistantToolService.ts`.

## Completion criteria

- Adding a writing tool touches the one table, one prompt file, the icon `Record` and its help section, and the compiler or a test points to anything else.
- The Workshop palette's descriptions match what each tool does.
- No id, label, file prefix or saved format changes. Existing tests pass, and a new test pins the persona prompt's tool list to the catalog.
