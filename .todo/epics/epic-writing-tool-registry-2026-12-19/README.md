# E · Writing tools: one registry

**2.21 · Medium · Merged into release (#514, `1e1185a`)** · `fix/writing-tool-registry` → `release/v2.21.0`

The writing-tool catalog is copied in about eight places, and the Workshop palette's descriptions have drifted for Placeholders, Decision Points, Style and Continuity. One `WRITING_TOOL_DEFINITIONS` table, checked by the compiler, replaces the copies. Behavior is unchanged apart from the description text.

[Spec](../../archive/tech-debt/2026-12-19-writing-tool-registry.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Acceptance

| Step | Evidence |
|---|---|
| 00 | A short ADR, or an addendum to the one that owns the Assistant tools: the table's shape, what derives from it, and what stays as it is (ids, labels, file prefixes, saved formats). |
| 01 | The table, declared `satisfies Record<WritingToolsFocus, …>`, and every copy derived from it. A sync test holds `analysis-capability.md`'s "Allowed tool ids" to the catalog. Tests show saved reports, sessions and report batches still read. The descriptions corrected, with Gestures and Fresh checked as well. Screenshots of the Workshop tools palette before and after, in dark, light and High Contrast. Help's "Writing tools and private follow-ups" (`help/workshop.md`) rewritten from the corrected descriptions, held to the registry by a test (Ada, 2026-12-19: a persona built a coverage analysis on the wrong help text). |

## Defaults taken

| Implementation choice | Reason |
|---|---|
| The role, instruction and fallback prompts stay in `writingToolsAssistant.ts` as compiler-checked Records | Moving about 400 lines of prompt text into `shared/constants` would ship it in the webview bundle and push the module past 500 lines. |
| The `WritingToolsFocus` union stays in `messages/analysis.ts`, and `satisfies` forces each entry | The messages barrel imports no constants. |
| The sidebar's longer text is a second field, `sidebarDescription` | The sidebar's descriptions are longer by design. |
| Two assertions remain, both over the table's own keys (`WRITING_TOOL_IDS`, `mapWritingTools`), and a test covers both | |
| An unknown wire focus keeps its id as the status label | That was already the behavior. |
| Gestures' and Fresh's Workshop descriptions were also wrong and are fixed | The kickoff asked for both to be checked. |
| Help's tool list is checked against each entry's `helpPhrase` by a test, not generated | It is hand-written prose that needs "or" and "and". |
