# Epic: Personas Read the Changelog (2.19, #79)

**Status:** Merged into `release/v2.19.0` as [#464](https://github.com/okeylanders/prose-minion-vscode/pull/464) (`793251f`, 2026-12-10), approved at head `9d34710` with no findings, CI green. Slices 0–3 merged into the epic first. **Branch:** `epic/help-changelog`, cut from `release/v2.19.0`. **Reports to:** Ada (`session_01UrwcesdFro8eFoEfYjoV9i`).
**Kickoff:** [v2.19.0-help-changelog-kickoff.md](../../releases/v2.19.0-help-changelog-kickoff.md) (what the release reviewer reviews against). **Spec:** [#79 note](../../features/feature-workshop-help-changelog/README.md).

A writer asks a persona "What's new in this version?" or "When did Find in chat arrive?", and the persona answers from the shipped `CHANGELOG.md` through the existing `help.search` and `help.read` calls.

## Slices

| # | Slice | Branch | State |
|---|---|---|---|
| 0 | ADR addendum to ADR 2026-11-17 D21–D25 | `sprint/help-changelog-00-adr` | Merged: PR [#460](https://github.com/okeylanders/prose-minion-vscode/pull/460), `f7beffe` |
| 1 | The reader: the changelog as its own part, sections per `###`, ranking | `sprint/help-changelog-01-reader` | Merged: PR [#461](https://github.com/okeylanders/prose-minion-vscode/pull/461), `eb91ee9` |
| 2 | The grammar and the route (`help-capability.md`, the header line) | `sprint/help-changelog-02-grammar` | Merged: PR [#462](https://github.com/okeylanders/prose-minion-vscode/pull/462), `6668e8b` |
| 3 | Gates and help (sync test, vsce-release skill, `overview.md`, AGENTS.md) | `sprint/help-changelog-03-gates` | Merged: PR [#463](https://github.com/okeylanders/prose-minion-vscode/pull/463), `d47b8cd` (Astra's P3, a version written twice, fixed in `a77cc2e`) |

## Defaults taken

| Where | Open point | Default |
|---|---|---|
| Kickoff Q1 | How a persona reaches "what's new" | The lean: a second header line on every help result names the newest release's section ids. It costs one short line (about 120 characters for 2.18.0's three parts), so no fallback was needed; no reserved alias |
| Kickoff Q2 | How many releases | Every release in the file |
| Kickoff Q3 | A changelog whose newest release is not the installed version | A caveat on the header line, never a refusal; the mismatch is logged once, versions only |
| Slice 1 | Where the header line lands | With the reader in slice 1, both states (the newest ids, and "could not be read"), since the kickoff's slice 1 needs results to say the changelog could not be read; slice 2 teaches it |
| Slice 0 | A changelog section's heading | `2.18.0: Added`, so every section's own heading still finds it first (D22's test); the body opens with "Prose Minion 2.18.0, released 2026-12-09." so a "when did…" search can name the release |
| Slice 0 | Notes under a release but before its first `###` | The release is refused (logged, counted), like an oversized part; the sync test holds the shipped file to zero refused releases |
| Slice 0 | A `##` heading that is not a release (`## Support & Feedback`) | Ends the release before it and is not read |
| Slice 0 | A changelog that reads but holds no usable release | The changelog is unavailable, as if it did not read |
| Slice 0 | When the newest release was refused | The header names the newest release that loaded, with its version; the sync test keeps the shipped file from reaching this |
| Slice 0 | Ranking past ties | Unchanged: a changelog section that matches more terms still ranks above a reference section; only equal matches put the reference first |
| PR #463 P3 | A release heading written twice for one version | The later one is refused and the first kept, so **Latest changes** never names outdated notes; the gate asserts one heading per version |
