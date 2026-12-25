# Assistant: "File unavailable" for a restored excerpt after a reload

**Status:** Resolved in 2.21.1 by [#519](https://github.com/okeylanders/prose-minion-vscode/pull/519) (merged 2026-12-25 as `c454688`). Archived. · **Priority:** Low · **Found:** 2026-12-24, 2.21.0 installed smoke. 2.20.0 does the same.

## Problem

Choose a whole file as the Assistant's excerpt, then reload the window. The excerpt and its source line come back, but the reports button reads "File unavailable. Use Choose file to see saved reports." The file is there, and a new report on it still saves. Choosing the file again brings the button back.

The webview persists the excerpt with its `excerptRef`. `SavedReportsHandler.bind` resolves that reference through `reports.sources.resolve`, which appears to know only references issued in this window (from reading the code; not traced further).

## Done when

- After a reload, a restored excerpt whose file still exists shows its saved reports, or the note says to choose the file again instead of calling it unavailable.
- A test covers a reference from an earlier window.

Related: `packages/core/src/application/handlers/domain/SavedReportsHandler.ts`, `packages/core/src/presentation/webview/components/tabs/SavedReportsBrowser.tsx`
