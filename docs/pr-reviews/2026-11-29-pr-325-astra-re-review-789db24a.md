# Astra 6.2 re-review: PR #325

**Code cleared; orchestrator HOLD for Sprint 00 ordering.** Reviewed `789db24ab65b06f92c018737877712870288a0b7` into `epic/workshop-room-controls` on `b7aba24766cae85968a6d09925b6f3e0dd070e48`. #324 is cleared for the epic but was still open at this review. Recheck current base and CI after it lands before approving merge.

- The sidebar counter has a real focusable button and an associated description for window scope and prompt/completion breakdown. The shared disclosure hook preserves Workshop focus, hover, press, blur and Escape behavior. See `SidebarWindowTokens.tsx:7–24`, `useTooltipDisclosure.ts:5–28`, and `SidebarWindowTokens.test.tsx:20–90`; the sidebar interaction does not add extra host calls.
- The corrected 400px screenshot depicts the actual sidebar with the focused counter and visible explanation. The revision adds wide and narrow open-disclosure and no-cache states. These are production webview replay, not an independent native VS Code or screen reader test.
- No remaining code blocker found. [Exact-revision CI #2849](https://github.com/okeylanders/prose-minion-vscode/actions/runs/46222059456) passed on the named base with 1,052 suites, 14,964 tests, 60 snapshots, typecheck, lint with zero errors and both bundles. No provider calls or merge performed.
