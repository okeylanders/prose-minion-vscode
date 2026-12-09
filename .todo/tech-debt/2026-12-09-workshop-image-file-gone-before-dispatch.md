# A staged image's file removed between the send's check and its dispatch goes as a line

**Date Identified:** 2026-12-09
**Status:** Identified
**Priority:** Low
**Origin:** PR #449 release review, P3-6 ([ADR 2026-12-09](../../docs/adr/2026-12-09-workshop-image-attachments.md) D8, D9)

## Problem

A send that carries a staged image first checks that each image's file still reads, and refuses the send in words if one doesn't (`image-missing`). That check runs before the send's first await. The run reads each picture again at dispatch, after the model's options settle. A file removed from `prose-minion/sessions/assets/` in that window (by hand, a sync, another window's cleanup) isn't refused: the model is sent D8's line ("…its file is missing, so it can't be shown") in its place, and the writer sees the message as sent with its pill.

D8's line is the designed answer for a missing file at any later turn, so the model is told the truth and nothing is sent that shouldn't be. The cost is only that this one send goes without the picture the writer just attached, without the refusal the earlier check would have given.

## Recommendation

Read the staged images' files once, at the send's check, and hand those bytes to the run for its first dispatch (the run's one read per picture), so the check and the dispatch see the same file. Or re-run the file check inside `assertImagesStillAdmitted` and roll the send back on a miss, as the model gate does. The first keeps the window closed without a second read.

## Related Files

- `packages/core/src/application/handlers/domain/workshop/WorkshopRoomHandler.ts` (`assertImagesStillAdmitted`, the staged-image check)
- `packages/core/src/application/services/workshop/images/WorkshopImageContentParts.ts` (the run's reads)

## Completion Criteria

- [ ] A staged image whose file is gone by dispatch refuses the send in `image-missing`'s words, with the draft given back, or goes as the bytes the check read.
- [ ] A test removes the file between the check and dispatch.
