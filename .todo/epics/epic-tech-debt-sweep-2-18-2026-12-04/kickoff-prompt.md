# Kickoff prompt: The 2.18 Tech-Debt Sweep

The 2.18 bundle orchestrator, 2026-12-04. Run it unattended. [The bundle's ground rules](../../releases/v2.18.0-bundle-ground-rules.md) apply; where this prompt differs, this prompt wins.

---

Five focused fixes. Each note's Fix and Completion criteria are the spec; where a note gives a lean, take it. When a slice is done, mark its note resolved and move it to `.todo/archive/tech-debt/` in the same PR (with its predecessors, for slice 1).

## Order and branches

1. **Slice 1 first, on its own:** `fix/lightbox-passages-clock-test`, cut from `release/v2.18.0`, its PR straight into `release/v2.18.0`. Replace the wall-clock assertion with a work-count bound (the house way: count the operations the linear-time claim is about, as `withPhraseScanLimit` and the steering tagger tests do), keeping the claim the test makes. **Tell the orchestrator as soon as the PR is open**; it goes to the release reviewer alone, since it fails other lanes' CI.
2. **Slices 2–5** through `epic/tech-debt-sweep-2-18`, one sprint PR each, in the README's order. **Slice 2 is wanted early:** lane B's warning buttons need its tokens. Open the epic's release PR once slices 2–5 have merged, or after slice 2 alone if lane B asks for the tokens before the rest are done (the orchestrator will tell you).

## Notes per slice

- **Slice 2:** take the note's first lean (define `--pm-primary`, `--pm-primary-text` and `--pm-primary-hover` once on the full-tab frame). Before and after screenshots of both cards in the Workshop, both themes. Add the optional guard test if it stays small. Workshop and Lightbox parity tests pass unchanged; the sidebar is unchanged.
- **Slice 3:** remove the body blocks; keep the reason lines. A test proves a rejected preview and lens build log no reply text.
- **Slice 4:** read **Workshop Selected Text** in `AGENTS.md` (a restored draft never replaces newer typing; `WORKSHOP_COMPOSER_DRAFT_RESTORED`). The blocked send gives its draft back through that message, in the gate's words.
- **Slice 5:** deduplicate by absolute identity, as `ProjectScopeFiles` does; name each file's root when several roots are open; pin before and after figures with a two-root *Alice* fixture.

## Done

Slice 1's PR APPROVED and merged; the epic's release PR APPROVED and merged with a merge commit; each note archived; `live-pass.md` complete.
