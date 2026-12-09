# "Choose a model…" under the composer opens the header's picker through a DOM query

**Date Identified:** 2026-12-09
**Status:** Identified
**Priority:** Low
**Origin:** PR #449 release review, P3-6 ([ADR 2026-12-09](../../docs/adr/2026-12-09-workshop-image-attachments.md) D9; design C14)

## Problem

The image line under the composer offers **Choose a model…** when the room's model can't see images. `WorkshopApp` answers it by finding the header's model picker trigger with `document.querySelector('.pm-ws-model-pin-group .model-selector-trigger')` and clicking it. That works today, but it couples the composer's line to a class name in another component's markup: renaming the class, or a second picker matching it, breaks the button silently, and no type checks the seam.

## Recommendation

Give the header's model picker an open request it owns: a ref with `open()` exposed through `React.useImperativeHandle`, or an `openRequest` token prop the picker reacts to. `WorkshopApp` passes that ref's `open` as `onChooseModel`. `ModelSelector` is shared with the sidebar, so the change must keep its markup and behavior for callers that pass nothing.

## Related Files

- `packages/core/src/presentation/webview/WorkshopApp.tsx` (`onChooseModel`)
- `packages/core/src/presentation/webview/components/shared/ModelSelector.tsx` (or wherever the header's trigger lives)
- `packages/core/src/presentation/webview/components/workshop/WorkshopComposerImages.tsx`

## Completion Criteria

- [ ] **Choose a model…** opens the header's picker without querying the DOM.
- [ ] A test presses it and sees the model browser open.
