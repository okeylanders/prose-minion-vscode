# Build kickoff · F · Restraint & Resonance and Verbs & Vitality (#89)

You're building lane F of 2.21, as a Claude session running Opus. Read these first:

- the [2.21 ground rules](../../releases/v2.21.0-bundle-ground-rules.md), rule 4 and the manuscript rule included
- this lane's [README](README.md)
- the [approved design](../../features/feature-restraint-and-verbs-reports/design.md), all of it
- `AGENTS.md` on `release/v2.21.0`, including the writing-tool registry section lane E added (#514)

Work on one fix branch, `fix/restraint-and-verbs-reports`, cut from the latest `release/v2.21.0`. Open one PR into `release/v2.21.0`.

## Build the design as approved

Okey approved D1–D9 and the design's three defaults as written on 2026-12-22. Follow them exactly:

- **The two reports.** Add two table entries and two `focus/<id>.md` files, using the drafts in §4 and §5 word for word, apart from any fix you send me first.
- **The rest from §6.** Ordering after Scansion, the help text, the section-sync and deferral-sync tests, the changelog line and the live pass.
- **D3.** Restraint only cuts, plains or moves text, and the base prompt's "sample the unexpected" is off for it.
- **D4.** Verbs & Vitality takes no host-measured input and states no counts.
- **D6 is not in scope.** Don't edit Decision Points' prompt.
- **The caution from §6.** Fallback strings must avoid the widgets' reserved title-case names (`boundaries.test.ts`).
- **The #514 review nit.** Add one scoped `eslint-disable … naming-convention -- keyed by writing tool id` line on the table's kebab keys.

If a draft doesn't work in practice (a test, a bound or a reserved name), send me the smallest change before you make it.

## No manuscript text

Every example, prompt sample, fixture and test string is invented. Never adapt a line from Okey's manuscript, even with a changed name.

## Evidence

- Capture the Workshop tools palette and the sidebar's All tools list showing both new reports. Use dark, light and High Contrast, at 760 and 300 px, saved under `docs/pr-reviews/evidence/restraint-and-verbs-reports/`.
- Run each report once against the design's invented demo passage, if you can. This session's proxy authenticates `openrouter.ai`. Keep the cost tiny, and record only that each report followed its template and stayed in its territory. Don't commit model output beyond a short excerpt of invented text.

## Before release

Run the full checks, then `/code-review high`. Send me the PR URL and full head SHA, and send the head again every time it changes.

Report to me with `mcp__claude-code-remote__send_message` to `session_01Urwcesj9p5w7ZmMM8jsx6Q`. Messages can lag: if you've waited about 20 minutes for my answer, carry on with the design's own lean and say so in the PR. If your merge is refused, hand it to me. Planning-note changes go to me; don't push to `main`. On GitHub use `gh api` REST only, and end every post with the Claude Code footer.
