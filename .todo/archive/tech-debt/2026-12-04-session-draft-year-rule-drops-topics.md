# A number that looks like a year drops the whole session draft

**Date:** 2026-12-04
**Status:** Resolved in 2.21.1 by [#520](https://github.com/okeylanders/prose-minion-vscode/pull/520) (merged 2026-12-25 as `b64c147`). Archived.
**Priority:** Low
**Found in:** PR #414 (release review P3-1; Workshop session names and summaries, #3 + #18, slice 4)

## Problem

The session-draft decoder (`SessionDraftTask.ts`, `decodeSessionDraft`) refuses a drafted name part that holds a date, since the name rule (`workshopSessionName`) adds the room's own date. Its year pattern, `YEAR = /\b(1[5-9]|2\d)\d{2}\b/`, reads every number from 1500 to 2999 as a year. That fault refuses the whole draft, topics included.

A room about *1984*, or one titled "Room 2112", can get a name part like "Orwell's 1984 opening". The decoder answers `holds-a-date`, and the writer sees "Couldn't draft the topics", although the topics were fine. Every retry fails the same way, since the subject doesn't change.

## Why it was not fixed in #414

#414 was approved with this as its only open finding. Fixing it would have needed a new head and a fresh review, for an edge case that leaves the writer able to type a name and topics by hand. It was carried as a note.

## Fix

Either or both:

1. **Drop only the name part on a date fault,** and keep the topics. The sheet then offers the topics with the default name.
2. **Narrow the year rule** to dates as dates: a year beside a month name or a day, or a full numeric date. A bare four-digit number stays allowed.

Option 1 alone already stops the topics from being lost.

## Resolution (2026-12-24)

It came up in normal use, beside the same loss from the 10-word limit. Okey chose to judge nothing a name says: the date rule and the word count are both gone, so option 2 and the second criterion below no longer apply. Option 1 is done for every other name fault.

## Completion criteria

- A draft whose name part holds "1984" keeps its topics.
- A test covers a bare four-digit number in the name part, and one covers a real date (for example, "Nov 4, 2026") still being refused.

## Related files

- `packages/core/src/infrastructure/api/services/helper/tasks/SessionDraftTask.ts`
- `packages/core/src/shared/utils/workshopSessionName.ts`
