# A Workshop image's thumbnail is tied to its image by name only

**Date Identified:** 2026-12-09
**Status:** Identified
**Priority:** Low
**Origin:** PR #449 release review, P3-2 ([ADR 2026-12-09](../../docs/adr/2026-12-09-workshop-image-attachments.md) D5, D10)

## Problem

Every stored image is re-proved on read: its bytes must hash to the name `<asset>.<ext>`. Its thumbnail, `<asset>.thumb.webp`, is not. `readThumbnail` and `commitThumbnail` check only that it is a WebP within `thumbnailEdge` and `thumbnailBytes`. A thumbnail replaced on disk (by hand, a sync conflict, a restore from another copy of the folder) shows another picture in the bubble and on the pill, while the viewer, Open in editor tab and every send still use the right image.

Nothing Prose Minion writes can cause it: a thumbnail is written once, from the image it is named for, and a write that finds one already there keeps it.

## Recommendation

Bind the thumbnail to its image by content, not name. The smallest credible form: write the image's digest into the thumbnail file (a WebP `EXIF`/`XMP` chunk, or a few header bytes the store prepends and strips), and refuse a thumbnail whose recorded digest is not its name. A refused thumbnail draws as missing (the dashed tile), and the next stage of the same picture rewrites it.

Decoding the thumbnail and comparing it with the image is not an option on the host (no image library, by D4).

## Related Files

- `packages/core/src/infrastructure/storage/WorkshopImageAssetStore.ts` (`readThumbnail`, `commitThumbnail`)
- `packages/core/src/shared/utils/workshopImageHeader.ts` (`checkWorkshopImageThumbnail`)

## Completion Criteria

- [ ] A thumbnail whose content doesn't name its image reads as `damaged`, and the bubble draws the missing tile.
- [ ] A test swaps one image's thumbnail for another's and sees it refused.
