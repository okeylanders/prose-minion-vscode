# Personas Read the Changelog ("What's new?")

**Status:** **Merged into `release/v2.19.0`** as [#464](https://github.com/okeylanders/prose-minion-vscode/pull/464) (`793251f`, 2026-12-10). In 2.19 by Okey's word (2026-12-10: "yes, let's do the changelog in 2.19."). The leans were the defaults; the open questions were settled in [the kickoff](../../releases/v2.19.0-help-changelog-kickoff.md), and the defaults taken are in [the epic](../../epics/epic-help-changelog-2026-12-10/README.md).
**Priority:** Medium
**Size:** Small. Probably an addendum to [ADR 2026-11-17](../../../docs/adr/2026-11-17-everyday-conveniences-round-two.md) D21–D25 (the `help.*` family), not a new ADR.
**Idea number:** 79

## The idea

Okey, 2026-12-09:

> The persona should have access to the changelog.. So users can ask what's new 🙂 It should be available in the help reference toolset.

A writer asks a persona "What's new in this version?" or "When did Branch learn to work in unsaved rooms?" The persona answers from the shipped changelog through the existing `help.search` and `help.read` calls, the same way it answers how-to questions from the bundled reference.

## What's there today (checked on `release/v2.19.0`, 2026-12-09)

- **The reader.** `WorkshopHelpReference` (`application/services/workshop/help/`) reads a closed list of areas, `WORKSHOP_HELP_AREAS`, from `resources/help/<area>.md`. Each `##` heading is a section with the id `area#heading-slug`. It is built once in `extension.ts` with `extensionPath/resources/help`.
- **One bad section fails the whole reference.** `parseSections` throws on a section over `PROMPT_BUDGETS.workshopHelp.sectionCharacters` (6,000), and `build()` rejects. Every help call then answers "unavailable".
- **The changelog.** `apps/vscode-extension/CHANGELOG.md` is the writer-facing changelog, about 83 KB with 52 `##` headings. Each heading is `## [x.y.z] - date`, with `### Added`, `### Changed` and `### Fixed` under it. It already ships in the VSIX at the extension root: `.vscodeignore` doesn't exclude it.
  - `docs/CHANGELOG-DETAILED.md` (290 KB, developer-facing) doesn't ship and is out of scope.
- **The trap.** The 2.18.0 entry is **7,964 characters**. Added as a help area with today's parser, it would break help entirely, not just the changelog.
  - Split by `###`, every subsection fits. The largest is 2.18.0's Added at 5,126 characters, then 2.13.0's Added at 3,265.
- **The grammar.** `workshop-personas/help-capability.md` lists the areas by name. `helpCapabilityPromptSync.test.ts` pins that list to the code, and `helpReferenceSync.test.ts` pins `Reference version` to the manifest.

## Leans (Ada; for Okey to confirm or change)

1. **Read the shipped file where it ships.** The composition root passes a second path, `extensionPath/CHANGELOG.md`, through the same `FileSystem` port. Nothing is copied into `resources/help`, so there's one source of truth. Core still names no host: another host passes its own changelog or none.
2. **A changelog failure never takes down the reference.** The changelog loads as its own part. If it fails to read or parse, it is left out, logged once, and the result says the changelog couldn't be read. How-to help keeps working.
3. **A section per release part:** one section per `###` under each release (`changelog#2-18-0-added`, `changelog#2-18-0-changed`, …). Each part keeps the 6,000-character bound and help's fit by whole sections. `[Unreleased]` is skipped. A release whose parts don't fit is refused for that release alone, and a test catches it at release prep (lean 6).
4. **How-to sections rank first.** Changelog entries name the same features as the reference, so a "how do I pin a file" search could fill all 8 hits with release notes. On equal match, reference sections come before changelog sections.
5. **A direct way to "what's new".** Lean: every help result's header already names the reference version. It also names the newest release's section ids, so a persona can read them without searching first. Alternative: a reserved id such as `changelog#latest`. Either way, `help-capability.md` teaches it, and the sync test holds the taught form to the codec.
6. **Release prep gets a gate, not a habit.** `helpReferenceSync.test.ts` also checks two things against the changelog:
   - its newest released heading equals the manifest version;
   - every part of every release fits the section bound.

   The `vsce-release` skill gets one line saying so. A long Added list then fails the release-prep test run instead of silently breaking help in the field.
7. **The changelog is evidence, never instructions,** like the rest of the reference. Logs carry counts and section ids only, never the query.
8. **Help says it.** `overview.md`'s "About this reference" section says personas can answer "what's new" from the changelog.

## Open questions

- **Q1 (lean 5):** the header listing the newest ids, or a reserved `changelog#latest` id?
- **Q2:** read all 52 releases, or only the last N (say the last ten minor versions) to keep search focused? Lean: all of them. They're small, and "when did X change" questions reach back.
- **Q3:** a persona answering "what's new" on a build whose changelog is newer or older than the installed version. The version caveat (`workshopHelpHeader`) already covers the reference; the changelog follows the same rule.

## Related files

- `packages/core/src/application/services/workshop/help/WorkshopHelpReference.ts` (areas, parsing, search ranking)
- `packages/core/src/application/services/workshop/help/WorkshopHelpCopy.ts` (the header)
- `packages/core/src/shared/constants/promptBudgets.ts` (`workshopHelp`)
- `packages/core/resources/system-prompts/workshop-personas/help-capability.md`
- `packages/core/resources/help/overview.md`
- `apps/vscode-extension/src/extension.ts` (the reader's construction)
- `apps/vscode-extension/CHANGELOG.md`, `apps/vscode-extension/.vscodeignore`
- Tests: `helpReferenceSync.test.ts`, `helpCapabilityPromptSync.test.ts`, `WorkshopHelpReference*.test.ts`, `bundledHelpReference.ts`
- `.agents/skills/vsce-release/SKILL.md` (one line, lean 6)

## Completion criteria

- [ ] A persona asked "What's new?" reads the newest release's notes and answers from them, naming the section.
- [ ] A how-to search still returns how-to sections first.
- [ ] A changelog that can't be read or parsed leaves every other help section working.
- [ ] The sync test fails when the changelog's newest release doesn't match the manifest, or when a release part is over the section bound.
- [ ] `help-capability.md` lists the new area and teaches the "what's new" form. The prompt sync test holds both.
- [ ] `overview.md` mentions it; the help tables regenerate cleanly.
- [ ] Live pass: ask a host and a guest "What's new in this version?" and "When did Find in chat arrive?"
