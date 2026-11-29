# Sprint 06 · Bubble metadata and reactions in exports

**Status** Planned after 05.\
**Priority** Medium.\
**Branch** `sprint/workshop-room-controls-06-bubble-polish`\
**PR base** `epic/workshop-room-controls`

Give the thread readable authors and times, and preserve visible reactions in the writer's transcript. [Writer name W1–W2](../../../features/feature-workshop-writer-name-on-bubbles/README.md) · [Timestamps T1–T2](../../../features/feature-workshop-bubble-timestamps/README.md) · [Export reactions R1–R2](../../../features/feature-workshop-reactions-in-export/README.md)

## Scope and related files

- Read the current `preferredAddress` at render and export time, even if About you is off for personas. A rename updates all writer bubbles, and an empty name leaves no bubble label and uses “You” in export. The rendering and export change adds no model input or session data.
- Show month/day, weekday and time in the writer's locale on writer and persona bubbles, using existing timestamps and `Intl.DateTimeFormat.formatToParts`. Use semantic `<time datetime>` and the full date/time in a tooltip. Keep the timestamp intact when the model label truncates or usage wraps to another row.
- Amend reactions ADR D7 and answer Q9. Compose visible reactions into export beside the existing projection. Mirror thread placement in HTML and cover the CSS mirror test. Add the compact line to Markdown and an optional array to JSON with an updated export `formatVersion`. Use current writer name in export where it replaces “You”. Honor hidden reactions in every format.
- Start with `WorkshopTurnBubble.tsx`, `WorkshopWriterMessage.tsx`, `WorkshopTranscriptExportService.ts`, transcript renderers and `workshopTranscriptHtmlStyles.test.ts`. Update Workshop help for About you, timestamps and transcript reactions.

## Completion and PR evidence

- [ ] Test old and current turns, blank/renamed name, About you off, prompt isolation, locale time formats, datetime/tooltip, and the narrow header shared with usage.
- [ ] Test HTML, Markdown and JSON, including hidden reactions, escaping, versioning, CSS parity and the unchanged shared projection/recall contract.
- [ ] Attach before-and-after screenshots showing writer and persona metadata in wide/narrow rooms, and a rich HTML export with both reaction placements. Record focused tests, typecheck, changed-source lint, and build in the sprint PR.
