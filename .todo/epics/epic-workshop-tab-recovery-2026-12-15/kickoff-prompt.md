# Build and review kickoff · E · Workshop tab recovery

Read the [2.20 ground rules](../../releases/v2.20.0-bundle-ground-rules.md), [runway](../../releases/v2.20.0-bundle-runway.md), [sprint order](README.md) and `AGENTS.md` on release. Target `epic/workshop-tab-recovery` for sprints. The release PR targets `release/v2.20.0`. Ada merges it.

**Decisions** · [Tabs · 0b and 1](../../tech-debt/2026-11-26-workshop-tabs-epic-review-follow-ups.md)

## 00 · Follow current room ownership

Read Rewind and Branch, tab ownership, Seed Delivery, ADRs 2026-09-30, 2026-11-25, 2026-12-09 and 2026-11-19 D6e. Amend the owning ADRs for the new contract before code. Use current unsaved destination semantics. Explain what survives a failed mount or a lost acknowledgement, how the lock evidence is checked, and what a paused old writer can still do. Preserve existing copy-only recovery.

## 01 · 0b

Keep the editable seed on the destination through the ordinary rolling checkpoint or in-memory lifetime. Bind delivery to destination identity, room generation and current receiver. Clear only after consumption. Test both composer and widget paths with failed opening, replacement, restart, stale or repeated acknowledgements and newer typing. Never duplicate a room, create an automatic named save or touch the source draft, claims or held results.

## 02 · 1

Expose Recover… on the primary save-error notice for a recovery-required rolling claim. Require confirmation. Preserve the recoverable copy first, revalidate slot, root, bytes, token and owner under the claim, then explicitly settle only the confirmed stale lock. No automatic takeover. A cancelled, failed, changed or busy operation preserves work and any successor claim. Show that a suspended writer cannot clobber a later generation.

Include the crash-mid-write witness for `current.json`, restart and successful subsequent autosave. Keep UUID and copy-only controls. Exclude 0, 0c and 2–7.

## 03 · Okey’s dependency decision

Keep D8. Replace the native guard and remove the dependency and all packaging steps. Stage the primary file inside `.current.json.lock/<token>/next.json`. Retire the specific claim on explicit confirmation. Account for a rename that resolved its parent before retirement. Test a late publish, two confirmations, changed bytes, an interrupted first save, a successor index and release by a previous owner. Verify ordinary autosave and the absence of native lock artifacts in the VSIX. Use the common FileSystem operation for first publication.

## Review before release

E owns the destination handoff, rolling claims and primary notice. Coordinate shared session keys and ADR 2026-11-19 with B. Only Medium items 0b and 1 are in scope. Include failing-then-passing regression cases, the [live pass](live-pass.md), help and before-field evidence where applicable. Report each head to the orchestrator.
