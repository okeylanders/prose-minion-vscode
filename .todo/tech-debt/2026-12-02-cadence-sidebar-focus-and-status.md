# Cadence sidebar focus and status follow-ups

Identified and reviewed December 2, 2026. All four findings are deferred at priority P3. The independent reviewer recorded these follow-ups on `e486b5e87f6284ec2031d71143252808112d1359`. [Initial ledger](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361568850) · [Superseding verdict](https://github.com/okeylanders/prose-minion-vscode/pull/355#issuecomment-7361616177)

| ID | Current behavior | Completion criterion |
| --- | --- | --- |
| G-1 | When a reading finishes while a writer is working in an open pronunciation sheet in Measured, switching to Analysis can move keyboard focus away from the sheet. The draft stays mounted. | Preserve an active edit and its focus when a reading arrives. Announce completion and keep the result available. Retain automatic Analysis selection when the writer is waiting for the result. |
| G-2 | A stale or direct Start request that reaches the host during a pronunciation write is refused as a price change. The normal UI prevents the race, and the host dispatches zero provider calls. | Give this race a specific “pronunciation update in progress” result. Test the distinct notice and the zero-dispatch guarantee. |
| G-3 | A focus restore targeting a hidden result panel is skipped. When the previous control no longer exists, the writer can lose a useful keyboard position. | Restore to a visible, relevant control such as the selected tab when the original target is hidden. Keep focus out of inactive panels and preserve deliberate navigation elsewhere. |
| G-4 | With Measured selected and a pronunciation sheet open, Escape elsewhere in Cadence can dismiss the sheet. | Scope that dismissal to the sheet and its opening control. Pressing Escape elsewhere should keep the draft available. |

The relevant UI paths are `CadencePanel.tsx` and the domain hooks under `packages/core/src/presentation/webview/`. The host guard is in `packages/core/src/application/handlers/domain/CadenceListenRoute.ts`. Extend the panel and route tests and the packaged keyboard flows when taking these up.
