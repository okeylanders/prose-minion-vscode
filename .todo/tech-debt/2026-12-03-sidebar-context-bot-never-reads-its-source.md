# Tech debt: the Assistant tab's context bot never reads its source file

**Date:** 2026-12-03
**Status:** **Fixed in `release/v2.18.0`**, ships with 2.18.0: round three, slice 13 ([#374](https://github.com/okeylanders/prose-minion-vscode/pull/374), merged through [PR #379](https://github.com/okeylanders/prose-minion-vscode/pull/379) on 2026-12-04). The host checks and reads the source; the prompt names it by its workspace-relative path. The Workshop's Context wizard now reads an excerpt's source only inside an open workspace folder, a recorded default (release review R13-1, documented).
**Priority:** Medium. The context brief is written without the source document it was meant to read, and the model is told the file "could not be read". Since v2.6.0.
**Found by:** Ada, reading the code while researching #65 (2026-12-03). Checked on `release/v2.18.0`. No test covers it.

## Problem

- **The webview sends a relative path where the host expects a file URL.** `AnalysisTab.tsx`'s `sourceReference` prefers `selection.selectedRelativePath` over `selectedSourceUri`, and `handleGenerateContext` sends it as `sourceFileUri`.
- **An editor selection always has a relative path.** `VsCodeEditorContext` fills `relativePath` with `vscode.workspace.asRelativePath(uri, false)`. For a file outside the workspace, that's the absolute path.
- **The host reads it as a URL.** `ContextAssistantService.generateContext` calls `fileURLToPath(request.sourceFileUri)`, which throws `ERR_INVALID_URL` for `chapters/ch01.md`.
- **So the source document is never read,** and the prompt says instead (`tools/assist/contextAssistant.ts`): "The configured source file could not be read (Invalid URL). Note this gap in the briefing and continue using the excerpt and other evidence."
- **The Workshop isn't affected.** Its context run passes a real URI (`workshopExcerptSourceUri`).

## Fix

- **The host resolves the source itself,** and never reads a string from the webview as a path or URL. Lean:
  - the request names the source the host gave it, either the editor's URI or #65's found file;
  - the host checks it's inside a workspace folder (`pathContainment`), reads it through the `FileSystem` port, and bounds it as now (`boundSourceContent`).
- **The prompt's "Excerpt Source" line shows the display path,** never a URI. The read failure's reason stays in host words, never a raw error message.
- **If #65 is built,** this fix is its first step: the found source and the editor's source travel the same way.

## Completion criteria

- [ ] A context run from an editor selection includes the source document in the prompt (test, with a made-up *Alice* file).
- [ ] A relative path or a path outside the workspace is never read (tests).
- [ ] The prompt never carries a raw error message or a URI (test).

## Related files

- `packages/core/src/presentation/webview/components/tabs/AnalysisTab.tsx` (`sourceReference`, `handleGenerateContext`)
- `packages/core/src/infrastructure/api/services/analysis/ContextAssistantService.ts` (`fileURLToPath`)
- `packages/core/src/tools/assist/contextAssistant.ts` (the prompt's source lines)
- `apps/vscode-extension/src/platform/vscode/VsCodeEditorContext.ts` (`relativePath`)
