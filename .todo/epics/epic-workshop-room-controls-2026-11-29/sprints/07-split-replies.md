# Sprint 07 · Split persona replies

**Status** Planned after 06.\
**Priority** Medium.\
**Branch** `sprint/workshop-room-controls-07-split-replies`\
**PR base** `epic/workshop-room-controls`

Let personas separate responses to different points and let writers react to individual parts, while keeping one conversation turn. [Split reply decisions S1–S3](../../../features/feature-workshop-persona-split-replies/README.md) · [Reactions ADR](../../../../docs/adr/2026-11-07-workshop-message-reactions.md)

## Scope and related files

- Add the reactions ADR addendum before implementation. Define the reserved line marker, bounds, stream/settlement behavior, part identity and how old whole-turn reactions are displayed and delivered.
- Parse the standalone marker outside fenced code after trailing controls are removed. Reserve it against writer text, attachments and evidence. Bound part count and minimum length with `PROMPT_BUDGETS`, and teach the persona to split when answering multiple points, with frequency governed by expression level.
- Render one group of bubbles as the reply streams and settles. Put the writer-facing header on the first part and edit-offer/widget footer on the last. Keep whole-reply Copy, Save and Bookmark, and preserve one retained message, one Rewind mark and one turn in recall, context and exports. Draw the parts in the export and remove structural markers.
- Add an optional exact `part` index to reactions and validate it against the host turn. Key reactions by turn, part, author and reaction. Tell the persona which part drew a reaction, without adding message text to logs. Preserve reactions with no index as whole-turn reactions.
- Use `workshopReplyControls.ts`, the reserved prompt-frame rules, reaction types and handler, session codecs, `WorkshopTurnBubble.tsx`, and transcript export. Update Workshop help and the persona prompt/help reference for split replies and reactions.

## Completion and PR evidence

- [ ] Test chunked streaming and final parity, fenced and untrusted markers, trailer ordering, part bounds and prompt sync.
- [ ] Test independent reactions on different parts and their delivery, invalid indices, legacy reactions and authentic pre-feature fixture reading, without a schema version bump. Test whole-turn actions, Rewind, context/recall and export identity.
- [ ] Attach before-and-after screenshots of a grouped reply with first/last placement, a part reaction and the HTML export. Include narrow layout. Record focused tests, typecheck, changed-source lint, and build in the sprint PR.
