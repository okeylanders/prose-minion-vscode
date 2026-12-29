/**
 * Workshop domain messages (ADR 2026-07-03; Sprint 2 session spine, Sprint 3
 * multi-turn).
 *
 * The Workshop editor tab runs the EXISTING analysis tools (dialogue, prose,
 * and the WritingToolsFocus modes) against an excerpt pinned host-side
 * in WorkshopSessionService. These contracts carry tool ids and completed
 * turns — never raw model prompts and never the API key.
 *
 * Sprint 06B adds a selected persona host and retained per-tool sidecars.
 * WORKSHOP_SEND_MESSAGE starts/continues the host unless an explicit direct
 * target is selected; provider ids remain host-private.
 *
 * The contracts are split by responsibility behind this stable barrel. Wire
 * shapes, MessageType values, and the public @messages surface are unchanged.
 */

export * from './participants';
export * from './bookmarks';
export * from './searched';
export * from './findInChat';
export * from './bookmarkBrowser';
export * from './todoBrowser';
export * from './reactionBrowser';
export * from './reportBrowser';
export * from './reactions';
export * from './projectMemory';
export * from './memoryDraft';
export * from './projectMemoryManager';
export * from './fileEdits';
export * from './editOffers';
export * from './trailerWarning';
export * from './savedSessionOpen';
export * from './sessionFileSync';
export * from './pinnedContext';
export * from './settings';
export * from './context';
export * from './creativeVariations';
export * from './gesturePlayground';
export * from './lexicalGravity';
export * from './lightboxTiles';
export * from './selectedText';
export * from './pastedText';
export * from './images';
export * from './seedDelivery';
export * from './showVsTell';
export * from './standingDirectives';
export * from './widgets';
export * from './todoStatus';
export * from './locationsProposal';
export * from './passageSearch';
export * from './categorySearch';
export * from './draftEditRun';
export * from './reportBatch';
export * from './readAloud';
export * from './highlights';
export * from './sessionRecovery';
export * from './sessionDescription';
export * from './sessionDraft';
export * from './session';
