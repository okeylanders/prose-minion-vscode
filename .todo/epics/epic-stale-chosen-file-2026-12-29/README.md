# Fix: Reload a Chosen File Before Each Run

**Date:** 2026-12-29 · **Release:** 2.22.0, lane C · **Branch:** `fix/stale-chosen-file`
**Status:** Done. [#532](https://github.com/okeylanders/prose-minion-vscode/pull/532) merged into `release/v2.22.0` on 2026-12-29 as `fa7a702cf`. Okey's [live pass](live-pass.md) is open. **Builder:** `session_01UrwceuJej6H3nZUPqAeprr`
**Kickoff:** [kickoff-prompt.md](kickoff-prompt.md) · **Spec:** [the bug](../../archive/tech-debt/2026-12-29-sidebar-chosen-file-goes-stale.md)

## Defaults taken

| Choice | Why |
|---|---|
| A tool the writer runs from the Workshop's Tools window saves its report too, through the same check. | It never did: only a persona's run saved. Help and the setting already say the Workshop keeps each completed analysis, so this makes them true. No new setting. |
| Text edited in the box, or a found source whose lines don't match, is `text-mismatch`, and the writer is told. | It was logged as `no-source`. Pasted text and text a persona wrote stay silent: they never came from a file. |
| "Automatic saving is off" isn't repeated beside every result. | The writer chose it. The sidebar already says it beside Saved reports; the Workshop says it once, on its Reports tab. |
