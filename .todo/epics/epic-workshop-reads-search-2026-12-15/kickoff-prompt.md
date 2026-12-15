# Build and review kickoff · D · Persona reads and search

Read the [2.20 ground rules](../../releases/v2.20.0-bundle-ground-rules.md), [runway](../../releases/v2.20.0-bundle-runway.md), [sprint order](README.md) and `AGENTS.md` on release. Target `epic/workshop-reads-search` for sprints. The release PR targets `release/v2.20.0`. Ada merges it.

**Decisions** · [#84 · R1–R6](../../features/feature-workshop-resource-search-paging/README.md) · [#77 · N1–N8](../../features/feature-workshop-read-line-numbers/README.md) · [#83 · W1–W9](../../features/feature-workshop-search-result-sections/README.md)

## 00 · Amend the contracts in order

Read Workshop File Reads, Native Tool Calls, persona measures and Passage Search Requests. Cover each grammar and its tests, continuation, budget, private logging and compatibility before code. Use ADR 2026-11-17 D10 for paging. The result for a bounded search is honest about coverage.

## 01 · #84

Use `workshopCapabilityPage` for 20 results. Scan within existing query, file and byte limits after the page fills. Retain page snippets only. Count name matches and line matches, distinct files once. Order by catalog file then line, with the file's own name hit first. Handle zero, 20, 21, last, beyond-end and skipped input. State the total or “at least” with reason and warn that pages read live files. Supply a complete decodable next call only when there is another page. Point counts to `measure.search`. Test a changed file between pages. No sidebar changes.

## 02 · #77

Only `resource.read` accepts `<lineNumbers>on</lineNumbers>` or true, case-insensitive. Reject other values as `invalid-line-numbers`. Scope native boolean handling to that field. Leave absent-field output unchanged. Right-align real file numbers to the widest delivered number per file, include blank lines and tab-separate. Explain prefixes once and teach never copying them into quotes.

Count prefix bytes in minimum, shares, fit and long-line handling. Test 9→10, multibyte text, ranges, unknown windows, several files and a line that can never fit. Every whole-call hint must advance, carry numbering and decode. Hash and manifest original text. Reader content stays unchanged. Note numbering in card metadata. Leave excerpt and history alone.

## 03 · #83

Use one closed `WORKSHOP_RESULT_SECTIONS` list. Order summary, files, context, clusters. Repeated section and native sections values must decode through the owning codec. Reject unsupported sections. Default `measure.search` to summary and files, reuse the sidebar’s target-then-file row formatting, say how to request omissions and freeze choice across cursor pages.

Category defaults to summary and context, offers files, refuses clusters. Preserve up to three examples per term, coverage, partial-result consent and whole-term fit. Show choice on card, persist an exact optional request field, keep selection in plan and Rewind identity. Preserve the writer’s full report. Cover older requests, export, neutralization and both prompt sync suites.

## 04 · Omitted sections

This is the only change after [#480](https://github.com/okeylanders/prose-minion-vscode/pull/480). Check the [review follow-up](../../tech-debt/2026-12-15-measure-search-omission-hint-fragment.md). Exercise a fresh explicit list that retains summary and files while requesting context. Confirm a continuation still decodes on its own.

For a fresh Word Search, name any omitted sections and tell the persona to list every section wanted because an explicit list replaces the defaults. The cursor continuation must remain the only call offered for the next page. Check the constrained input allowance and terminal page. Keep #480’s head stable during release review.

## Review before release

D owns the resource family, measurement rows and Category delivery. Keep the sidebar report stable. Reserve native fields before A’s reads, and reconcile shared run controls with B. Include failing-then-passing regression cases, the [live pass](live-pass.md), help and before-field evidence where applicable. Report each head to the orchestrator.
