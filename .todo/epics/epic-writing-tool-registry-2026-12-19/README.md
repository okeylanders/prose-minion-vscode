# E · Writing tools: one registry

**2.21 · Medium · Planned** · `fix/writing-tool-registry` → `release/v2.21.0`

The writing-tool catalog is copied in about eight places, and the Workshop palette's descriptions have drifted for Placeholders, Decision Points, Style and Continuity. One `WRITING_TOOL_DEFINITIONS` table, checked by the compiler, replaces the copies. Behavior is unchanged apart from the description text.

[Spec](../../tech-debt/2026-12-19-writing-tool-registry.md) · [Kickoff](kickoff-prompt.md) · [Live pass](live-pass.md) · [Ground rules](../../releases/v2.21.0-bundle-ground-rules.md)

## Acceptance

| Step | Evidence |
|---|---|
| 00 | A short ADR, or an addendum to the one that owns the Assistant tools: the table's shape, what derives from it, and what stays as it is (ids, labels, file prefixes, saved formats). |
| 01 | The table, declared `satisfies Record<WritingToolsFocus, …>`, and every copy derived from it. A sync test holds `analysis-capability.md`'s "Allowed tool ids" to the catalog. Tests show saved reports, sessions and report batches still read. The descriptions corrected, with Gestures and Fresh checked as well. Screenshots of the Workshop tools palette before and after, in dark, light and High Contrast. Help's "Writing tools and private follow-ups" (`help/workshop.md`) rewritten from the corrected descriptions, held to the registry by a test (Ada, 2026-12-19: a persona built a coverage analysis on the wrong help text). |

## Defaults taken

| Implementation choice | Reason |
|---|---|
