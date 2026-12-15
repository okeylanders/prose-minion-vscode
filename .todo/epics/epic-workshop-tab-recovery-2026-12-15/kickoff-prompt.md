# Build and review kickoff · E · Workshop tab recovery

Read the [2.20 ground rules](../../releases/v2.20.0-bundle-ground-rules.md), [runway](../../releases/v2.20.0-bundle-runway.md), [sprint order](README.md) and `AGENTS.md` on release. Target `epic/workshop-tab-recovery` for sprints. The release PR targets `release/v2.20.0`. Ada merges it.

**Decisions** · [Tabs · 0b in scope, 1 deferred](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md)

## 00 · Follow current room ownership

Read Rewind and Branch, tab ownership, seed delivery and ADRs 2026-09-30, 2026-11-25, 2026-12-09 and 2026-11-19 D6e. Explain what survives a failed mount or lost acknowledgement. Preserve the existing copy-only recovery path.

## 01 · 0b

Keep the editable seed on the destination through the ordinary rolling checkpoint or in-memory lifetime. Bind delivery to destination identity, room generation and current receiver. Clear only after consumption. Test both composer and widget paths with failed opening, replacement, restart, stale or repeated acknowledgements and newer typing. Never duplicate a room, create an automatic named save or touch the source draft, claims or held results.

## 02 and 03 · Item 1 deferred

[Okey’s updated decision](https://github.com/okeylanders/prose-minion-vscode/pull/482#issuecomment-7725345988) supersedes the earlier claim-local staging proposal. Keep the D8 fix from #472. Mark D9 and D9a deferred in the ADR. Remove the #478 implementation, extra primary recovery notice, native dependency, guard, packaging and obsolete tests and evidence. Keep #465 and the release’s existing session behavior intact. Check a clean install, both bundles and the packaged VSIX. The package must contain no native lock dependency or guard artifacts.

## Review before release

After #481 is in release, sync that branch into the epic and rerun the Branch delivery, persistence, route and Draft Edit tests. Send the orchestrator the exact head, CI, comparison with #472 plus release, and [live pass](live-pass.md). Ada requests a new review for #482.
