/**
 * Architectural boundary guards.
 *
 * A living registry of invariants the type-checker can't express. Add new
 * architectural witnesses here (one `it` per invariant) rather than scattering
 * them — a future contributor should find every boundary in one place.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 1. @prose-minion/core is vscode-free — PERIOD (ADR 2026-06-16, monorepo split).
 *    After the Stage-2 move, the VS Code shell (extension.ts, the
 *    WebviewViewProvider, and the platform/vscode adapters) lives in
 *    `apps/vscode-extension`, NOT here. So core has NO sanctioned-shell
 *    exceptions: nothing under `packages/core/src` may import `vscode`. This is
 *    what lets core compile against an absent `vscode` module and unblocks the
 *    future desktop (Electron) app. Tests are skipped (they mock vscode by design).
 *
 *    RENDERER GLOBAL (sealed in Stage-2 Wave 1): the webview's runtime touchpoint
 *    is the `acquireVsCodeApi()` global, wrapped behind `AppMessagePort`
 *    (presentation/webview/ports/) and referenced in exactly ONE module — the
 *    VS Code adapter `presentation/webview/hooks/useVSCodeApi.ts`. It is NOT an
 *    `import 'vscode'`, so this import-scan guard does not (and need not) catch it.
 *
 *    APP-SHELL WITNESSES live on the other side of the split, next to the
 *    adapter they verify: apps/vscode-extension/src/__tests__/architecture/.
 *    This suite scans packages/core/src ONLY — core must never read the VS
 *    Code shell's source, not even in tests (PR #66 review, Marcus).
 */

import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import {
  persistedWorkshopWidgetLifecycleIds,
  type PersistedWorkshopWidgetId
} from '@/application/services/workshop/widgets/WorkshopWidgetPersistenceLifecycle';
import { workshopWidgetDescriptor } from '@shared/constants/workshopWidgets';
import { MessageType } from '@messages';

// __dirname = packages/core/src/__tests__/architecture -> core's src root.
const SRC_ROOT = path.resolve(__dirname, '..', '..');
const REPOSITORY_ROOT = path.resolve(SRC_ROOT, '..', '..', '..');

const SKIP_DIRS = new Set<string>([
  path.join(SRC_ROOT, '__tests__'), // tests mock vscode by design
]);

// Catches static `import … from 'vscode'`, `import * as vscode from 'vscode'`,
// `require('vscode')`, AND dynamic `import('vscode')` / `await import('vscode')`
// (a prior TextSourceResolver used exactly that idiom — see decision tracker D15).
const VSCODE_IMPORT = new RegExp(
  [
    /from\s+['"]vscode['"]/.source,
    /import\s+\*\s+as\s+vscode\s+from\s+['"]vscode['"]/.source,
    /require\(\s*['"]vscode['"]\s*\)/.source,
    /import\(\s*['"]vscode['"]\s*\)/.source,
  ].join('|')
);

const HANDLERS_ROOT = path.join(
  SRC_ROOT,
  'application',
  'handlers'
);
const WORKSHOP_HANDLER_ROOT = path.join(HANDLERS_ROOT, 'domain', 'workshop');
const WORKSHOP_SESSION_COLLABORATOR_ROOT = path.join(
  SRC_ROOT,
  'application',
  'services',
  'workshop',
  'session'
);

const WORKSHOP_ROOM_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopRoomHandler.ts';
const MESSAGE_HANDLER_OWNER = 'application/handlers/MessageHandler.ts';
const WORKSHOP_SLICE_COMPOSITION_OWNER =
  'application/handlers/domain/workshop/WorkshopSliceComposition.ts';
const WORKSHOP_SESSION_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSessionMessageHandler.ts';
const WORKSHOP_SESSION_EXPORT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSessionExportHandler.ts';
const WORKSHOP_TODO_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopTodoHandler.ts';
const WORKSHOP_BOOKMARK_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopBookmarkHandler.ts';
const WORKSHOP_FIND_IN_CHAT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopFindInChatHandler.ts';
const WORKSHOP_EARLIER_TURNS_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopEarlierTurnsHandler.ts';
const WORKSHOP_REACTION_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopReactionHandler.ts';
const WORKSHOP_BOOKMARK_BROWSER_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopBookmarkBrowserHandler.ts';
const WORKSHOP_PROJECT_MEMORY_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopProjectMemoryHandler.ts';
const WORKSHOP_SAVED_TURN_MEMORY_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSavedTurnMemoryHandler.ts';
const WORKSHOP_MEMORY_DRAFT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopMemoryDraftHandler.ts';
const WORKSHOP_SESSION_DRAFT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSessionDraftHandler.ts';
const WORKSHOP_PROJECT_MEMORY_MANAGER_OWNER =
  'application/handlers/domain/workshop/WorkshopProjectMemoryManagerHandler.ts';
const WORKSHOP_PINNED_CONTEXT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopPinnedContextHandler.ts';
const WORKSHOP_FILE_EDIT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopFileEditHandler.ts';
const WORKSHOP_EDIT_OFFER_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopEditOfferHandler.ts';
const WORKSHOP_TRAILER_WARNING_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopTrailerWarningHandler.ts';
const WORKSHOP_TRAILER_RETRY_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopTrailerRetryHandler.ts';
const WORKSHOP_SAVED_SESSION_OPEN_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSavedSessionOpenHandler.ts';
const WORKSHOP_IMAGE_ATTACHMENT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopImageAttachmentHandler.ts';
const WORKSHOP_SESSION_FILE_SYNC_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSessionFileSyncHandler.ts';
const WORKSHOP_CONTEXT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopContextHandler.ts';
const WORKSHOP_EXCERPT_SCOPE_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopExcerptScopeHandler.ts';
const WORKSHOP_STANDING_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopStandingDirectiveHandler.ts';
const WORKSHOP_WIDGET_HOST_HANDLER_OWNER =
  'application/handlers/domain/workshop/widgets/WorkshopWidgetHostHandler.ts';
const WORKSHOP_GESTURE_HANDLER_OWNER =
  'application/handlers/domain/workshop/widgets/gesturePlayground/WorkshopGesturePlaygroundHandler.ts';
const WORKSHOP_CREATIVE_VARIATIONS_HANDLER_OWNER =
  'application/handlers/domain/workshop/widgets/creativeVariations/WorkshopCreativeVariationsHandler.ts';
const WORKSHOP_SHOW_VS_TELL_HANDLER_OWNER =
  'application/handlers/domain/workshop/widgets/showVsTell/WorkshopShowVsTellHandler.ts';
const WORKSHOP_LEXICAL_HANDLER_OWNER =
  'application/handlers/domain/workshop/widgets/lexicalGravity/WorkshopLexicalGravityHandler.ts';
const WORKSHOP_LIGHTBOX_TILE_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopLightboxTileHandler.ts';
const WORKSHOP_SELECTED_TEXT_HANDLER_OWNER =
  'application/handlers/domain/workshop/WorkshopSelectedTextHandler.ts';

/**
 * Complete inbound Workshop route ledger. MessageRouter rejects duplicates at
 * runtime; this static witness also catches missing registrations, registrations
 * added without a ledger entry, and a route moving to the wrong sibling.
 *
 * Excerpt/scope and context/resource routes stay grouped separately so each
 * sibling's ownership remains visible while the route inventory stays fixed.
 */
const WORKSHOP_ROUTE_OWNERS = [
  {
    owner: WORKSHOP_ROOM_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: [
      'WORKSHOP_RUN_TOOL',
      'WORKSHOP_QUICK_ACTION',
      'WORKSHOP_SEND_MESSAGE',
      'WORKSHOP_SELECT_PERSONA',
      'WORKSHOP_SET_CHAT_TARGET',
      'WORKSHOP_INVITE_GUEST',
      'WORKSHOP_DISMISS_GUEST',
      'WORKSHOP_SET_CONVERSATION_SETTINGS'
    ]
  },
  {
    owner: WORKSHOP_ROOM_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['CANCEL_WORKSHOP_REQUEST']
  },
  {
    owner: WORKSHOP_EXCERPT_SCOPE_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: [
      'WORKSHOP_SET_EXCERPT',
      'WORKSHOP_PICK_EXCERPT_FILE',
      'WORKSHOP_REREAD_EXCERPT',
      'WORKSHOP_SET_EXCERPT_RESOURCE',
      'WORKSHOP_SET_SESSION_SCOPE',
      'WORKSHOP_REPIN_EXCERPT'
    ]
  },
  {
    owner: WORKSHOP_CONTEXT_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: [
      'WORKSHOP_ADD_CONTEXT_TEXT',
      'WORKSHOP_ADD_CONTEXT_FILE',
      'WORKSHOP_REMOVE_CONTEXT_ATTACHMENT',
      'WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS',
      'WORKSHOP_UPDATE_CONTEXT_TEXT',
      'WORKSHOP_ADD_CONTEXT_RESOURCES',
      'WORKSHOP_ATTACH_MESSAGE_RESOURCES',
      'WORKSHOP_ATTACH_MESSAGE_FILE',
      'WORKSHOP_REMOVE_MESSAGE_ATTACHMENT',
      'WORKSHOP_STAGE_MESSAGE_TEXT',
      'WORKSHOP_RUN_CONTEXT_WIZARD'
    ]
  },
  {
    owner: WORKSHOP_CONTEXT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_REQUEST_MESSAGE_ATTACHMENT',
      'WORKSHOP_OPEN_MESSAGE_ATTACHMENT_FILE',
      'WORKSHOP_REQUEST_CONTEXT_ATTACHMENT',
      'WORKSHOP_OPEN_CONTEXT_ATTACHMENT_FILE',
      'WORKSHOP_REQUEST_READ_IN_RESOURCE',
      'WORKSHOP_OPEN_READ_IN_RESOURCE',
      'WORKSHOP_REQUEST_CONTEXT_CATALOG',
      'WORKSHOP_SEARCH_CONTEXT_RESOURCES'
    ]
  },
  {
    owner: WORKSHOP_TODO_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_TODO_ACTION', 'WORKSHOP_UNDO_TODO_STATUS']
  },
  {
    // The writer's Apply or Decline on a persona's context-paths card (ADR 2026-11-19 D27).
    owner: 'application/handlers/domain/workshop/WorkshopLocationsProposalHandler.ts',
    registration: 'mutation',
    messageTypes: ['WORKSHOP_APPLY_LOCATIONS_PROPOSAL']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopHighlightHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_SHOW_HIGHLIGHTS', 'WORKSHOP_CLEAR_HIGHLIGHTS', 'WORKSHOP_ANSWER_HIGHLIGHT_PROMPT']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopDraftEditHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_DRAFT_EDIT_ESTIMATE', 'WORKSHOP_DRAFT_EDIT_STOP']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopDraftEditHandler.ts',
    registration: 'mutation',
    messageTypes: ['WORKSHOP_DRAFT_EDIT_RUN', 'WORKSHOP_DRAFT_EDIT_CANCEL']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopReportBatchHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_REPORT_BATCH_ESTIMATE', 'WORKSHOP_REPORT_BATCH_STOP']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopReportBatchHandler.ts',
    registration: 'mutation',
    messageTypes: ['WORKSHOP_REPORT_BATCH_RUN', 'WORKSHOP_REPORT_BATCH_CANCEL']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopReadAloudHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_READ_ALOUD_ESTIMATE', 'WORKSHOP_READ_ALOUD_STOP', 'WORKSHOP_READ_ALOUD_CHECK']
  },
  {
    owner: 'application/handlers/domain/workshop/WorkshopReadAloudHandler.ts',
    registration: 'mutation',
    messageTypes: ['WORKSHOP_READ_ALOUD_RUN', 'WORKSHOP_READ_ALOUD_CANCEL', 'WORKSHOP_READ_ALOUD_DELETE']
  },
  {
    // A persona's passage-search card (ADR 2026-11-20 D20): the answers that lead to a room change wait behind the gate.
    owner: 'application/handlers/domain/workshop/WorkshopPassageSearchHandler.ts',
    registration: 'mutation',
    messageTypes: ['WORKSHOP_PASSAGE_SEARCH_RUN', 'WORKSHOP_PASSAGE_SEARCH_CANCEL', 'WORKSHOP_PASSAGE_SEARCH_SEND']
  },
  {
    // Its price is a read, and Stop, Discard and Open report touch only this window's search and results.
    owner: 'application/handlers/domain/workshop/WorkshopPassageSearchHandler.ts',
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_PASSAGE_SEARCH_ESTIMATE',
      'WORKSHOP_PASSAGE_SEARCH_STOP',
      'WORKSHOP_PASSAGE_SEARCH_DISCARD',
      'WORKSHOP_PASSAGE_SEARCH_OPEN_REPORT'
    ]
  },
  {
    // Recover… writes saved sessions on the coordinator's queue, never the room (ADR 2026-11-19 D6e).
    owner: 'application/handlers/domain/workshop/WorkshopNamedSessionRecoveryRoute.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_RECOVER_NAMED_SESSION']
  },
  {
    owner: WORKSHOP_BOOKMARK_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_SET_TURN_BOOKMARK', 'WORKSHOP_RENAME_BOOKMARK']
  },
  {
    owner: WORKSHOP_BOOKMARK_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_REQUEST_TURN_PREVIEW']
  },
  {
    owner: WORKSHOP_FIND_IN_CHAT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_FIND_IN_CHAT']
  },
  {
    // A read (ADR 2026-11-17 D4): it writes nothing and joins no gate.
    owner: WORKSHOP_EARLIER_TURNS_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_REQUEST_EARLIER_TURNS']
  },
  {
    owner: WORKSHOP_REACTION_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_SET_TURN_REACTION', 'WORKSHOP_HIDE_TURN_REACTION']
  },
  // The Bookmarks screen's reads (ADR 2026-11-05 D8): through recall, never behind the gate.
  {
    // The To-dos screen's reads (ADR 2026-12-04 D3, D6): pages, and the saved-item screen's reveal in another
    // tab (the To-dos and Reactions tabs share it), never behind the gate.
    owner: 'application/handlers/domain/workshop/WorkshopTodoBrowserHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_REQUEST_TODO_PAGE', 'WORKSHOP_CANCEL_TODO_PAGE', 'WORKSHOP_SAVED_SCREEN_REVEAL_AT']
  },
  {
    // The Reactions tab's reads (ADR 2026-12-04 D10): saved sessions' pages and the open room's reacted messages.
    owner: 'application/handlers/domain/workshop/WorkshopReactionBrowserHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_REQUEST_REACTION_PAGE', 'WORKSHOP_CANCEL_REACTION_PAGE', 'WORKSHOP_REQUEST_LIVE_REACTIONS']
  },
  {
    // The Reports tab (ADR 2026-12-15 addendum R1, R2): a report belongs to a file, not a room, so never the gate.
    owner: 'application/handlers/domain/workshop/WorkshopReportBrowserHandler.ts',
    registration: 'direct',
    messageTypes: ['WORKSHOP_REPORT_BROWSER_REQUEST']
  },
  {
    // The To-dos screen's Complete, Dismiss, Reopen and Undo (ADR 2026-12-04 D4): behind the room's gate.
    owner: 'application/handlers/domain/workshop/WorkshopTodoBrowserHandler.ts',
    registration: 'mutation',
    messageTypes: ['WORKSHOP_TODO_SCREEN_CHANGE', 'WORKSHOP_TODO_SCREEN_UNDO']
  },
  {
    owner: WORKSHOP_BOOKMARK_BROWSER_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_REQUEST_BOOKMARK_PAGE',
      'WORKSHOP_CANCEL_BOOKMARK_PAGE',
      'WORKSHOP_REQUEST_LIVE_BOOKMARKS',
      'WORKSHOP_REQUEST_SAVED_TURN_PREVIEW'
    ]
  },
  // Project memory's writes (ADR 2026-11-04 D13; Slice 3): room changes behind
  // the gate, the sheet's reads direct.
  {
    owner: WORKSHOP_PROJECT_MEMORY_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: [
      'WORKSHOP_MEMORY_PROPOSAL_ACTION',
      'WORKSHOP_SAVE_TURN_TO_MEMORY',
      'WORKSHOP_MEMORY_CREATE',
      'WORKSHOP_MEMORY_UPDATE',
      'WORKSHOP_MEMORY_FORGET'
    ]
  },
  {
    owner: WORKSHOP_PROJECT_MEMORY_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_MEMORY_REQUEST_EDIT', 'WORKSHOP_MEMORY_ESTIMATE']
  },
  // "Remember this" on a saved session's bookmark (Bookmark Recall Slice 3): a write, behind the gate.
  {
    owner: WORKSHOP_SAVED_TURN_MEMORY_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_SAVE_SAVED_TURN_TO_MEMORY']
  },
  // The helper's draft of a memory (Helper Agent Slice 2): it writes nothing, so it waits on no gate.
  {
    owner: WORKSHOP_MEMORY_DRAFT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_MEMORY_DRAFT_REQUEST', 'WORKSHOP_MEMORY_DRAFT_CANCEL', 'WORKSHOP_REQUEST_HELPER_DRAFTS_SETTING']
  },
  // The helper's draft of a session's name and topics (ADR 2026-12-04 D7): it writes no file, so it waits on no gate.
  {
    owner: WORKSHOP_SESSION_DRAFT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_SESSION_DRAFT_REQUEST', 'WORKSHOP_SESSION_DRAFT_CANCEL']
  },
  // Slice 4b's manager routes change no room state (no receipt, no snapshot), so none waits on the gate.
  {
    owner: WORKSHOP_PROJECT_MEMORY_MANAGER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_MEMORY_LIST', 'WORKSHOP_MEMORY_MANAGER_ACTION']
  },
  // Pinned context's tab (Pinned Context Slice 3): the list's changes touch no
  // room, so they are direct; Attach missing changes the room, behind the gate.
  {
    owner: WORKSHOP_PINNED_CONTEXT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_REQUEST_PINNED_CONTEXT',
      'WORKSHOP_PIN_CONTEXT_RESOURCES',
      'WORKSHOP_PIN_CONTEXT_ATTACHMENTS',
      'WORKSHOP_PIN_CONTEXT_PICK_FILE',
      'WORKSHOP_UNPIN_CONTEXT',
      'WORKSHOP_MOVE_PINNED_CONTEXT',
      'WORKSHOP_OPEN_PINNED_CONTEXT_FILE'
    ]
  },
  {
    owner: WORKSHOP_PINNED_CONTEXT_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_ATTACH_PINNED_CONTEXT']
  },
  // A file-edit card's actions change the room, behind the gate; its rewrite preview is a read (ADR 2026-11-05 D8, D9).
  {
    owner: WORKSHOP_FILE_EDIT_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_FILE_EDIT_ACTION']
  },
  {
    owner: WORKSHOP_FILE_EDIT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_FILE_EDIT_PREVIEW']
  },
  // A press on a reply's edit offer starts a run, behind the gate (ADR 2026-11-10 D4).
  {
    owner: WORKSHOP_EDIT_OFFER_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_EDIT_OFFER_ACTION']
  },
  // Dismiss on a dropped trailer's warning, behind the gate (ADR 2026-12-04 D2).
  {
    owner: WORKSHOP_TRAILER_WARNING_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_DISMISS_TRAILER_WARNING']
  },
  // Try again on it, behind the gate: a host-directed run (ADR 2026-12-04 D5).
  {
    owner: WORKSHOP_TRAILER_RETRY_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_TRAILER_RETRY']
  },
  // A session file's banner choice (ADR 2026-12-09 D5, D7): it reloads, keeps or writes the room, behind the gate.
  {
    owner: WORKSHOP_SESSION_FILE_SYNC_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_SESSION_FILE_SYNC_CHOICE']
  },
  // A persona's saved-session link opened in a tab: a read, never behind the gate (ADR 2026-12-04 D13).
  {
    owner: WORKSHOP_SAVED_SESSION_OPEN_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_OPEN_SAVED_SESSION']
  },
  // Images on a message (ADR 2026-12-09 D3, D10): the picker and thumbnails are reads; the stage is behind the gate.
  {
    owner: WORKSHOP_IMAGE_ATTACHMENT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_PICK_IMAGE', 'WORKSHOP_REQUEST_IMAGE_THUMBNAILS', 'WORKSHOP_REQUEST_IMAGE', 'WORKSHOP_OPEN_IMAGE_FILE']
  },
  {
    owner: WORKSHOP_IMAGE_ATTACHMENT_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_STAGE_IMAGE']
  },
  {
    owner: WORKSHOP_SESSION_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: [
      'WORKSHOP_REFRESH_CONTEXT_FILES',
      'WORKSHOP_SET_MODEL_PIN',
      'WORKSHOP_RESET_SESSION',
      'WORKSHOP_REWIND_SESSION',
      'WORKSHOP_BRANCH_SESSION',
      'WORKSHOP_SAVE_SESSION',
      'WORKSHOP_OPEN_SESSION',
      'WORKSHOP_RENAME_SESSION',
      'WORKSHOP_SET_SESSION_DESCRIPTION',
      'WORKSHOP_DUPLICATE_SESSION',
      'WORKSHOP_DELETE_SESSION'
    ]
  },
  {
    owner: WORKSHOP_SESSION_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_REQUEST_SESSION',
      'WORKSHOP_LIST_SESSIONS',
      'WORKSHOP_REVEAL_SESSION'
    ]
  },
  {
    // Read-only: export never changes the room, so it bypasses the mutation
    // gate and checks for an in-flight room replacement itself.
    owner: WORKSHOP_SESSION_EXPORT_HANDLER_OWNER,
    registration: 'direct',
    // Lane D (ADR 2026-12-09 D7): the webview's answer to the HTML export's diagram request.
    messageTypes: ['WORKSHOP_EXPORT_SESSION', 'WORKSHOP_EXPORT_DIAGRAMS_RESULT']
  },
  {
    owner: WORKSHOP_GESTURE_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_GESTURE_PLAYGROUND_GENERATE',
      'CANCEL_GESTURE_PLAYGROUND_GENERATE_REQUEST'
    ]
  },
  {
    owner: WORKSHOP_CREATIVE_VARIATIONS_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_CREATIVE_VARIATIONS_GENERATE',
      'CANCEL_CREATIVE_VARIATIONS_GENERATE_REQUEST'
    ]
  },
  {
    owner: WORKSHOP_SHOW_VS_TELL_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_SHOW_VS_TELL_GENERATE',
      'CANCEL_SHOW_VS_TELL_GENERATE_REQUEST'
    ]
  },
  {
    owner: WORKSHOP_WIDGET_HOST_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_COMMIT_WIDGET']
  },
  {
    owner: WORKSHOP_WIDGET_HOST_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_REQUEST_WIDGET_CONFIG']
  },
  {
    owner: WORKSHOP_LEXICAL_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: [
      'WORKSHOP_REQUEST_LEXICAL_GRAVITY_LENSES',
      'WORKSHOP_PREVIEW_LEXICAL_GRAVITY',
      'WORKSHOP_BUILD_LEXICAL_GRAVITY_LENS',
      // ADR 2026-10-19 D11: a Build lens subject handed over from the Lightbox.
      // Direct: it only opens the sheet prefilled and changes no session state.
      'WORKSHOP_OPEN_LEXICAL_GRAVITY_BUILD'
    ]
  },
  {
    owner: WORKSHOP_LEXICAL_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_SAVE_LEXICAL_GRAVITY_LENSES']
  },
  {
    // Lightbox Slice 4 (ADR 2026-10-19 D11): the provider's offer is direct,
    // since holding it changes no session state.
    owner: WORKSHOP_LIGHTBOX_TILE_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_STAGE_LIGHTBOX_TILE']
  },
  {
    // Staging is a session mutation: persisted, so it waits behind a session
    // save or replacement and is refused as busy while one is pending.
    owner: WORKSHOP_LIGHTBOX_TILE_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_ACCEPT_LIGHTBOX_TILE']
  },
  {
    // Selected Text (ADR 2026-11-14 D12, D14): the provider's offer and the
    // toggle's watch are direct, since neither changes session state.
    owner: WORKSHOP_SELECTED_TEXT_HANDLER_OWNER,
    registration: 'direct',
    messageTypes: ['WORKSHOP_STAGE_SELECTED_TEXT', 'WORKSHOP_SELECTED_TEXT_WATCH']
  },
  {
    // Staging the selection is a session mutation, as a tile's is.
    owner: WORKSHOP_SELECTED_TEXT_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: ['WORKSHOP_ACCEPT_SELECTED_TEXT']
  },
  {
    owner: WORKSHOP_STANDING_HANDLER_OWNER,
    registration: 'mutation',
    messageTypes: [
      'WORKSHOP_APPLY_STANDING_WIDGET',
      'WORKSHOP_REMOVE_STANDING_WIDGET'
    ]
  }
] as const;

const WORKSHOP_CONTEXT_INTAKE_SERVICE = path.join(
  SRC_ROOT,
  'application',
  'services',
  'workshop',
  'WorkshopContextIntakeService.ts'
);
const WORKSHOP_CONTEXT_INTAKE_FORBIDDEN_REFERENCES = [
  'MessageType',
  'MessageRouter',
  'MessageTransport',
  'WorkshopSessionService',
  'LogSink'
] as const;
const WORKSHOP_EXTRACTED_HANDLER_SLICES = [
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopSessionMessageHandler.ts'),
    reference: /WorkshopSessionMessageHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopContextHandler.ts'),
    reference: /WorkshopContextHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopExcerptScopeHandler.ts'),
    reference: /WorkshopExcerptScopeHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopTodoHandler.ts'),
    reference: /WorkshopTodoHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopBookmarkHandler.ts'),
    reference: /WorkshopBookmarkHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopBookmarkBrowserHandler.ts'),
    reference: /WorkshopBookmarkBrowserHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopReactionHandler.ts'),
    reference: /WorkshopReactionHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopProjectMemoryHandler.ts'),
    reference: /WorkshopProjectMemoryHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopProjectMemoryManagerHandler.ts'),
    reference: /WorkshopProjectMemoryManagerHandler/
  },
  {
    file: path.join(WORKSHOP_HANDLER_ROOT, 'WorkshopSessionExportHandler.ts'),
    reference: /WorkshopSessionExportHandler/
  }
] as const;
const WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES = [
  'WorkshopBookmarkBrowserHandler',
  'WorkshopBookmarkHandler',
  'WorkshopContextHandler',
  'WorkshopExcerptScopeHandler',
  'WorkshopCreativeVariationsHandler',
  'WorkshopEarlierTurnsHandler',
  'WorkshopFindInChatHandler',
  'WorkshopEditOfferHandler',
  'WorkshopFileEditHandler',
  'WorkshopGesturePlaygroundHandler',
  'WorkshopHighlightHandler',
  'WorkshopLexicalGravityHandler',
  'WorkshopImageAttachmentHandler',
  'WorkshopLightboxTileHandler',
  'WorkshopLocationsProposalHandler',
  'WorkshopMemoryDraftHandler',
  'WorkshopDraftEditHandler',
  'WorkshopReportBatchHandler',
  'WorkshopReadAloudHandler',
  'WorkshopPassageSearchHandler',
  'WorkshopPinnedContextHandler',
  'WorkshopProjectMemoryHandler',
  'WorkshopProjectMemoryManagerHandler',
  'WorkshopReactionBrowserHandler',
  'WorkshopReactionHandler',
  'WorkshopReportBrowserHandler',
  'WorkshopSavedSessionOpenHandler',
  'WorkshopSavedTurnMemoryHandler',
  'WorkshopSelectedTextHandler',
  'WorkshopSessionDraftHandler',
  'WorkshopSessionExportHandler',
  'WorkshopSessionFileSyncHandler',
  'WorkshopSessionMessageHandler',
  'WorkshopShowVsTellHandler',
  'WorkshopStandingDirectiveHandler',
  'WorkshopTodoBrowserHandler',
  'WorkshopTodoHandler',
  'WorkshopTrailerRetryHandler',
  'WorkshopTrailerWarningHandler',
  'WorkshopWidgetHostHandler'
] as const;

const MODULE_REFERENCE = new RegExp(
  [
    String.raw`import\s+(?:type\s+)?(?:[\w$*{},\s]+?\s+from\s+)?['"][^'"]+['"]`,
    String.raw`import\(\s*['"][^'"]+['"]\s*\)`,
    String.raw`require\(\s*['"][^'"]+['"]\s*\)`,
  ].join('|'),
  'g'
);
const GESTURE_FEATURE_REFERENCE = /(?:GesturePlayground|gesturePlayground|gesture-playground)/;
const LEXICAL_FEATURE_REFERENCE = /(?:LexicalGravity|lexicalGravity|lexical-gravity)/;
const CREATIVE_VARIATIONS_FEATURE_REFERENCE = /(?:CreativeVariations|creativeVariations|creative-variations)/;
const SHOW_VS_TELL_FEATURE_REFERENCE = /(?:ShowVsTell|showVsTell|show-vs-tell)/;

/**
 * Closed feature inventory for cross-slice architecture witnesses. A feature
 * joins only when its first named source module lands; reserved catalog ids are
 * not implementations.
 */
interface WorkshopFeatureBoundaryDescriptor {
  readonly widgetId: PersistedWorkshopWidgetId;
  readonly name: string;
  readonly pathReference: RegExp;
  readonly importReference: RegExp;
  readonly semanticTokenSources: readonly string[];
  readonly minimumSourceFiles: number;
}

const WORKSHOP_FEATURE_BOUNDARIES: readonly WorkshopFeatureBoundaryDescriptor[] = [
  {
    widgetId: 'gesture-playground',
    name: 'Gesture Playground',
    pathReference: /GesturePlayground/i,
    importReference: GESTURE_FEATURE_REFERENCE,
    semanticTokenSources: [
      String.raw`\b[A-Za-z0-9_]*(?:(?:Gesture|gesture)[A-Z])[A-Za-z0-9_]*\b`,
      String.raw`\b[A-Z0-9_]*GESTURE_[A-Z0-9_]+\b`,
      String.raw`\b[a-z0-9_-]*gesture[_-][a-z0-9_-]+\b`,
      String.raw`\bGesture\s+Playground\b`,
      String.raw`\b(?:target_missing_from_context|invalid_source_references)\b`
    ],
    minimumSourceFiles: 5
  },
  {
    widgetId: 'lexical-gravity',
    name: 'Lexical Gravity',
    pathReference: /LexicalGravity/i,
    importReference: LEXICAL_FEATURE_REFERENCE,
    semanticTokenSources: [
      String.raw`\b[A-Za-z0-9_]*(?:(?:Lexical|lexical)[A-Z])[A-Za-z0-9_]*\b`,
      String.raw`\b[A-Z0-9_]*LEXICAL_[A-Z0-9_]+\b`,
      String.raw`\b[a-z0-9_-]*lexical[_-][a-z0-9_-]+\b`,
      String.raw`\bLexical\s+Gravity\b`,
      String.raw`\b(?:LENS_SLUGS|WEIGHT_STEP|lensSlug|metaphorPull|lens-slug|metaphor-pull|unsupported_lens|invalid_weight|invalid_reach|invalid_metaphor_pull)\b`
    ],
    minimumSourceFiles: 1
  },
  {
    widgetId: 'creative-variations',
    name: 'Creative Variations',
    pathReference: /CreativeVariations/i,
    importReference: CREATIVE_VARIATIONS_FEATURE_REFERENCE,
    semanticTokenSources: [
      String.raw`\b[A-Za-z0-9_]*(?:(?:CreativeVariations|creativeVariations)[A-Z])[A-Za-z0-9_]*\b`,
      String.raw`\b[A-Z0-9_]*CREATIVE_VARIATIONS_[A-Z0-9_]+\b`,
      String.raw`\b[a-z0-9_-]*creative[_-]variations[a-z0-9_-]*\b`,
      String.raw`\bCreative\s+Variations\b`,
      String.raw`\b(?:subjectText|mustSurvive|mustNotChange|requestedCount|invalid_distance|invalid_requested_count|subject-passage|must-survive|must-not-change|creative-aim|sampling-distance|take-count)\b`,
      String.raw`(?:(?<=\.)\b(?:aim|distance)\b|\b(?:aim|distance)\b(?=\s*:))`
    ],
    minimumSourceFiles: 3
  },
  {
    widgetId: 'show-vs-tell',
    name: 'Show vs. Tell',
    pathReference: /ShowVsTell/i,
    importReference: SHOW_VS_TELL_FEATURE_REFERENCE,
    // Shared narrative-handling position and lever ids are deliberately absent:
    // they belong to narrativeHandlingVocabulary, not to this feature.
    semanticTokenSources: [
      String.raw`\b[A-Za-z0-9_]*(?:(?:ShowVsTell|showVsTell)[A-Z])[A-Za-z0-9_]*\b`,
      String.raw`\b[A-Z0-9_]*SHOW_VS_TELL_[A-Z0-9_]+\b`,
      String.raw`\b[a-z0-9_-]*show[_-]vs[_-]tell[a-z0-9_-]*\b`,
      String.raw`\bShow\s+vs\.\s+Tell\b`,
      String.raw`\b(?:focalCharacter|lengthBudget|told-cleanly|shown-as-evidence|shown-from-inside|observable-action|sensory-evidence|dialogue-subtext|summary-exposition|plus-one-sentence|plus-one-paragraph|svtw)\b`
    ],
    // Slice 7 added ShowVsTellConstraintsPanel, ShowVsTellSheetHeader,
    // ShowVsTellCheckpointNormalization, showVsTellSourceRules, and useShowVsTellIntake.
    minimumSourceFiles: 33
  }
];

/** One-shot slices receive selected text through UI contracts, never host write authority. */
const ONE_SHOT_FORBIDDEN_IMPORT_REFERENCE = new RegExp(
  String.raw`\b(?:Platform|EditorContext|FileSystem|Workspace|ShellService|DocumentEditor|IssueAnnotator|WorkshopTurnBubble|parseVariations|VARIATION_HEADING)\b`
);
const ONE_SHOT_PLATFORM_MODULE_REFERENCE = new RegExp(
  String.raw`(?:from\s+|import\(\s*|require\(\s*)['"]@/platform(?:/[^'"]*)?['"]`
);
const ONE_SHOT_ALLOWED_PLATFORM_IMPORT = new RegExp(
  String.raw`^import\s+(?:type\s+)?{\s*LogSink\s*}\s+from\s+['"]@/platform['"]$`
);
const WORKSHOP_FEATURE_SEMANTICS_TOKEN_SOURCE = WORKSHOP_FEATURE_BOUNDARIES
  .flatMap(({ semanticTokenSources }) => semanticTokenSources)
  .join('|');
const WORKSHOP_NON_FEATURE_SEMANTIC_COLLISIONS = new Set([
  'lexicalDensity',
  'calculateLexicalDensityPercent',
  'lexical_density',
  'gesture-analysis',
  // Craft Flags' gesture strain (Draft Edit Slice 3c part 3) is a flag category, not the Workshop's Gesture Playground.
  'GESTURE_STRAIN_KINDS',
  'GESTURE_STRAIN_DEFINITIONS',
  'GestureStrainKind',
  '31-gesture-example'
]);

interface WorkshopFeatureSemanticOccurrence {
  readonly line: number;
  readonly column: number;
  readonly token: string;
}

function collectWorkshopFeatureSemanticOccurrences(
  source: string
): WorkshopFeatureSemanticOccurrence[] {
  return source.split('\n').flatMap((line, lineIndex) => [
    ...line.matchAll(new RegExp(WORKSHOP_FEATURE_SEMANTICS_TOKEN_SOURCE, 'g'))
  ].flatMap((match) => WORKSHOP_NON_FEATURE_SEMANTIC_COLLISIONS.has(match[0])
    ? []
    : [{
        line: lineIndex + 1,
        column: (match.index ?? 0) + 1,
        token: match[0]
      }]));
}

function matchesApprovedFeatureToken(token: string, allowedToken: RegExp): boolean {
  const stableFlags = allowedToken.flags.replace(/[gy]/g, '');
  return new RegExp(`^(?:${allowedToken.source})$`, stableFlags).test(token);
}

interface ApprovedGenericFeatureSurface {
  readonly file: string;
  readonly reason: string;
  /** Matches the complete extracted semantic token, never an arbitrary source line. */
  readonly allowedToken: RegExp;
}

/**
 * Generic-path modules may name a feature only at an explicit family boundary.
 * Keeping the list here makes the inverse of the feature-path witness reviewable:
 * a new generic owner cannot silently acquire feature vocabulary just because its
 * path never names that feature.
 */
const WORKSHOP_APPROVED_GENERIC_FEATURE_SURFACES: readonly ApprovedGenericFeatureSurface[] = [
  {
    file: 'shared/constants/workshopNotices.ts',
    reason: 'startup-tour screenshot names, one per shot',
    allowedToken: /show-vs-tell-(?:continuum|kept-variant)/
  },
  {
    file: 'application/handlers/MessageHandler.ts',
    reason: 'composition-root feature-service wiring',
    allowedToken: /(?:creativeVariationsService|showVsTellService|gesturePlayground(?:Service)?|lexicalGravity(?:LensRepository|ModelService)?)/
  },
  {
    file: 'application/handlers/MessageHandlerContracts.ts',
    reason: 'composition-root service contract',
    allowedToken: /(?:Creative Variations|CreativeVariationsService|creativeVariationsService|Show vs\. Tell|ShowVsTellService|showVsTellService|Gesture Playground|Lexical Gravity|GesturePlaygroundService|LexicalGravity(?:LensRepository|ModelService)|gesturePlaygroundService|lexicalGravity(?:LensRepository|ModelService))/
  },
  {
    file: 'application/handlers/domain/workshop/WorkshopSliceComposition.ts',
    reason: 'Workshop-internal feature-slice composition owner',
    allowedToken: /(?:WorkshopCreativeVariationsHandler|CreativeVariationsWorkupId|createCreativeVariationsWorkupIdFactory|creativeVariationsHandler|WorkshopShowVsTellHandler|ShowVsTellWorkupId|createShowVsTellWorkupIdFactory|showVsTell(?:Handler)?|show-vs-tell|WorkshopGesturePlayground(?:Handler|ServicePort)|WorkshopLexicalGravity(?:Handler|ModelPort|RepositoryPort)|gesture-playground|gesturePlayground(?:Handler)?|creative-variations|lexicalGravity(?:Handler)?)/
  },
  {
    file: 'application/handlers/domain/workshop/WorkshopRouteContracts.ts',
    reason: 'Workshop-internal composition contract owner',
    allowedToken: /(?:WorkshopCreativeVariations(?:Handler|ServicePort)|creativeVariations|WorkshopShowVsTell(?:Handler|ServicePort)|showVsTell|WorkshopGesturePlayground(?:Handler|ServicePort)|WorkshopLexicalGravity(?:Handler|ModelPort|RepositoryPort)|gesturePlayground|lexicalGravity)/
  },
  {
    file: 'application/services/workshop/widgets/WorkshopWidgetPersistenceLifecycle.ts',
    reason: 'closed persisted-config lifecycle registry',
    allowedToken: /(?:(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)(?:ConfigCodec|CheckpointNormalization)|assert(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)Draft(?:CheckpointShape|Integrity|Shape)|normalize(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)DraftForHydration|gesture-playground|gesturePlayground|lexical-gravity|lexicalGravity|creative-variations|creativeVariations|show-vs-tell)/
  },
  {
    file: 'application/services/workshop/WorkshopSessionStateV1Shape.ts',
    reason: 'closed persisted union validator',
    allowedToken: /(?:(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)ConfigCodec|assert(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)(?:Draft|RecommendationSeed)Shape|gesture-playground|gesturePlayground|lexical-gravity|lexicalGravity|creative-variations|creativeVariations|show-vs-tell)/
  },
  {
    file: 'application/services/workshop/widgets/WorkshopWidgetRecommendationRejectionCopy.ts',
    reason: 'recommendation rejection copy, moved verbatim out of WorkshopRunCompletion (Message Reactions Slice 3)',
    allowedToken: /(?:lengthBudget|lensSlug|metaphorPull|unsupported_lens|invalid_weight|invalid_reach|invalid_metaphor_pull|target_missing_from_context|invalid_source_references|subjectText|mustSurvive|mustNotChange|aim|distance|requestedCount|invalid_distance|invalid_requested_count)/
  },
  {
    file: 'application/services/workshop/WorkshopRunCompletion.ts',
    reason: 'recommendation source-availability boundary',
    allowedToken: /(?:gesture-playground|lexical-gravity|creative-variations|show-vs-tell|lengthBudget|lensSlug|metaphorPull|unsupported_lens|invalid_weight|invalid_reach|invalid_metaphor_pull|target_missing_from_context|invalid_source_references|subjectText|mustSurvive|mustNotChange|aim|distance|requestedCount|invalid_distance|invalid_requested_count)/
  },
  {
    file: 'application/services/workshop/WorkshopSessionRecords.ts',
    reason: 'closed recommendation-clone dispatch',
    allowedToken: /(?:gesture-playground|lexical-gravity|creative-variations|show-vs-tell)/
  },
  {
    file: 'application/services/workshop/directives/WorkshopStandingDirectiveOperations.ts',
    reason: 'approved closed standing-feature registry',
    allowedToken: /(?:LEXICAL_GRAVITY_STANDING_DIRECTIVE_OPERATIONS|LexicalGravityStandingDirectiveOperations|WorkshopLexicalGravityStandingDirectiveApplyRequest|lexical-gravity|lexicalGravity)/
  },
  {
    file: 'application/services/workshop/widgets/WorkshopWidgetConfigLedger.ts',
    reason: 'explicit widget-family draft union owner',
    allowedToken: /(?:WorkshopGesturePlaygroundDraft|WorkshopLexicalGravityDraft|WorkshopCreativeVariationsDraft|WorkshopShowVsTellDraft|gesture-playground|lexical-gravity|creative-variations|show-vs-tell)/
  },
  {
    file: 'application/services/workshop/widgets/WorkshopWidgetConfigOperations.ts',
    reason: 'closed widget-config operations dispatch',
    allowedToken: /(?:(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)ConfigCodec|clone(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)Draft|summarize(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)Draft|gesture-playground|gesturePlayground|lexical-gravity|lexicalGravity|creative-variations|creativeVariations|show-vs-tell)/
  },
  {
    file: 'application/services/workshop/widgets/WorkshopOneShotWidgetCommitOperations.ts',
    reason: 'closed one-shot feature-preparation dispatch',
    allowedToken: /(?:(?:GesturePlayground|CreativeVariations|ShowVsTell)OneShotCommit|prepare(?:GesturePlayground|CreativeVariations|ShowVsTell)OneShotCommit|gesture-playground|gesturePlayground|creative-variations|creativeVariations|show-vs-tell)/
  },
  {
    file: 'application/services/workshop/widgets/WorkshopWidgetRecommendationOperations.ts',
    reason: 'closed widget-recommendation registry and prompt composer',
    allowedToken: /(?:(?:GESTURE_PLAYGROUND|LEXICAL_GRAVITY|CREATIVE_VARIATIONS|SHOW_VS_TELL)_WIDGET_RECOMMENDATION_ENTRY|(?:GesturePlayground|LexicalGravity|CreativeVariations|ShowVsTell)Recommendation(?:Field|InvalidFieldReason)?|gesture-playground|gesturePlayground|lexical-gravity|lexicalGravity|creative-variations|creativeVariations|show-vs-tell|gesture(?:CharacterNotes|Context|RecommendationFrameAllowance|SourceReference|TargetPhrase|WriterInstructions)Characters)/
  },
  {
    file: 'shared/types/messages/recovery.ts',
    reason: 'closed rejected-model-response contract registry',
    allowedToken: /(?:RECOVERABLE_RESPONSE_CONTRACTS|RecoverableToolName|RejectedModelResponseContract|creative-variations(?:-[a-z0-9]+)*|show-vs-tell(?:-[a-z0-9]+)*|gesture-playground(?:-[a-z0-9]+)*|lexical-gravity(?:-[a-z0-9]+)*|(?:END_)?(?:CREATIVE_VARIATIONS|SHOW_VS_TELL|GESTURE|LEXICAL)_[A-Z0-9_]+)/
  },
  {
    file: 'index.ts',
    reason: 'core public composition barrel',
    allowedToken: /(?:CreativeVariationsService|ShowVsTellService|GesturePlaygroundDirective|GesturePlaygroundService|LexicalGravityLensRepository|LexicalGravityModelService|buildGestureDirective|gesturePlayground)/
  },
  {
    file: 'presentation/webview/WorkshopApp.tsx',
    reason: 'Workshop presentation composition root',
    allowedToken: /(?:WorkshopShowVsTellModal|clearShowVsTellTransientState|show-vs-tell|showVsTellAuthoring|showVsTellOpening|useShowVsTellAuthoring|CREATIVE_VARIATIONS_HIGH_OVERLAP_SCORE|CreativeVariationsDistinctness|GESTURE_DICTIONARY_RESULT_TOOL_NAME|Gesture Playground|WorkshopCreativeVariationsModal|WorkshopGesturePlaygroundModal|WorkshopLexicalGravityModal|clearCreativeVariationsTransientState|closeCreativeVariations|closeGesturePlayground|closeLexicalGravity|copyCreativeVariation|copyGestureDictionary|creative-variations|creative_variations|creativeVariations|creativeVariationsAuthoring|creativeVariationsOpening|gesture-playground|gesturePlayground|gesturePlaygroundOpening|lexicalGravity|lexicalGravityBuild|lexicalGravityOpening|onCloseCreativeVariations|onCloseGesturePlayground|onCloseLexicalGravity|saveGestureDictionary|useCreativeVariations|useCreativeVariationsAuthoring|useGesturePlayground|useLexicalGravity)/
  },
  {
    file: 'presentation/webview/components/SettingsOverlay.tsx',
    reason: 'writer-facing model-setting description',
    allowedToken: /Gesture Playground/
  },
  {
    file: 'presentation/webview/components/workshop/WorkshopTurnBubble.tsx',
    reason: 'closed widget-recommendation presentation dispatch',
    allowedToken: /(?:gesture-playground|lexical-gravity|creative-variations|show-vs-tell|Show vs\. Tell|lensSlug|subjectText)/
  },
  {
    file: 'presentation/webview/components/workshop/workshopWidgetIcons.ts',
    reason: 'closed widget-icon presentation registry',
    allowedToken: /(?:gesture-playground|lexical-gravity|creative-variations|show-vs-tell)/
  },
  {
    file: 'presentation/webview/components/workshop/WorkshopNoticeModal.tsx',
    reason: 'startup tour names a release\'s features and their screenshots',
    allowedToken: /(?:Show vs\. Tell|show-vs-tell-(?:continuum|kept-variant)|Lexical Gravity)/
  },
  {
    file: 'presentation/webview/hooks/domain/workshop/controllers/useWorkshopWidgetOpening.ts',
    reason: 'closed widget-opening presentation controller',
    allowedToken: /(?:WorkshopShowVsTellOpening|WorkshopShowVsTellRecommendationSeed|WorkshopShowVsTellWidgetConfigSnapshot|setShowVsTellOpening|show-vs-tell|showVsTellOpening|Show vs\. Tell|Creative Variations|WorkshopCreativeVariations(?:Opening|RecommendationSeed|WidgetConfigSnapshot)|WorkshopGesturePlayground(?:Opening|RecommendationSeed|WidgetConfigSnapshot)|WorkshopLexicalGravity(?:BuildSeedAnswerPayload|BuildSeedHost|BuildSeedPayload|Draft|Opening|RecommendationSeed|WidgetConfigSnapshot)|answerLexicalGravityBuildSeed|lexicalGravityBuild(?:Seed)?|openLexicalGravityBuildSeed|closeCreativeVariations|closeGesturePlayground|closeLexicalGravity|creative-variations|creativeVariationsOpening|gesture-playground|gesturePlaygroundOpening|lexical-gravity|lexicalGravityOpening|onCloseCreativeVariations|onCloseGesturePlayground|onCloseLexicalGravity|setCreativeVariationsOpening|setGesturePlaygroundOpening|setLexicalGravityOpening)/
  },
  {
    file: 'presentation/webview/hooks/domain/workshop/dispatchWorkshopSelectionData.ts',
    reason: 'closed Workshop selection-target presentation dispatch',
    allowedToken: /(?:handleCreativeVariationsSubject|handleShowVsTell(?:Beat|Passage)|workshop_creative_variations_subject|workshop_show_vs_tell_(?:beat|passage))/
  },
  {
    file: 'presentation/webview/hooks/domain/workshop/dispatchWorkshopWidgetActionResult.ts',
    reason: 'closed widget-result presentation dispatch',
    allowedToken: /(?:handleCreativeVariationsActionResult|handleShowVsTellActionResult|handleGestureActionResult|handleLexicalActionResult)/
  },
  {
    file: 'presentation/webview/hooks/domain/workshop/useWorkshopStandingDirectives.ts',
    reason: 'standing-directive presentation integration seam',
    allowedToken: /(?:LexicalGravityDirective|formatLexicalGravitySummary|lexical-gravity|lexicalGravity)/
  },
  {
    file: 'presentation/webview/hooks/useWorkshopAppMessageRouter.ts',
    reason: 'Workshop webview route-composition table',
    allowedToken: /(?:UseShowVsTellAuthoringReturn|UseShowVsTellReturn|handleShowVsTellActionResult|WORKSHOP_SHOW_VS_TELL_GENERATION_PROGRESS|WORKSHOP_SHOW_VS_TELL_RESULT|handleShowVsTell(?:Beat|Passage)|showVsTellAuthoring|useShowVsTellAuthoring|UseCreativeVariationsAuthoringReturn|UseCreativeVariationsReturn|UseGesturePlaygroundReturn|UseLexicalGravityReturn|WORKSHOP_CREATIVE_VARIATIONS_GENERATION_PROGRESS|WORKSHOP_CREATIVE_VARIATIONS_RESULT|WORKSHOP_GESTURE_PLAYGROUND_GENERATION_PROGRESS|WORKSHOP_GESTURE_PLAYGROUND_MENU_RESULT|WORKSHOP_LEXICAL_GRAVITY_BUILD_SEED|WORKSHOP_LEXICAL_GRAVITY_LENSES_DATA|WORKSHOP_LEXICAL_GRAVITY_LENSES_SAVED|WORKSHOP_LEXICAL_GRAVITY_LENS_CANDIDATES|WORKSHOP_LEXICAL_GRAVITY_PREVIEW_RESULT|creativeVariationsAuthoring|handleCreativeVariationsActionResult|handleCreativeVariationsSubject|gesturePlayground|handleGestureActionResult|handleLexicalActionResult|lexicalGravity|useCreativeVariationsAuthoring|useGesturePlayground|useLexicalGravity|lexical-gravity-build)/
  },
  {
    file: 'presentation/webview/utils/workshopWidgetAskPrefill.ts',
    reason: 'closed writer-ask prefill registry',
    allowedToken: /(?:creative-variations|gesture-playground|lexical-gravity|show-vs-tell|creative-aim)/
  },
  {
    file: 'shared/constants/promptBudgets.ts',
    reason: 'central deterministic prompt-budget catalog',
    allowedToken: /(?:Gesture Playground|Creative Variations|Show vs\. Tell|gesture[A-Z][A-Za-z0-9]*|lexical[A-Z][A-Za-z0-9]*|creative[A-Z][A-Za-z0-9]*|showVsTell[A-Z][A-Za-z0-9]*)/
  },
  {
    file: 'shared/constants/resultToolNames.ts',
    reason: 'closed tool-result name catalog',
    allowedToken: /(?:GESTURE_DICTIONARY_RESULT_TOOL_NAME|gesture-dictionary|gesture_dictionary)/
  },
  {
    file: 'shared/constants/workshopWidgets.ts',
    reason: 'generic widget catalog may own feature ids and labels, not feature value grammar',
    allowedToken: /(?:WorkshopGesturePlaygroundHandler|gesture-playground|lexical-gravity|creative-variations|show-vs-tell|Gesture Playground|Lexical Gravity|Creative Variations|Show vs\. Tell)/
  },
  {
    file: 'shared/streamingCancelMessages.ts',
    reason: 'closed streaming-cancellation registry',
    allowedToken: /(?:(?:CANCEL_|Cancel)(?:CREATIVE_VARIATIONS|CreativeVariations|SHOW_VS_TELL|ShowVsTell|GESTURE_PLAYGROUND|GesturePlayground).*|workshop-(?:creative-variations|show-vs-tell|gesture-playground))/
  },
  {
    file: 'shared/types/messages/base.ts',
    reason: 'closed MessageType wire-value registry',
    allowedToken: /(?:Gesture Playground|(?:CANCEL_|WORKSHOP_).*(?:CREATIVE_VARIATIONS|SHOW_VS_TELL|GESTURE_PLAYGROUND|LEXICAL_GRAVITY).*|(?:cancel_|workshop_).*(?:creative_variations|show_vs_tell|gesture_playground|lexical_gravity).*)/
  },
  {
    file: 'shared/types/messages/index.ts',
    reason: 'message union composition barrel',
    allowedToken: /.*(?:CreativeVariations|ShowVsTell|GesturePlayground|LexicalGravity).*/
  },
  {
    file: 'shared/types/messages/ui.ts',
    reason: 'closed host selection-target wire union',
    allowedToken: /(?:workshop_creative_variations_subject|workshop_show_vs_tell_(?:beat|passage))/
  },
  {
    file: 'shared/types/messages/streaming.ts',
    reason: 'closed streaming-domain wire union',
    allowedToken: /workshop-(?:creative-variations|show-vs-tell|gesture-playground)/
  },
  {
    file: 'shared/types/messages/workshop/index.ts',
    reason: 'Workshop message subdomain composition barrel',
    allowedToken: /(?:gesturePlayground|lexicalGravity|creativeVariations)/
  },
  {
    file: 'shared/types/messages/workshop/standingDirectives.ts',
    reason: 'explicit standing-family summary and payload union owner',
    allowedToken: /(?:WorkshopLexicalGravityApplicationMode|WorkshopLexicalGravityApplyStandingWidgetPayload|WorkshopLexicalGravityEvidenceMode|WorkshopLexicalGravityReach|WorkshopLexicalGravityStandingDirectiveSummary|lexical-gravity|lexicalGravity|metaphorPull)/
  },
  {
    file: 'shared/types/messages/workshop/widgets.ts',
    reason: 'explicit widget-family config, recommendation, and result union owner',
    allowedToken: /(?:WorkshopGesturePlayground(?:CommitPayload|Draft|RecommendationSeed|WidgetConfigSnapshot|WidgetConfigSummary)|WorkshopLexicalGravity(?:Draft|EvidenceMode|Reach|RecommendationSeed|WidgetConfigSnapshot|WidgetConfigSummary)|WorkshopCreativeVariations(?:CommitPayload|Draft|RecommendationSeed|WidgetConfigSnapshot|WidgetConfigSummary)|WorkshopShowVsTell(?:CommitPayload|Draft|RecommendationSeed|WidgetConfigSnapshot|WidgetConfigSummary)|gesture-playground|gesturePlayground|lexical-gravity|lexicalGravity|creative-variations|creativeVariations|show-vs-tell|metaphorPull)/
  },
  {
    file: 'utils/workshopPromptFrames.ts',
    reason: 'leaf neutralizer reserves feature-declared recommendation delimiters',
    allowedToken: /(?:lens-slug|metaphor-pull|subject-passage|must-survive|must-not-change|creative-aim|sampling-distance|take-count)/
  },
  {
    file: 'infrastructure/api/orchestration/capabilities/WorkshopToolContextCapability.ts',
    reason: 'catalog-neighbor algorithm owns an unrelated distance coordinate',
    allowedToken: /distance/
  },
  {
    file: 'shared/types/messages/lightboxHandoff.ts',
    reason: 'Lightbox handoff contract: a borrowed field travels as a Lexical Gravity Build lens seed (ADR 2026-10-19 D11)',
    allowedToken: /(?:Lexical Gravity|WorkshopLexicalGravityBuildSeed|lexical-gravity-seed|lexicalGravity)/
  },
  {
    file: 'infrastructure/lightbox/LightboxHandoff.ts',
    reason: 'Lightbox handoff seam: resolves, re-checks and bounds a borrowed field as a Build lens seed (ADR 2026-10-19 D11)',
    allowedToken: /(?:Lexical Gravity|LEXICAL_GRAVITY_BUILD_SEED_LIMITS|WorkshopLexicalGravityBuildSeed(?:Term)?|lexical-gravity-seed)/
  },
  {
    file: 'infrastructure/lightbox/LightboxReadingPrompts.ts',
    reason: 'names the Lightbox lexical gravity lens prompt file (Slice 3)',
    allowedToken: /13-lexical-gravity/
  },
  {
    file: 'presentation/webview/hooks/domain/lightbox/lightboxHandoff.ts',
    reason: 'Lightbox "Build as a lens in Lexical Gravity" action and its request (ADR 2026-10-19 D11)',
    allowedToken: /(?:Lexical Gravity|lexical-gravity-seed)/
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensCapability.ts',
    reason: 'the personas\' read-only lens family: lists and reads the lens library, and names its types, repository and budget (ADR 2026-11-17 D16)',
    allowedToken: /(?:Lexical Gravity|LexicalGravity(?:ReadableLenses|LensRepository|Lenses|LibraryUnavailableError)|WorkshopLexicalGravityLens|builtInLexicalGravityLenses|mergeLexicalGravityLibrary|lexicalLensSlugCharacters|lexical-gravity|lexicalGravity|lensSlug)/
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensCopy.ts',
    reason: 'the personas\' read-only lens family: lists and reads the lens library, and names its types, repository and budget (ADR 2026-11-17 D16)',
    allowedToken: /(?:Lexical Gravity|LexicalGravity(?:ReadableLenses|LensRepository|Lenses|LibraryUnavailableError)|WorkshopLexicalGravityLens|builtInLexicalGravityLenses|mergeLexicalGravityLibrary|lexicalLensSlugCharacters|lexical-gravity|lexicalGravity|lensSlug)/
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensInstalled.ts',
    reason: 'the personas\' read-only lens family: lists and reads the lens library, and names its types, repository and budget (ADR 2026-11-17 D16)',
    allowedToken: /(?:Lexical Gravity|LexicalGravity(?:ReadableLenses|LensRepository|Lenses|LibraryUnavailableError)|WorkshopLexicalGravityLens|builtInLexicalGravityLenses|mergeLexicalGravityLibrary|lexicalLensSlugCharacters|lexical-gravity|lexicalGravity|lensSlug)/
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensRenderer.ts',
    reason: 'the personas\' read-only lens family: lists and reads the lens library, and names its types, repository and budget (ADR 2026-11-17 D16)',
    allowedToken: /(?:Lexical Gravity|LexicalGravity(?:ReadableLenses|LensRepository|Lenses|LibraryUnavailableError)|WorkshopLexicalGravityLens|builtInLexicalGravityLenses|mergeLexicalGravityLibrary|lexicalLensSlugCharacters|lexical-gravity|lexicalGravity|lensSlug)/
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensXmlCodec.ts',
    reason: 'the personas\' read-only lens family: lists and reads the lens library, and names its types, repository and budget (ADR 2026-11-17 D16)',
    allowedToken: /(?:Lexical Gravity|LexicalGravity(?:ReadableLenses|LensRepository|Lenses|LibraryUnavailableError)|WorkshopLexicalGravityLens|builtInLexicalGravityLenses|mergeLexicalGravityLibrary|lexicalLensSlugCharacters|lexical-gravity|lexicalGravity|lensSlug)/
  },
  {
    file: 'shared/types/messages/workshop/seedDelivery.ts',
    reason: 'closed seed-kind registry for handoffs from other tabs (PR #150 F-03)',
    allowedToken: /lexical-gravity-build/
  }
] as const;

/**
 * Reviewable generic-seam inventory for the next standing feature.
 *
 * Each path appears once even when the file owns several exhaustive switches.
 * This proves that every approved generic surface has an applicability decision;
 * the later feature fixture and commit-diff review prove the actual arms and
 * zero sibling edits. Existing Gesture/Lexical feature paths are absent here.
 */
const PROSE_CONTROLLER_GENERIC_SEAM_ENTRIES = [
  'application/handlers/MessageHandler.ts',
  'application/handlers/MessageHandlerContracts.ts',
  'application/handlers/domain/workshop/WorkshopRouteContracts.ts',
  'application/handlers/domain/workshop/WorkshopSliceComposition.ts',
  'application/services/workshop/WorkshopSessionRecords.ts',
  'application/services/workshop/widgets/WorkshopWidgetPersistenceLifecycle.ts',
  'application/services/workshop/widgets/WorkshopWidgetConfigLedger.ts',
  'application/services/workshop/widgets/WorkshopWidgetConfigOperations.ts',
  'application/services/workshop/widgets/WorkshopWidgetRecommendationOperations.ts',
  'index.ts',
  'presentation/webview/WorkshopApp.tsx',
  'presentation/webview/components/workshop/WorkshopTurnBubble.tsx',
  'presentation/webview/hooks/domain/workshop/controllers/useWorkshopWidgetOpening.ts',
  'presentation/webview/hooks/domain/workshop/dispatchWorkshopWidgetActionResult.ts',
  'presentation/webview/hooks/domain/workshop/useWorkshopStandingDirectives.ts',
  'presentation/webview/hooks/useWorkshopAppMessageRouter.ts',
  'presentation/webview/utils/workshopWidgetAskPrefill.ts',
  'shared/constants/promptBudgets.ts',
  'shared/types/messages/base.ts',
  'shared/types/messages/index.ts',
  'shared/types/messages/workshop/index.ts',
  'shared/types/messages/recovery.ts'
] as const;

/**
 * Approved generic surfaces that do not require a new Prose Controller arm.
 * The reason beside every exclusion makes the applicability decision
 * reviewable; together with the seam list this must partition all approvals.
 */
const PROSE_CONTROLLER_INAPPLICABLE_SURFACES = [
  {
    file: 'presentation/webview/components/workshop/WorkshopNoticeModal.tsx',
    reason: 'the startup tour names a feature only once a release ships it'
  },
  {
    file: 'shared/constants/workshopNotices.ts',
    reason: 'tour screenshot names are added with the release that shows them'
  },
  {
    file: 'application/services/workshop/widgets/WorkshopOneShotWidgetCommitOperations.ts',
    reason: 'Prose Controller is standing and never enters the one-shot commit dispatch'
  },
  {
    file: 'application/services/workshop/WorkshopSessionStateV1Shape.ts',
    reason: 'already validates the reserved prose-controller config arm'
  },
  {
    file: 'application/services/workshop/WorkshopRunCompletion.ts',
    reason: 'delegates recommendation semantics through the feature operations registry'
  },
  {
    file: 'application/services/workshop/widgets/WorkshopWidgetRecommendationRejectionCopy.ts',
    reason: 'copy keyed by rejected seed field, moved from WorkshopRunCompletion; no per-feature dispatch'
  },
  {
    file: 'application/services/workshop/directives/WorkshopStandingDirectiveOperations.ts',
    reason: 'already owns the prose-controller throwing placeholder to replace'
  },
  {
    file: 'presentation/webview/components/SettingsOverlay.tsx',
    reason: 'describes the shared widget model setting without per-feature dispatch'
  },
  {
    file: 'presentation/webview/components/workshop/workshopWidgetIcons.ts',
    reason: 'already contains the exhaustive prose-controller icon entry'
  },
  {
    file: 'presentation/webview/hooks/domain/workshop/dispatchWorkshopSelectionData.ts',
    reason: 'Prose Controller reads the active Workshop passage and needs no editor-selection intake target'
  },
  {
    file: 'shared/constants/resultToolNames.ts',
    reason: 'maps saved analysis tools; standing-widget preview is not a saved tool result'
  },
  {
    file: 'shared/types/messages/ui.ts',
    reason: 'Prose Controller introduces no dedicated editor-selection target'
  },
  {
    file: 'shared/constants/workshopWidgets.ts',
    reason: 'already contains the reserved prose-controller catalog entry'
  },
  {
    file: 'shared/streamingCancelMessages.ts',
    reason: 'maps streaming domains; the standing-widget preview precedent is non-streaming'
  },
  {
    file: 'shared/types/messages/streaming.ts',
    reason: 'declares streaming domains only; Prose Controller uses widget result contracts'
  },
  {
    file: 'shared/types/messages/workshop/standingDirectives.ts',
    reason: 'already includes prose-controller in the standing-family contract'
  },
  {
    file: 'shared/types/messages/workshop/widgets.ts',
    reason: 'already reserves the prose-controller widget/config union arm'
  },
  {
    file: 'utils/workshopPromptFrames.ts',
    reason: 'already neutralizes the family-generic prose-directive envelope'
  },
  {
    file: 'infrastructure/api/orchestration/capabilities/WorkshopToolContextCapability.ts',
    reason: 'catalog-neighbor distance is unrelated to widget feature dispatch'
  },
  {
    file: 'shared/types/messages/lightboxHandoff.ts',
    reason: 'the Lightbox hands over a Lexical Gravity seed only; Prose Controller has no Lightbox handoff'
  },
  {
    file: 'infrastructure/lightbox/LightboxHandoff.ts',
    reason: 'the Lightbox hands over a Lexical Gravity seed only; Prose Controller has no Lightbox handoff'
  },
  {
    file: 'infrastructure/lightbox/LightboxReadingPrompts.ts',
    reason: 'a Lightbox lens prompt file name, not widget dispatch'
  },
  {
    file: 'presentation/webview/hooks/domain/lightbox/lightboxHandoff.ts',
    reason: 'the Lightbox hands over a Lexical Gravity seed only; Prose Controller has no Lightbox handoff'
  },
  {
    file: 'shared/types/messages/workshop/seedDelivery.ts',
    reason: 'seed kinds are handoffs from other tabs; Prose Controller receives none'
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensCapability.ts',
    reason: 'the lens family reads Lexical Gravity lenses only; Prose Controller has no lens library'
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensCopy.ts',
    reason: 'the lens family reads Lexical Gravity lenses only; Prose Controller has no lens library'
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensInstalled.ts',
    reason: 'the lens family reads Lexical Gravity lenses only; Prose Controller has no lens library'
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensRenderer.ts',
    reason: 'the lens family reads Lexical Gravity lenses only; Prose Controller has no lens library'
  },
  {
    file: 'application/services/workshop/lens/WorkshopLensXmlCodec.ts',
    reason: 'the lens family reads Lexical Gravity lenses only; Prose Controller has no lens library'
  }
] as const;
const WORKSHOP_FEATURE_HOOKS = [
  path.join(
    SRC_ROOT,
    'presentation/webview/hooks/domain/workshop/widgets/useGesturePlayground.ts'
  ),
  path.join(
    SRC_ROOT,
    'presentation/webview/hooks/domain/workshop/widgets/useLexicalGravity.ts'
  ),
  path.join(
    SRC_ROOT,
    'presentation/webview/hooks/domain/workshop/widgets/creativeVariations/useCreativeVariations.ts'
  )
];
const WORKSHOP_WIDGET_HOST_HOOK = path.join(
  SRC_ROOT,
  'presentation/webview/hooks/domain/workshop/useWorkshopWidgetHost.ts'
);
const WORKSHOP_STANDING_DIRECTIVE_HOOK = path.join(
  SRC_ROOT,
  'presentation/webview/hooks/domain/workshop/useWorkshopStandingDirectives.ts'
);
const WORKSHOP_ROOM_HOOK = path.join(
  SRC_ROOT,
  'presentation/webview/hooks/domain/workshop/useWorkshopRoom.ts'
);
const WORKSHOP_SESSIONS_HOOK = path.join(
  SRC_ROOT,
  'presentation/webview/hooks/domain/workshop/useWorkshopSessions.ts'
);
const WORKSHOP_PRESENTATION_CONTROLLERS = path.join(
  SRC_ROOT,
  'presentation/webview/hooks/domain/workshop/controllers'
);
const WORKSHOP_STANDING_DIRECTIVE_OPERATIONS = path.join(
  SRC_ROOT,
  'application/services/workshop/directives/WorkshopStandingDirectiveOperations.ts'
);
const WORKSHOP_GENERIC_STANDING_MECHANICS = [
  path.join(
    SRC_ROOT,
    'application/services/workshop/directives/WorkshopStandingDirectiveFrames.ts'
  ),
  path.join(
    SRC_ROOT,
    'application/services/workshop/directives/WorkshopStandingDirectivePresentation.ts'
  ),
  path.join(
    SRC_ROOT,
    'presentation/webview/components/workshop/WorkshopStandingDirectiveRail.tsx'
  )
];
const WORKSHOP_GENERIC_FEATURE_COPY_SURFACES = [
  ...WORKSHOP_GENERIC_STANDING_MECHANICS,
  WORKSHOP_STANDING_DIRECTIVE_OPERATIONS,
  path.join(
    SRC_ROOT,
    'application',
    'services',
    'workshop',
    'widgets',
    'WorkshopWidgetRecommendationOperations.ts'
  ),
  WORKSHOP_STANDING_DIRECTIVE_HOOK,
  path.join(
    SRC_ROOT,
    'application/handlers/domain/workshop/WorkshopStandingDirectiveHandler.ts'
  ),
  path.join(
    SRC_ROOT,
    'application/services/workshop/directives/WorkshopStandingDirectiveService.ts'
  ),
  path.join(
    SRC_ROOT,
    'presentation/webview/hooks/domain/workshop/dispatchWorkshopWidgetActionResult.ts'
  )
];
const GENERIC_WIDGET_CONFIG_PRESENTATION_REFERENCE = new RegExp(
  [
    'WORKSHOP_REQUEST_WIDGET_CONFIG',
    'WORKSHOP_WIDGET_CONFIG_DATA',
    'WorkshopWidgetConfigDataMessage',
    'widgetConfigResponseId',
    'widgetConfigError',
    'requestWidgetConfig',
    'clearWidgetConfigData',
    'handleWidgetConfigData'
  ].join('|')
);

/**
 * Exact known false-generic ownership for each inventoried phase. Newly
 * discovered pre-existing violations may be recorded only with an owning
 * cleanup phase; once that phase's inventory is recorded, its entries may only
 * shrink. A phase that removes an exception updates this witness in the same
 * commit; Phase 7 requires an empty list.
 */
interface WorkshopLegacyOwnershipException {
  readonly phase: number;
  readonly file: string;
  readonly marker: RegExp;
}

const WORKSHOP_LEGACY_OWNERSHIP_EXCEPTIONS:
  readonly WorkshopLegacyOwnershipException[] = [];

/** Session recall (ADR 2026-10-05): everything under it is capability code. */
const WORKSHOP_RECALL_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'recall');
const WORKSHOP_RECALL_MODULES = [
  'WorkshopLiveRoomBookmarks.ts', 'WorkshopLiveRoomReactions.ts', 'WorkshopLiveRoomSearch.ts', 'WorkshopRecallRoomSearch.ts',
  'WorkshopRecallBookmarkList.ts',
  'WorkshopRecallBookmarkPage.ts',
  'WorkshopRecallBookmarkPager.ts',
  'WorkshopRecallBookmarkWalks.ts',
  'WorkshopRecallBookmarkQuery.ts',
  'WorkshopRecallBookmarkRef.ts',
  'WorkshopRecallBookmarkResults.ts',
  'WorkshopRecallBookmarks.ts',
  'WorkshopRecallBookmarksOperation.ts',
  'WorkshopRecallCatalogOperation.ts',
  'WorkshopRecallCopy.ts',
  'WorkshopRecallCorpusSelection.ts',
  'WorkshopRecallDocument.ts',
  'WorkshopRecallDocumentCache.ts',
  'WorkshopRecallDocumentLoader.ts',
  'WorkshopRecallOperationResults.ts',
  'WorkshopRecallReadOperation.ts',
  'WorkshopRecallReadSection.ts',
  'WorkshopRecallReadWindow.ts',
  'WorkshopRecallPorts.ts',
  'WorkshopRecallReactionList.ts',
  'WorkshopRecallReactionQuery.ts',
  'WorkshopRecallReactions.ts',
  'WorkshopRecallReactionsOperation.ts',
  'WorkshopTranscriptReactionsXmlCodec.ts',
  'WorkshopRecallSavedTurn.ts',
  // A saved session's link (ADR 2026-12-04 D12): what a result delivered, and the exact read before the reply commits.
  'WorkshopDeliveredSavedRefs.ts',
  'WorkshopRecallSavedSession.ts',
  // This window's open tabs (amendment 2026-12-29): a types-only port, the reads that use it, and the list.
  'WorkshopRecallOpenTabs.ts', 'WorkshopRecallOpenTabReads.ts', 'WorkshopRecallTabsOperation.ts',
  'WorkshopRecallScopeGate.ts',
  'WorkshopRecallSearchOperation.ts',
  'WorkshopRecallText.ts',
  'WorkshopRecallTime.ts',
  'WorkshopRecallTodoCorpus.ts',
  'WorkshopRecallTodoPage.ts',
  'WorkshopRecallTodoCursor.ts',
  'WorkshopRecallSessionCursor.ts',
  'WorkshopRecallPagedCursors.ts',
  'WorkshopRecallSearchPage.ts',
  'WorkshopRecallCatalogList.ts',
  'WorkshopTranscriptTodosXmlCodec.ts',
  'WorkshopRecallTodoList.ts',
  'WorkshopRecallTodosOperation.ts',
  'WorkshopTranscriptRecallCapability.ts',
  'WorkshopTranscriptRecallRenderer.ts',
  'WorkshopTranscriptRecallRequestCopy.ts',
  'WorkshopTranscriptRecallResults.ts',
  'WorkshopTranscriptRecallSearch.ts',
  'WorkshopTranscriptRecallService.ts'
];
/**
 * Recall may know the store and coordinator only as types, so its read-only
 * ports, including `list(query: undefined)`, stay its only path to session
 * files (runway F1, F2).
 */
const RECALL_TYPE_ONLY_MODULE = /(?:^|\/)(?:WorkshopSessionStore|WorkshopSessionPersistenceCoordinator)$/;
/** These render thread-artifact bodies, which recall must never emit (runway F11). */
const RECALL_FORBIDDEN_MODULE = /(?:^|\/)(?:WorkshopRoomFrameRenderer|WorkshopThreadArtifactFrame)$/;
/**
 * The open room reaches recall only through its read-only port (ADR
 * 2026-11-05 D1): recall never imports the session aggregate, or the host's
 * side of the port, even as a type.
 */
const RECALL_LIVE_ROOM_MODULE = /(?:^|\/)(?:WorkshopSessionService|WorkshopLiveRoomBookmarkReader|WorkshopLiveRoomReactionReader|WorkshopLiveRoomSearchReader|WorkshopOpenTabs)$/;

/**
 * Project memory's read path (ADR 2026-11-04 D10, D12, D13): capability
 * code, like recall. It may know the store and the coordinator only as
 * types, so the library's read-only ports stay its only path to memory
 * files and the accepted workspace.
 */
const WORKSHOP_MEMORY_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'memory');
const WORKSHOP_MEMORY_MODULES = [
  'ProjectMemoryCatalogFrame.ts',
  'ProjectMemoryDeliveredView.ts',
  'ProjectMemoryLibrary.ts',
  'ProjectMemoryLibraryContracts.ts',
  'ProjectMemoryListSize.ts',
  'ProjectMemoryManager.ts',
  'ProjectMemoryPinnedBudget.ts',
  'ProjectMemoryUpdateNote.ts',
  'ProjectMemoryVersion.ts',
  'ProjectMemoryWorkspaceIdentity.ts',
  'ProjectMemoryWrites.ts',
  'WorkshopMemoryAutoSave.ts',
  'WorkshopMemoryEditAnchor.ts',
  'WorkshopMemoryProposalPhrasing.ts',
  'WorkshopProjectMemoryCapability.ts',
  'WorkshopProjectMemoryCopy.ts',
  'WorkshopProjectMemoryRenderer.ts',
  'WorkshopProjectMemoryRequestCopy.ts',
  'WorkshopProjectMemorySearch.ts',
  'WorkshopProjectMemoryXmlCodec.ts',
  'WorkshopReplyMemory.ts',
  'WorkshopReplyMemoryEdit.ts'
];
/**
 * The shared read fit (ADR 2026-11-14 D1): the window fit and the fair
 * shares, used by session recall and by file reads. Recall may import it;
 * it imports no recall, memory, session, store or renderer module.
 */
const WORKSHOP_READS_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'reads');
const WORKSHOP_READS_MODULES = [
  'WorkshopReadShares.ts',
  'WorkshopReadWindowFit.ts'
];
/**
 * The lens library for personas (ADR 2026-11-17 D16): read-only, a per-turn
 * sub-adapter like recall and memory. It imports nothing of either, shares
 * only the neutral paging module and `reads/`, and stays under 500 lines.
 */
const WORKSHOP_SAVED_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'saved');
const WORKSHOP_SAVED_MODULES = [
  'WorkshopSavedCapability.ts',
  'WorkshopSavedEvidence.ts',
  'WorkshopSavedRecords.ts',
  'WorkshopSavedXmlCodec.ts'
];
const WORKSHOP_LENS_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'lens');
const WORKSHOP_LENS_MODULES = [
  'WorkshopLensCapability.ts',
  'WorkshopLensCopy.ts',
  'WorkshopLensInstalled.ts',
  'WorkshopLensRenderer.ts',
  'WorkshopLensXmlCodec.ts'
];
const WORKSHOP_MEASURE_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'measure');
const WORKSHOP_MEASURE_MODULES = [
  'WorkshopMeasureCapability.ts',
  'WorkshopMeasureCopy.ts',
  'WorkshopMeasurePort.ts',
  'WorkshopMeasureXmlCodec.ts'
];
const WORKSHOP_HELP_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'help');
const WORKSHOP_HELP_MODULES = [
  'WorkshopHelpCapability.ts',
  // ADR 2026-11-17 addendum 2026-12-10 (C3): the shipped changelog's section rule.
  'WorkshopHelpChangelog.ts',
  'WorkshopHelpCopy.ts',
  'WorkshopHelpReference.ts',
  'WorkshopHelpRenderer.ts',
  'WorkshopHelpXmlCodec.ts'
];
/**
 * A file's git history for personas (ADR 2026-11-19 D11): read-only, a
 * per-turn sub-adapter like the lens family. It imports nothing of recall,
 * memory or lens, reads git only through the `FileHistory` port, and stays
 * under 500 lines a module. `WorkshopHistoryDiff` alone imports `diff`.
 */
const WORKSHOP_HISTORY_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'history');
const WORKSHOP_HISTORY_MODULES = [
  'WorkshopHistoryCapability.ts',
  'WorkshopHistoryCommits.ts',
  'WorkshopHistoryCopy.ts',
  'WorkshopHistoryDiff.ts',
  'WorkshopHistoryDiffCache.ts',
  'WorkshopHistoryFiles.ts',
  'WorkshopHistoryRefusals.ts',
  'WorkshopHistoryRenderer.ts',
  'WorkshopHistorySides.ts',
  'WorkshopHistoryXmlCodec.ts'
];
/**
 * The project's context paths for personas (ADR 2026-11-19 D26, D27):
 * read-only calls and the proposal's settlement and card codec. It reads
 * through C1's scan and checker, writes no setting (only the route owner's
 * Apply, through C1's `applyContextPathProposal`, does), imports nothing of
 * recall or memory, and stays under 500 lines a module.
 */
const WORKSHOP_LOCATIONS_ROOT = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'locations');
/** The saved-item screen's services (ADR 2026-12-04): the generic pager and each tab's rows, the To-dos tab's writes. */
const WORKSHOP_SAVED_SCREENS_MODULES = [
  'WorkshopOpenRoomTodos.ts',
  'WorkshopReactedMessages.ts',
  'WorkshopSavedScreenPage.ts',
  'WorkshopSavedScreenPager.ts',
  'WorkshopSavedScreenPorts.ts',
  'WorkshopTodoScreenChanges.ts',
  'WorkshopTodoScreenRows.ts'
];
/** A tab following its session file on disk (ADR 2026-12-09 D8). */
const WORKSHOP_SESSION_SYNC_MODULES = [
  'WorkshopSessionFileSync.ts',
  'WorkshopSessionFileSyncOutcome.ts',
  'WorkshopSessionFileWatch.ts'
];
const WORKSHOP_LOCATIONS_MODULES = [
  'WorkshopLocationsCapability.ts',
  'WorkshopLocationsCopy.ts',
  'WorkshopLocationsProposalRecords.ts',
  'WorkshopLocationsRenderer.ts',
  'WorkshopLocationsXmlCodec.ts',
  'WorkshopReplyLocations.ts'
];
/** All a module under `reads/` may import. */
const WORKSHOP_READS_ALLOWED_IMPORTS = [
  '@orchestration/RequestContextPreflight',
  '@shared/types/workshopCapabilities'
];

const MEMORY_TYPE_ONLY_MODULE = /(?:^|\/)(?:ProjectMemoryStore|WorkshopSessionPersistenceCoordinator|WorkshopSessionStore|WorkshopTranscriptRecallService)$/;

const WORKSHOP_CAPABILITY_BOUNDARY = [
  path.join(SRC_ROOT, 'shared', 'types', 'workshopCapabilities.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopAnalysisSidePass.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopCapabilityXmlCodec.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopCapabilityXmlDocument.ts'),
  // ADR 2026-11-17 D10: the shared `<page>` parser, neutral of every family.
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopCapabilityPaging.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopCapabilityResultLog.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopTranscriptRecallXmlCodec.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopTranscriptRecallFields.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopPersonaCapability.ts'),
  // Everyday Conveniences D8: the resource family's codec, read and instruction, split out.
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceXmlCodec.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceRead.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceReadFiles.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceReadPlan.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceReadRenderer.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceRequestCopy.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceCapability.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceCatalog.ts'),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopResourceInstruction.ts'),
  ...collectSourceFiles(WORKSHOP_RECALL_ROOT),
  ...collectSourceFiles(WORKSHOP_MEMORY_ROOT),
  ...collectSourceFiles(WORKSHOP_READS_ROOT),
  ...collectSourceFiles(WORKSHOP_LENS_ROOT),
  ...collectSourceFiles(WORKSHOP_SAVED_ROOT),
  ...collectSourceFiles(WORKSHOP_HELP_ROOT),
  ...collectSourceFiles(WORKSHOP_HISTORY_ROOT),
  ...collectSourceFiles(WORKSHOP_MEASURE_ROOT),
  ...collectSourceFiles(WORKSHOP_LOCATIONS_ROOT),
  path.join(SRC_ROOT, 'application', 'services', 'workshop', 'WorkshopTextSearch.ts')
];
const HOST_OR_PRESENTATION_IMPORT = /(?:from\s+['"](?:vscode|react|@providers\/)|import\s+.*['"](?:vscode|react|@providers\/))/;

// WorkshopSessionService is in the net (PR #67 review #14): it is the
// composition-root-owned reload-safety aggregate — a handler `new`-ing its
// own copy would silently fork the session per webview. Session recall's
// service is too: one instance owns the document cache and its generations
// (ADR 2026-10-05 §5, §9).
const FORBIDDEN_INFRASTRUCTURE_CONSTRUCTION = new RegExp(
  String.raw`\bnew\s+(TextSourceResolver|CategorySearchService|ProjectWorkshopMeasures|AccountBalanceService|OpenRouterAccountClient|PublishingStandardsRepository|WorkshopSessionService|WorkshopRoomDeliveryService|WorkshopSessionPersistenceCoordinator|WorkshopSessionStore|WorkshopTranscriptRecallService|WorkshopHelpReference|ProjectMemoryLibrary|ProjectMemoryStore|WorkshopPinnedContextStore|DictionaryHistoryStore|LightboxService|LightboxReadingRunner|LightboxContextShelf|LightboxBoardStore|LightboxBoardLibrary)\b`
);

/**
 * Lightbox modules (ADR 2026-10-19 D13). Every module the feature adds is
 * listed, so the size, construction and transport rules below cover each one
 * and a new module joins on purpose.
 */
const LIGHTBOX_MODULES = [
  'shared/types/messages/lightbox.ts',
  'shared/types/messages/lightboxReadings.ts',
  'shared/types/messages/lightboxRuns.ts',
  'shared/types/messages/lightboxPlotTiles.ts',
  'shared/types/messages/lightboxSections.ts',
  // Slice 4D: the Opinion's contract, its shared tables and standing, and what it can cite.
  'shared/types/messages/lightboxOpinion.ts',
  // Slice 4F: craft steering's contract and its shared tables (ownership, words, count lines).
  'shared/types/messages/lightboxSteering.ts',
  'shared/types/messages/lightboxEstimate.ts',
  'shared/types/messages/lightboxGravity.ts',
  'shared/types/messages/lightboxStoryTiles.ts',
  'shared/types/messages/lightboxCraftTiles.ts',
  'shared/types/messages/lightboxNumbers.ts',
  'shared/types/messages/lightboxContextFiles.ts',
  'shared/types/messages/lightboxStale.ts',
  // Slice 4J: each lens's provenance, and an earlier reading's mark (epic decision 49).
  'shared/types/messages/lightboxProvenance.ts',
  'shared/types/messages/lightboxHandoff.ts',
  'shared/types/messages/lightboxProjectFiles.ts',
  // Slice 4E: the inspector's passages, their contract and bounds.
  'shared/types/messages/lightboxPassages.ts',
  // Slice 5A: the rail's saved boards, their shelf and its requests.
  'shared/types/messages/lightboxBoards.ts',
  // Slice 5A.1: the Lightbox message domain's own barrel, re-exported by `messages/index.ts`.
  'shared/types/messages/lightboxBarrel.ts',
  'shared/constants/lightboxPassages.ts',
  'shared/constants/lightbox.ts',
  'shared/constants/lightboxPlot.ts',
  'shared/constants/lightboxOpinion.ts',
  'shared/constants/lightboxOpinionItems.ts',
  // Slice 5A: the Opinion's citation basis, the cited item's canonical data (epic decision 25).
  'shared/constants/lightboxOpinionBasis.ts',
  // Slice 5A.1: a saved board's name, one rule for the codec, the route and the rail (epic decision 33).
  'shared/constants/lightboxBoardName.ts',
  'shared/constants/lightboxSteering.ts',
  // Slice 4H: clipping at a surface (the safety ceiling, a Workshop tile's bounds).
  'shared/constants/lightboxClip.ts',
  // Slice 4J: keep, lens by lens, until replaced (decision 49), and a call's failure said once (decision 52).
  'shared/constants/lightboxProvenance.ts',
  'shared/constants/lightboxCallNotes.ts',
  'infrastructure/lightbox/LightboxParagraphs.ts',
  // Slice 5A: the ids of the rules a board is measured with (ADR D12 addendum).
  'infrastructure/lightbox/LightboxMeasureRules.ts',
  'infrastructure/lightbox/LightboxMeasures.ts',
  'infrastructure/lightbox/LightboxService.ts',
  // PR #183 F-03: the service's source requests, which only shutdown ends.
  'infrastructure/lightbox/LightboxSourceRequests.ts',
  // Slice 5A: the service's board assembly and source key, moved out to give it room.
  'infrastructure/lightbox/LightboxBoardAssembly.ts',
  'infrastructure/lightbox/LightboxSourceKey.ts',
  'infrastructure/lightbox/LightboxReadingWire.ts',
  'infrastructure/lightbox/LightboxReadingCodec.ts',
  'infrastructure/lightbox/LightboxReadingFields.ts',
  // Slice 4H: a group's frame, its sentinels and a reply cut off at the output ceiling; its JSON goes through `@parsers/ModelJsonRepair`.
  'infrastructure/lightbox/LightboxReadingFrame.ts',
  // Slice 4K: each block's own fields, and a member closed out of its block moved back (epic decision 50).
  'infrastructure/lightbox/LightboxBlockFormat.ts',
  'infrastructure/lightbox/LightboxGravityCodec.ts',
  'infrastructure/lightbox/LightboxGravityCounts.ts',
  'infrastructure/lightbox/LightboxGravityTiles.ts',
  'infrastructure/lightbox/LightboxStoryCodec.ts',
  'infrastructure/lightbox/LightboxStoryTiles.ts',
  'infrastructure/lightbox/LightboxSparkPhrasing.ts',
  'infrastructure/lightbox/LightboxDialogueAnchor.ts',
  'infrastructure/lightbox/LightboxSparkLane.ts',
  'infrastructure/lightbox/LightboxNumbers.ts',
  'infrastructure/lightbox/LightboxNumberInstances.ts',
  'infrastructure/lightbox/LightboxWriterBaseline.ts',
  'infrastructure/lightbox/LightboxSourceChecks.ts',
  'infrastructure/lightbox/LightboxCraftCodec.ts',
  'infrastructure/lightbox/LightboxCraftTiles.ts',
  'infrastructure/lightbox/LightboxSentencePairs.ts',
  'infrastructure/lightbox/LightboxCarryQuotes.ts',
  'infrastructure/lightbox/LightboxPlotWire.ts',
  'infrastructure/lightbox/LightboxPlotCodec.ts',
  'infrastructure/lightbox/LightboxPlotGates.ts',
  'infrastructure/lightbox/LightboxPlotTiles.ts',
  'infrastructure/lightbox/LightboxPlotCarry.ts',
  'infrastructure/lightbox/LightboxPlotHandoff.ts',
  // Slice 4D: group F, the Opinion.
  'infrastructure/lightbox/LightboxOpinionWire.ts',
  'infrastructure/lightbox/LightboxOpinionCodec.ts',
  'infrastructure/lightbox/LightboxOpinionPhrasing.ts',
  'infrastructure/lightbox/LightboxOpinionGates.ts',
  'infrastructure/lightbox/LightboxOpinionDigest.ts',
  'infrastructure/lightbox/LightboxOpinionReply.ts',
  'infrastructure/lightbox/LightboxOpinionCall.ts',
  'infrastructure/lightbox/LightboxOpinionHandoff.ts',
  // Slice 4F: group G, craft steering.
  'infrastructure/lightbox/LightboxSteeringMeasure.ts',
  'infrastructure/lightbox/LightboxSteeringWire.ts',
  'infrastructure/lightbox/LightboxSteeringCodec.ts',
  'infrastructure/lightbox/LightboxSteeringPhrasing.ts',
  'infrastructure/lightbox/LightboxSteeringTiles.ts',
  'infrastructure/lightbox/LightboxSteeringHandoff.ts',
  // Dialogue is voice (epic decision 26): where a note's instance stands, and what that withholds.
  'infrastructure/lightbox/LightboxSteeringVoice.ts',
  // PR #162 F-01: each paragraph's instances and dialogue spans, indexed once per text.
  'infrastructure/lightbox/LightboxSpanIndex.ts',
  'infrastructure/lightbox/LightboxFirstReadingTiles.ts',
  'infrastructure/lightbox/LightboxTileGates.ts',
  'infrastructure/lightbox/LightboxHandoff.ts',
  'infrastructure/lightbox/LightboxTileHandoff.ts',
  'infrastructure/lightbox/LightboxQuoteVerifier.ts',
  'infrastructure/lightbox/LightboxTermCounts.ts',
  'infrastructure/lightbox/LightboxReadingTiles.ts',
  'infrastructure/lightbox/LightboxReadingPrompts.ts',
  'infrastructure/lightbox/LightboxRunEstimate.ts',
  'infrastructure/lightbox/LightboxReadingRunContracts.ts',
  'infrastructure/lightbox/LightboxReadingRunner.ts',
  'infrastructure/lightbox/LightboxGroupReply.ts',
  'infrastructure/lightbox/LightboxCallFailure.ts',
  'infrastructure/lightbox/LightboxPressSnapshot.ts',
  'infrastructure/lightbox/LightboxReadingState.ts',
  'infrastructure/lightbox/LightboxStaleReadings.ts',
  'infrastructure/lightbox/LightboxTileCounts.ts',
  'infrastructure/lightbox/LightboxContextShelf.ts',
  'infrastructure/lightbox/LightboxFileKey.ts',
  // Slice 4E: instance finders by each figure's own rule, the board's text kept host-side, and passages cut from it.
  'infrastructure/lightbox/LightboxInstances.ts',
  'infrastructure/lightbox/LightboxPassageIndex.ts',
  'infrastructure/lightbox/LightboxPassages.ts',
  // Slice 5A: the saved board's format 1, its decoders by layer.
  'infrastructure/storage/LightboxBoardSchema.ts',
  'infrastructure/storage/LightboxBoardMeasuredCodec.ts',
  'infrastructure/storage/LightboxBoardTileCodec.ts',
  'infrastructure/storage/LightboxBoardCodec.ts',
  // Slice 5A: the files on disk, their availability, writes and the reload pointer.
  'infrastructure/storage/LightboxBoardStore.ts',
  // Slice 5A.2: the store's contracts, a new file's write, and a save's path (PR #167), split from it.
  'infrastructure/storage/LightboxBoardStoreContracts.ts',
  'infrastructure/storage/LightboxBoardNewFile.ts',
  'infrastructure/storage/LightboxBoardSaving.ts',
  // PR #163 F-04: one source's folder read whole, and each file's summary.
  'infrastructure/storage/LightboxBoardFiles.ts',
  // Slice 5A.1: a saved file rewritten in place under a claim (a name, a spark set aside).
  'infrastructure/storage/LightboxBoardRewrite.ts',
  // PR #164 F-01, F-02: claims live or abandoned, settled, and a delete's leftovers retired.
  'infrastructure/storage/LightboxBoardClaims.ts',
  // Slice 5A: the boards the service keeps, when boards save, open and restore, and the rail's routes.
  'infrastructure/lightbox/LightboxRetainedBoards.ts',
  'application/services/lightbox/LightboxBoardLibrary.ts',
  // Slice 5A.1: names and spark marks in place, and the rail's notices.
  'application/services/lightbox/LightboxBoardEdits.ts',
  'application/services/lightbox/LightboxBoardNotices.ts',
  // Slice 5A.2: one file per board, the save in place and its fallback.
  'application/services/lightbox/LightboxBoardSaves.ts',
  'application/handlers/domain/LightboxBoardsHandler.ts',
  'application/handlers/domain/LightboxHandler.ts',
  'application/handlers/domain/LightboxHandoffRoute.ts',
  'application/handlers/domain/LightboxContextIntake.ts',
  'application/handlers/domain/LightboxProjectFiles.ts',
  'application/handlers/domain/LightboxReadingHandler.ts',
  'application/handlers/domain/LightboxPressRun.ts',
  // Slice 4I: what a press asks to read, checked (a call run on its own, by group).
  'application/handlers/domain/LightboxPressScope.ts',
  'application/handlers/domain/LightboxPassageHandler.ts',
  'presentation/webview/LightboxApp.tsx',
  'presentation/webview/hooks/domain/useLightbox.ts',
  'presentation/webview/hooks/domain/useLightboxHandoff.ts',
  'presentation/webview/hooks/domain/useLightboxProjectFiles.ts',
  // Slice 4E: the inspector's passages (transport), counted terms and the wells as drawn (pure).
  'presentation/webview/hooks/domain/useLightboxPassages.ts',
  // Slice 5A: the rail's saved boards (transport) and their words (pure).
  'presentation/webview/hooks/domain/useLightboxBoards.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxBoardsView.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxTerms.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxPassages.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxSparks.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxEscape.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxItems.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxReadings.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxRunLine.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxGravity.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxCraft.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxPlot.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxOpinion.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxSteering.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxHandoff.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxBring.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxRuns.ts',
  // Slice 4I: each call's own run, a widget's Analyze and a call's Run (pure), and its button.
  'presentation/webview/hooks/domain/lightbox/lightboxCallControls.ts',
  // Slice 4J: a call that did not land, said once (pure), and its notes and pointers (decision 52).
  'presentation/webview/hooks/domain/lightbox/lightboxCallNotes.ts',
  // Slice 4M: the ribbon's focus line, one line tall in every state (pure).
  'presentation/webview/hooks/domain/lightbox/lightboxFocusLine.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxFocus.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxInspector.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxOpinionView.ts',
  // Slice 5A.2: which of the saved boards' surfaces is open.
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxBoardsSurface.ts',
  'presentation/webview/components/lightbox/LightboxBoardMain.tsx',
  'presentation/webview/components/lightbox/LightboxCallButton.tsx',
  'presentation/webview/components/lightbox/LightboxCallNotes.tsx',
  // Slice 5A.2: the header's Boards menu, the saved-board browser and the name sheet (the rail's panel is gone).
  'presentation/webview/components/lightbox/LightboxBoardsMenu.tsx',
  'presentation/webview/components/lightbox/LightboxBoardsOutcome.tsx',
  'presentation/webview/components/lightbox/LightboxBoardBrowserModal.tsx',
  'presentation/webview/components/lightbox/LightboxBoardNameModal.tsx',
  'presentation/webview/components/lightbox/LightboxCharacters.tsx',
  'presentation/webview/components/lightbox/LightboxContextList.tsx',
  'presentation/webview/components/lightbox/LightboxGenre.tsx',
  'presentation/webview/components/lightbox/LightboxGravity.tsx',
  'presentation/webview/components/lightbox/LightboxGravityOrbit.tsx',
  'presentation/webview/components/lightbox/LightboxHapaxList.tsx',
  'presentation/webview/components/lightbox/LightboxHeadline.tsx',
  'presentation/webview/components/lightbox/LightboxInspector.tsx',
  'presentation/webview/components/lightbox/LightboxItemButton.tsx',
  'presentation/webview/components/lightbox/LightboxLensesPanel.tsx',
  'presentation/webview/components/lightbox/LightboxLineage.tsx',
  'presentation/webview/components/lightbox/LightboxMotifs.tsx',
  'presentation/webview/components/lightbox/LightboxNumbers.tsx',
  'presentation/webview/components/lightbox/LightboxOpinion.tsx',
  'presentation/webview/components/lightbox/LightboxPalette.tsx',
  'presentation/webview/components/lightbox/LightboxPartsOfSpeech.tsx',
  'presentation/webview/components/lightbox/LightboxPassageWell.tsx',
  'presentation/webview/components/lightbox/LightboxProjectPicker.tsx',
  'presentation/webview/components/lightbox/LightboxReadingFrame.tsx',
  'presentation/webview/components/lightbox/LightboxReadingParts.tsx',
  'presentation/webview/components/lightbox/LightboxReadingPlaceholder.tsx',
  'presentation/webview/components/lightbox/LightboxRhythm.tsx',
  'presentation/webview/components/lightbox/LightboxRibbon.tsx',
  'presentation/webview/components/lightbox/LightboxRunLine.tsx',
  'presentation/webview/components/lightbox/LightboxSourcePanel.tsx',
  'presentation/webview/components/lightbox/LightboxSparkLane.tsx',
  'presentation/webview/components/lightbox/LightboxStatRow.tsx',
  'presentation/webview/components/lightbox/LightboxSteering.tsx',
  'presentation/webview/components/lightbox/LightboxStock.tsx',
  'presentation/webview/components/lightbox/LightboxSummary.tsx',
  'presentation/webview/components/lightbox/LightboxTemplate.tsx',
  'presentation/webview/components/lightbox/LightboxPressure.tsx',
  'presentation/webview/components/lightbox/LightboxArtifacts.tsx',
  'presentation/webview/components/lightbox/LightboxRibbonPlot.tsx',
  'presentation/webview/components/lightbox/LightboxSubtext.tsx',
  'presentation/webview/components/lightbox/LightboxTensionArc.tsx',
  'presentation/webview/components/lightbox/LightboxTileFrame.tsx',
  'presentation/webview/components/lightbox/LightboxTiles.tsx',
  'presentation/webview/components/lightbox/LightboxTopWords.tsx',
  'presentation/webview/components/lightbox/LightboxVoice.tsx',
  'presentation/webview/components/lightbox/LightboxWorkshopTray.tsx'
] as const;
/** Presentation controllers and pure item logic: host effects arrive injected. */
const LIGHTBOX_TRANSPORT_FREE_MODULES = [
  'presentation/webview/hooks/domain/lightbox/lightboxItems.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxTerms.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxPassages.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxReadings.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxRunLine.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxGravity.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxCraft.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxPlot.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxHandoff.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxBring.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxRuns.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxCallControls.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxCallNotes.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxFocusLine.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxSparks.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxOpinion.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxSteering.ts',
  'presentation/webview/hooks/domain/lightbox/lightboxBoardsView.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxFocus.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxInspector.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxEscape.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxOpinionView.ts',
  'presentation/webview/hooks/domain/lightbox/controllers/useLightboxBoardsSurface.ts'
] as const;
/**
 * Complete Lightbox route ledger (2026-10-20). Every `LIGHTBOX_*` message type
 * is either inbound, with the one handler that registers it, or outbound
 * (host to webview); a new type fails here until it is placed.
 */
const LIGHTBOX_ROUTE_OWNERS = [
  {
    owner: 'application/handlers/domain/LightboxHandler.ts',
    messageTypes: [
      'LIGHTBOX_REQUEST_BOARD',
      'LIGHTBOX_SET_SOURCE',
      'LIGHTBOX_PICK_SOURCE_FILE',
      'LIGHTBOX_REFRESH_SOURCE',
      'LIGHTBOX_DISMISS_REFUSAL',
      'LIGHTBOX_HAND_OFF',
      'LIGHTBOX_OPEN_WORKSHOP',
      // Choose from project (the shared project picker, 2026-10-20)
      'LIGHTBOX_REQUEST_PROJECT_CATALOG',
      'LIGHTBOX_SEARCH_PROJECT_CATALOG',
      'LIGHTBOX_CHOOSE_PROJECT_SOURCE'
    ]
  },
  {
    owner: 'application/handlers/domain/LightboxReadingHandler.ts',
    messageTypes: [
      'LIGHTBOX_SET_LENSES',
      'LIGHTBOX_RUN',
      'LIGHTBOX_CANCEL_RUN',
      'LIGHTBOX_ADD_CONTEXT_FILES',
      // Context from the shared project picker (2026-10-20)
      'LIGHTBOX_ADD_PROJECT_CONTEXT',
      'LIGHTBOX_REMOVE_CONTEXT_FILE',
      'LIGHTBOX_SET_SPARK_DISMISSED'
    ]
  },
  {
    // Slice 4E: the text a pinned paragraph or counted item stands in
    owner: 'application/handlers/domain/LightboxPassageHandler.ts',
    messageTypes: ['LIGHTBOX_REQUEST_PASSAGE']
  },
  {
    // Slice 5A: the rail's saved boards
    owner: 'application/handlers/domain/LightboxBoardsHandler.ts',
    messageTypes: ['LIGHTBOX_REQUEST_BOARDS', 'LIGHTBOX_OPEN_BOARD', 'LIGHTBOX_DELETE_BOARD', 'LIGHTBOX_RENAME_BOARD', 'LIGHTBOX_OPEN_BOARD_FILE']
  }
] as const;
const LIGHTBOX_OUTBOUND_MESSAGE_TYPES = [
  'LIGHTBOX_BOARD',
  'LIGHTBOX_SOURCE_REFUSED',
  'LIGHTBOX_RUN_ESTIMATE',
  'LIGHTBOX_RUN_PROGRESS',
  'LIGHTBOX_GROUP_RESULT',
  'LIGHTBOX_CONTEXT_FILES',
  'LIGHTBOX_HAND_OFF_RESULT',
  'LIGHTBOX_WORKSHOP_TRAY',
  'LIGHTBOX_PROJECT_CATALOG',
  'LIGHTBOX_PROJECT_CATALOG_SEARCH_RESULTS',
  'LIGHTBOX_PASSAGE',
  'LIGHTBOX_BOARDS'
] as const;
/**
 * The project picker the Workshop's context selector and the Lightbox share
 * (2026-10-20). It is presentation only: every host effect is a callback.
 */
const SHARED_PROJECT_PICKER_MODULES = [
  {
    file: 'presentation/webview/components/fulltab/ProjectResourcePickerModal.tsx',
    imports: ['react', '@components/shared/Icon', '@components/workshop/WorkshopModalShell', '@messages', '@shared/types/context']
  },
  {
    file: 'presentation/webview/components/fulltab/ProjectResourceAttachFooter.tsx',
    imports: ['react', '@components/shared/Icon', '@components/fulltab/ProjectResourcePickerModal']
  }
] as const;
const LIGHTBOX_FEATURE_DIRECTORIES = [
  'infrastructure/lightbox',
  'application/services/lightbox',
  'presentation/webview/hooks/domain/lightbox',
  'presentation/webview/components/lightbox'
] as const;

function collectSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(full)) {
        continue;
      }
      collectSourceFiles(full, acc);
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

interface ModuleImport {
  readonly module: string;
  /** Erased at compile time: `import type`, or only `{ type X }` bindings. */
  readonly typeOnly: boolean;
}

/** Every module a source names: imports, re-exports, `import()`, and `require()`. */
function moduleImports(fileName: string, source: string): ModuleImport[] {
  const sourceFile = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const imports: ModuleImport[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const typeOnly = clause !== undefined && (
        clause.isTypeOnly || (
          clause.name === undefined &&
          bindings !== undefined &&
          ts.isNamedImports(bindings) &&
          bindings.elements.length > 0 &&
          bindings.elements.every((element) => element.isTypeOnly)
        )
      );
      imports.push({ module: node.moduleSpecifier.text, typeOnly });
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      imports.push({ module: node.moduleSpecifier.text, typeOnly: node.isTypeOnly });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      imports.push({ module: node.arguments[0].text, typeOnly: false });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return imports;
}

function importsFeature(source: string, featureReference: RegExp): boolean {
  return (source.match(MODULE_REFERENCE) ?? [])
    .some((moduleReference) => featureReference.test(moduleReference));
}

function forbiddenOneShotImportReference(moduleReference: string): string | undefined {
  const forbiddenNamedReference = moduleReference
    .match(ONE_SHOT_FORBIDDEN_IMPORT_REFERENCE)?.[0];
  if (forbiddenNamedReference) {
    return forbiddenNamedReference;
  }
  if (
    ONE_SHOT_PLATFORM_MODULE_REFERENCE.test(moduleReference)
    && !ONE_SHOT_ALLOWED_PLATFORM_IMPORT.test(moduleReference)
  ) {
    return 'platform authority import';
  }
  return undefined;
}

interface WorkshopGenericSeamInventoryFixture {
  readonly entries: readonly string[];
  readonly inapplicableSurfaces: readonly {
    readonly file: string;
    readonly reason: string;
  }[];
}

function inspectWorkshopGenericSeamInventory(
  fixture: WorkshopGenericSeamInventoryFixture
): {
  readonly duplicateEntries: string[];
  readonly missingEntries: string[];
  readonly unapprovedEntries: string[];
  readonly unclassifiedApprovedSurfaces: string[];
  readonly missingInapplicabilityReasons: string[];
  readonly siblingFeatureEntries: string[];
} {
  const approvedGenericPaths = new Set(
    WORKSHOP_APPROVED_GENERIC_FEATURE_SURFACES.map(({ file }) => file)
  );
  const entries = [...fixture.entries];
  const inapplicable = fixture.inapplicableSurfaces.map(({ file }) => file);
  const partition = [...entries, ...inapplicable];
  const classifiedPaths = new Set<string>(partition);

  return {
    duplicateEntries: partition.filter((file, index) => partition.indexOf(file) !== index),
    missingEntries: partition.filter((file) => !fs.existsSync(path.join(SRC_ROOT, file))),
    unapprovedEntries: partition.filter((file) => !approvedGenericPaths.has(file)),
    unclassifiedApprovedSurfaces: [...approvedGenericPaths]
      .filter((file) => !classifiedPaths.has(file)),
    missingInapplicabilityReasons: fixture.inapplicableSurfaces
      .filter(({ reason }) => reason.trim().length === 0)
      .map(({ file }) => file),
    siblingFeatureEntries: entries.filter((file) =>
      WORKSHOP_FEATURE_BOUNDARIES.some(({ pathReference }) => pathReference.test(file))
    )
  };
}

describe('architectural boundaries', () => {
  it('core imports no vscode anywhere (static OR dynamic import)', () => {
    const offenders = collectSourceFiles(SRC_ROOT)
      .filter((file) => VSCODE_IMPORT.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('limits access to the document ports, with annotation-only access for Workshop highlights (ADR 2026-10-21 D10)', () => {
    // A type name, or a call through Platform's members that never names the type.
    const portReference = /\b(?:DocumentEditor|IssueAnnotator)\b|\.documents\.(?:watch|applyEdits)\(|\.(?:craftA|a)nnotations\.(?:show|remove|clear|current)\(/;
    const allowed = new Set([
      'platform/DocumentEditor.ts',
      'platform/IssueAnnotator.ts',
      'platform/Platform.ts',
      'platform/index.ts',
      'application/services/draftEdit/DraftEditUseCase.ts',
      'application/services/draftEdit/CraftFlagsUseCase.ts',
      'application/services/draftEdit/DraftEditApplier.ts',
      // Persona file edits (ADR 2026-11-05 D4, D6, D7): staging peeks at an open buffer for the baseline;
      // the gateway opens, and reveals, the file it edits through the applier.
      'application/services/fileEdits/FileEditStagingService.ts',
      'application/services/fileEdits/ProjectFileEditGateway.ts'
    ]);
    const offenders = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))
      .filter((file) => !allowed.has(file))
      .filter((file) => {
        const source = fs.readFileSync(path.join(SRC_ROOT, file), 'utf8');
        if (file === 'application/services/workshop/highlights/WorkshopHighlightService.ts') {
          // This service works with one dedicated annotation family and a read-only buffer port.
          return /\b(?:Platform|DocumentEditor|DraftEditApplier|ProjectFileEditGateway|applyEdits)\b|\.(?:documents|craftAnnotations)\b/.test(source);
        }
        return portReference.test(source);
      });

    expect(offenders).toEqual([]);
  });

  it('writes to the writer\'s document through one door: only the applier asks for applyEdits (ADR 2026-10-21 D4, D10)', () => {
    const writes = /\bapplyEdits\s*\(/;
    const offenders = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))
      // The port declares it; the applier calls it.
      .filter((file) => file !== 'platform/DocumentEditor.ts' && file !== 'application/services/draftEdit/DraftEditApplier.ts')
      .filter((file) => writes.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')));

    expect(offenders).toEqual([]);
  });

  it('reaches the applier only from Draft Edit\'s runs and the file-edit gateway (ADR 2026-11-05 D4)', () => {
    const applierModule = /from\s+['"]@\/application\/services\/draftEdit\/DraftEditApplier['"]/;
    const importers = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))
      .filter((file) => !file.startsWith('__tests__/'))
      .filter((file) => applierModule.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')))
      .sort();

    expect(importers).toEqual([
      'application/services/draftEdit/DraftEditUseCase.ts',
      // Types only: the edit shape a run's issues are turned into.
      'application/services/draftEdit/draftEditIssues.ts',
      'application/services/draftEdit/draftEditRunFixes.ts',
      'application/services/fileEdits/ProjectFileEditGateway.ts',
      // The barrel, for the composition root.
      'index.ts'
    ]);
  });

  it('keeps every Workshop module off the document ports: persona edits go through the gateway (ADR 2026-11-05 D4)', () => {
    const documentPorts = /\b(?:DocumentEditor|DraftEditApplier|DraftEditUseCase|CraftFlagsUseCase|ProjectFileEditGateway)\b|\.documents\.(?:open|reveal|watch|applyEdits)\(/;
    const workshop = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))
      .filter((file) => !file.startsWith('__tests__/'))
      .filter((file) => /(?:^|\/)workshop\/|(?:^|\/)Workshop[\w]*\.tsx?$/.test(file));

    expect(workshop.length).toBeGreaterThan(100);
    expect(workshop.filter((file) => documentPorts.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')))).toEqual([]);
  });

  it('reserves the project creation host for one window service (File Edits D15)', () => {
    const files = collectSourceFiles(SRC_ROOT).map(file => ({
      name: path.relative(SRC_ROOT, file).split(path.sep).join('/'),
      source: fs.readFileSync(file, 'utf8')
    }));
    const hostOwners = files.filter(file => /\bProjectFileHost\b|\bhost\.(?:publish|trash)\(/.test(file.source));
    expect(hostOwners.map(file => file.name).sort()).toEqual([
      'application/services/fileCreation/ProjectFileCreate.ts',
      'application/services/fileCreation/ProjectFileCreateService.ts',
      'index.ts'
    ]);
    // Existing storage adapters own session files. Room code, handlers and the webview own no file operations.
    const workshop = files.filter(file => !file.name.startsWith('infrastructure/storage/') &&
      /(?:^|\/)workshop\/|(?:^|\/)Workshop\w*\.tsx?$/.test(file.name));
    const writes = /(?:fileSystem|\bfs)\.(?:writeFile|createDirectory|rename|delete)\(|\b(?:ProjectFileHost|linkExclusive)\b|from ['"](?:node:)?fs(?:\/promises)?['"]/;
    expect(workshop.filter(file => writes.test(file.source)).map(file => file.name)).toEqual([]);
    expect(files.find(file => file.name === 'index.ts')!.source).toContain('export { ProjectFileCreateService }');
    expect(files.find(file => file.name === 'application/handlers/MessageHandlerContracts.ts')!.source)
      .toMatch(/projectFileCreateService: import\(.+\)\.ProjectFileCreation;/);
  });

  it('offers Workshop a flag-only starter through CoreServices (ADR 2026-10-21, 2026-12-15)', () => {
    const contracts = fs.readFileSync(path.join(HANDLERS_ROOT, 'MessageHandlerContracts.ts'), 'utf8');
    expect(contracts).toContain("draftEditRunStarter: import('@/application/services/DraftEditRunStarter').DraftEditRunStarter");
    const starter = fs.readFileSync(path.join(SRC_ROOT, 'application/services/DraftEditRunStarter.ts'), 'utf8');
    expect(starter).not.toMatch(/\b(?:DocumentEditor|IssueAnnotator|DraftEditApplier|DraftEditUseCase|CraftFlagsUseCase|fix|applyEdits)\b/);
  });

  it('never saves a document: file edits read files and write only through the applier (ADR 2026-11-05 D7)', () => {
    const root = path.join(SRC_ROOT, 'application', 'services', 'fileEdits');
    const saves = /\b(?:writeFile|createDirectory|rename|copy|save)\b|\.save\(|\.delete\(/;
    expect(collectSourceFiles(root).filter((file) => saves.test(fs.readFileSync(file, 'utf8'))).map((file) => path.basename(file))).toEqual([]);
  });

  it('keeps Craft Flags write-free: no Craft Flags module names the applier or asks for an edit (ADR 2026-10-21, Slice 3c)', () => {
    const writes = /\bDraftEditApplier\b|\bapplyEdits\b|\bDraftEditEdit\b/;
    const craftModules = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))
      .filter((file) => !file.startsWith('__tests__/'))
      .filter((file) => /(?:^|\/)(?:craftFlags?[A-Z][\w]*|CraftFlag\w*)\.ts$|\/craftFlags\//.test(file));

    expect(craftModules).toEqual(expect.arrayContaining([
      'application/services/draftEdit/CraftFlagsUseCase.ts',
      'application/services/draftEdit/craftFlagsPlacement.ts',
      'domain/models/CraftFlag.ts',
      'infrastructure/api/services/craftFlags/CraftFlagsService.ts',
      'utils/craftFlags/craftFlagPhrasing.ts'
    ]));
    expect(craftModules.filter((file) => writes.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')))).toEqual([]);
  });

  it('keeps Draft Edit off the Lightbox\'s infrastructure: what both read lives in a shared home (ADR 2026-10-21, Slice 3c part 4)', () => {
    const lightbox = /from\s+['"]@\/infrastructure\/lightbox\//;
    const draftEdit = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))
      .filter((file) => !file.startsWith('__tests__/'))
      .filter((file) => /^(?:application\/services\/draftEdit|infrastructure\/api\/services\/(?:draftEdit|craftFlags|proofread)|utils\/(?:draftEdit|craftFlags|proofread))\//.test(file)
        || ['utils/chapterSections.ts', 'utils/blankLineParagraphs.ts', 'shared/types/chapterSections.ts'].includes(file));

    expect(draftEdit).toEqual(expect.arrayContaining(['application/services/draftEdit/CraftFlagsUseCase.ts', 'utils/chapterSections.ts']));
    expect(draftEdit.filter((file) => lightbox.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')))).toEqual([]);
  });

  it('keeps the shared edit planner feature-free: utils/textEdits imports only itself (ADR 2026-11-05 D3)', () => {
    const root = path.join(SRC_ROOT, 'utils', 'textEdits');
    const files = collectSourceFiles(root).map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'));
    expect(files).toEqual(expect.arrayContaining([
      'utils/textEdits/findExactlyOnce.ts',
      'utils/textEdits/planTextEdits.ts',
      'utils/textEdits/textEditOperations.ts'
    ]));
    const specifier = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;
    const offenders = files.flatMap((file) => [...fs.readFileSync(path.join(SRC_ROOT, file), 'utf8').matchAll(specifier)]
      .map((match) => match[1])
      .filter((imported) => !imported.startsWith('@/utils/textEdits/'))
      .map((imported) => `${file} -> ${imported}`));
    expect(offenders).toEqual([]);
  });

  it('application handlers do not construct infrastructure services', () => {
    const offenders = collectSourceFiles(HANDLERS_ROOT)
      .filter((file) => FORBIDDEN_INFRASTRUCTURE_CONSTRUCTION.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('Workshop capability contracts and routes import no host, React, or provider types', () => {
    const offenders = WORKSHOP_CAPABILITY_BOUNDARY
      .filter((file) => HOST_OR_PRESENTATION_IMPORT.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('keeps session recall on its read-only ports and off the room-frame renderers (ADR 2026-10-05)', () => {
    const recallFiles = collectSourceFiles(WORKSHOP_RECALL_ROOT);
    const imports = recallFiles.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8'))
        .map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );

    // The witnesses below are only as good as the files they scan.
    expect(recallFiles.map((file) => path.basename(file)))
      .toEqual(expect.arrayContaining(WORKSHOP_RECALL_MODULES));
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(recallFiles));
    expect(imports
      .filter(({ module, typeOnly }) => RECALL_TYPE_ONLY_MODULE.test(module) && !typeOnly)
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    expect(imports
      .filter(({ module }) => RECALL_FORBIDDEN_MODULE.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    expect(imports
      .filter(({ module }) => RECALL_LIVE_ROOM_MODULE.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // The port itself is types only: it can carry no behavior into recall.
    expect(imports
      .filter(({ file, typeOnly }) => /(?:WorkshopLiveRoom(?:Bookmarks|Search)|WorkshopRecallOpenTabs)\.ts$/.test(file) && !typeOnly)
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    expect(collectSourceFiles(SRC_ROOT).filter(file =>
      /new WorkshopLiveRoomSearchReader\(/.test(fs.readFileSync(file, 'utf8')))).toEqual([]);
    // Each module stays under 500 lines.
    expect(recallFiles.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)
      .map((file) => path.relative(SRC_ROOT, file))).toEqual([]);
  });

  it('keeps the shared read fit free of recall, memory, session, store and renderer modules (ADR 2026-11-14 D1)', () => {
    const readsFiles = collectSourceFiles(WORKSHOP_READS_ROOT);
    expect(readsFiles.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_READS_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(readsFiles));
    const imports = readsFiles.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8'))
        .map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );
    // An allowlist, so a new dependency is added here on purpose.
    expect(imports
      .filter(({ module }) => !WORKSHOP_READS_ALLOWED_IMPORTS.includes(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    expect(imports
      .filter(({ module }) => /\/(?:recall|memory|session|pinnedContext)\/|Workshop(?:Session|RoomFrame|ThreadArtifact)/.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // The move left nothing behind: recall holds neither module, and names neither file.
    const recallNames = collectSourceFiles(WORKSHOP_RECALL_ROOT).map((file) => path.basename(file));
    expect(recallNames).not.toContain('WorkshopRecallWindowClamp.ts');
    expect(recallNames).not.toContain('WorkshopRecallReadAllocation.ts');
    // Each module stays under 500 lines.
    expect(readsFiles.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)
      .map((file) => path.relative(SRC_ROOT, file))).toEqual([]);
  });

  it('keeps the resource family\'s modules in the capability boundary, off recall and memory, and under 500 lines (ADR 2026-11-14 D8)', () => {
    const resourceFiles = collectSourceFiles(path.join(SRC_ROOT, 'application', 'services', 'workshop'))
      .filter((file) => /^WorkshopResource[A-Za-z]*\.ts$/.test(path.basename(file)));
    // Every module the family has is listed, so a new one joins on purpose.
    expect(resourceFiles.map((file) => path.basename(file)).sort()).toEqual([
      'WorkshopResourceCapability.ts',
      // ADR 2026-11-20 S46: the group inventory, from the listing a passage search reads.
      'WorkshopResourceCatalog.ts',
      'WorkshopResourceInstruction.ts',
      'WorkshopResourceRead.ts',
      'WorkshopResourceReadFiles.ts',
      'WorkshopResourceReadPlan.ts',
      'WorkshopResourceReadRenderer.ts',
      'WorkshopResourceRequestCopy.ts',
      'WorkshopResourceXmlCodec.ts'
    ]);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(resourceFiles));
    // File reads share the fit with recall through `reads/`, never through recall itself.
    expect(resourceFiles.flatMap((file) => moduleImports(file, fs.readFileSync(file, 'utf8'))
      .filter(({ module }) => /\/(?:recall|memory)\//.test(module))
      .map(({ module }) => `${path.relative(SRC_ROOT, file)} -> ${module}`))).toEqual([]);
    expect(resourceFiles.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)
      .map((file) => path.relative(SRC_ROOT, file))).toEqual([]);
  });

  it('keeps private saved evidence on read-only ports, with no model, room or file access (ADR 2026-12-15 D6–D8)', () => {
    const files = collectSourceFiles(WORKSHOP_SAVED_ROOT);
    expect(files.map(file => path.basename(file)).sort()).toEqual(WORKSHOP_SAVED_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(files));
    const allowed = new Set([
      './WorkshopSavedEvidence', './WorkshopSavedRecords', './WorkshopSavedXmlCodec',
      '../WorkshopConfiguredResourceLookup', '../../ConfiguredResourceLookup',
      '../WorkshopCapabilityPaging', '../reads/WorkshopReadWindowFit',
      '@/infrastructure/storage/SavedReportCodec', '@/infrastructure/storage/pathContainment', '@/domain/models/ContextGeneration',
      '@shared/constants/promptBudgets', '@shared/constants/dictionaryHistory',
      '@shared/utils/foldedTextSearch', '@shared/types/context', '@/utils/workshopPromptFrames'
    ]);
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source.split('\n').length).toBeLessThanOrEqual(500);
      expect(moduleImports(file, source).filter(({ module, typeOnly }) => !typeOnly && !allowed.has(module))).toEqual([]);
      expect(source).not.toMatch(/\.(?:record|save|delete|clear|writeFile|readFile|postMessage|createChatCompletion)\s*\(/);
    }
  });

  it('keeps the lens family read-only, off recall and memory, and under 500 lines (ADR 2026-11-17 D16)', () => {
    const lensFiles = collectSourceFiles(WORKSHOP_LENS_ROOT);
    const imports = lensFiles.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8'))
        .map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );
    // Every module the family has is listed, so a new one joins on purpose.
    expect(lensFiles.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_LENS_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(lensFiles));
    // It shares the paging module and `reads/` with the other families, never their internals.
    expect(imports
      .filter(({ module }) => /\/(?:recall|memory|session|pinnedContext)\//.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    expect(imports
      .filter(({ module }) => RECALL_FORBIDDEN_MODULE.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // The session and the repository are known as types only; the one value from storage is its refusal's class.
    expect(imports
      .filter(({ module, typeOnly }) => /WorkshopSessionService$/.test(module) && !typeOnly)
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    const sources = lensFiles.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    // It reads no file itself and writes nothing: no platform file system, and of the repository only the
    // count-only `listReadable`, never `list`, whose result and log name files (PR #277 F-01).
    expect(sources).not.toMatch(/\bFileSystem\b|readFile|writeFile|saveManyForQuery|replaceIncompatibleForQuery|findForQuery/);
    expect(sources).not.toMatch(/\.list\(|\blist\(\)|incompatibleResources|LexicalGravityLensCatalog/);
    expect(sources).toContain('this.library.listReadable()');
    expect(sources).not.toMatch(/\bnew\s+LexicalGravityLensRepository\b/);
    expect(lensFiles.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)
      .map((file) => path.relative(SRC_ROOT, file))).toEqual([]);
  });

  it('keeps persona measures on the read-only port and the shared protocol (ADR 2026-11-30 D2)', () => {
    const files = collectSourceFiles(WORKSHOP_MEASURE_ROOT);
    expect(files.map(file => path.relative(WORKSHOP_MEASURE_ROOT, file)).sort()).toEqual(WORKSHOP_MEASURE_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(files));
    // Each dependency is explicit. The family cannot reach a sibling's executor,
    // the paid provider, the sidebar's handlers, or the measurement implementation.
    const shared = new Set([
      'crypto', // Host-issued continuation ids.
      '@shared/constants/promptBudgets',
      '@shared/constants/workshopResultSections', // Local and paid search share only the section vocabulary and validation.
      '@shared/types/context',
      '@shared/types/workshopCapabilities',
      '@/application/services/ContextGroupNarrowing',
      '@/utils/configuredResourcePath',
      '../reads/WorkshopReadWindowFit'
    ]);
    const protocolTypes = new Set([
      '@orchestration/AgentRunContracts',
      '../WorkshopCapabilityXmlCodec',
      '../WorkshopCapabilityXmlDocument'
    ]);
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source.split('\n').length).toBeLessThanOrEqual(500);
      const outside = moduleImports(file, source).filter(({ module, typeOnly }) => {
        if (shared.has(module) || (typeOnly && protocolTypes.has(module))) return false;
        return !WORKSHOP_MEASURE_MODULES.some(own => module + '.ts' === './' + own);
      });
      expect(outside.map(({ module }) => `${path.basename(file)} -> ${module}`)).toEqual([]);
    }
  });

  it('keeps the history family read-only, off recall, memory and lens, and under 500 lines (ADR 2026-11-19 D11)', () => {
    const files = collectSourceFiles(WORKSHOP_HISTORY_ROOT);
    // Every module the family has is listed, so a new one joins on purpose.
    expect(files.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_HISTORY_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(files));
    const imports = files.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8')).map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );
    expect(imports
      .filter(({ module }) => /(?:^|\/)(?:recall|memory|lens|help|session|pinnedContext)(?:\/|$)/.test(module) || RECALL_FORBIDDEN_MODULE.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // The excerpt's authorization and the session are known as types only.
    expect(imports
      .filter(({ module, typeOnly }) => /(?:WorkshopContextIntakeService|WorkshopSessionService)$/.test(module) && !typeOnly)
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source.split('\n').length).toBeLessThanOrEqual(500);
      // It writes nothing and spawns nothing: git only through the port.
      expect(source).not.toMatch(/\.(?:writeFile|createDirectory|rename)\(|fileSystem\.delete\(|child_process|\bspawn\(|\bexec(?:File)?\(/);
    }
  });

  it('keeps the saved-item screen\'s services a closed list, off recall, and under 500 lines (ADR 2026-12-04)', () => {
    const root = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'savedScreens');
    const files = collectSourceFiles(root);
    expect(files.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_SAVED_SCREENS_MODULES);
    const imports = files.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8')).map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );
    // Recall strips what the screens show; they read the store's paged walk instead (D3), sharing only the
    // Bookmarks screen's walk tracker.
    expect(imports
      .filter(({ module }) => /(?:^|\/)recall(?:\/|$)/.test(module) && !/\/WorkshopRecallBookmarkWalks$/.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    for (const file of files) {
      expect(fs.readFileSync(file, 'utf8').split('\n').length).toBeLessThanOrEqual(500);
    }
  });

  it('keeps the session-file sync a closed list, off recall, memory and lens, writing nothing, under 500 lines (ADR 2026-12-09 D8)', () => {
    const root = path.join(SRC_ROOT, 'application', 'services', 'workshop', 'sessionSync');
    const files = collectSourceFiles(root);
    expect(files.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_SESSION_SYNC_MODULES);
    const imports = files.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8')).map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );
    expect(imports
      .filter(({ module }) => /(?:^|\/)(?:recall|memory|lens)(?:\/|$)/.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source.split('\n').length).toBeLessThanOrEqual(500);
      // It watches and asks the coordinator; a reload is the coordinator's transaction, and nothing here writes a file.
      expect(source).not.toMatch(/\.(?:writeFile|createDirectory|rename)\(|fileSystem\.delete\(/);
    }
  });

  it('keeps the locations family read-only, off recall and memory, and under 500 lines (ADR 2026-11-19 D26)', () => {
    const files = collectSourceFiles(WORKSHOP_LOCATIONS_ROOT);
    expect(files.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_LOCATIONS_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(files));
    const imports = files.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8')).map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );
    expect(imports
      .filter(({ module }) => /(?:^|\/)(?:recall|memory|lens|help|history|session|pinnedContext)(?:\/|$)/.test(module) || RECALL_FORBIDDEN_MODULE.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // C1's scan, checker and writer are known as types only: the family constructs none of them. Only the
    // pure setting-split rule is shared, so a card's baseline and its patterns agree (PR #290 P1).
    expect(imports
      .filter(({ module, typeOnly }) => /\/contextPaths\//.test(module) && !typeOnly && !/ContextPathPatternSafety$/.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source.split('\n').length).toBeLessThanOrEqual(500);
      // It writes nothing: no setting, no file.
      expect(source).not.toMatch(/\.(?:write|update|writeFile|createDirectory|rename)\(|applyContextPathProposal/);
    }
    // Only the route owner applies a card, through C1's one write.
    const appliers = collectSourceFiles(path.join(SRC_ROOT, 'application'))
      .filter((file) => /applyContextPathProposal\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file))
      .sort();
    expect(appliers).toEqual([
      'application/handlers/domain/workshop/WorkshopLocationsProposalHandler.ts',
      'application/services/contextPaths/ContextPathApply.ts',
      'application/services/contextPaths/ContextPathSuggestionService.ts'
    ]);
  });

  it('imports the diff package only in the history family\'s diff module (ADR 2026-11-19 D13; G2)', () => {
    const importers = [
      ...collectSourceFiles(SRC_ROOT),
      ...collectSourceFiles(path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src'))
    ]
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => moduleImports(file, fs.readFileSync(file, 'utf8')).some(({ module }) => module === 'diff' || module.startsWith('diff/')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(importers).toEqual(['application/services/workshop/history/WorkshopHistoryDiff.ts']);
    const manifest = JSON.parse(fs.readFileSync(path.resolve(SRC_ROOT, '../package.json'), 'utf8')) as { dependencies: Record<string, string> };
    // A deliberate runtime dependency, pinned to an exact version (G2).
    expect(manifest.dependencies.diff).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('reads git only through the FileHistory port, whose VS Code adapter alone names the Git extension (ADR 2026-11-19 D12)', () => {
    const coreNaming = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /vscode\.git|getAPI\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(coreNaming).toEqual([]);
    const appRoot = path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src');
    const appNaming = collectSourceFiles(appRoot)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /getAPI\(|GIT_EXTENSION_ID/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(appRoot, file).split(path.sep).join('/'))
      .sort();
    expect(appNaming).toEqual(['platform/vscode/VsCodeFileHistory.ts', 'platform/vscode/gitExtensionApi.ts']);
  });

  it('keeps help modules read-only and independent of the room and its other readers (ADR 2026-11-17 D16)', () => {
    const files = collectSourceFiles(WORKSHOP_HELP_ROOT);
    expect(files.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_HELP_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(files));
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source.split('\n').length).toBeLessThanOrEqual(500);
      for (const { module } of moduleImports(file, source)) {
        expect(module).not.toMatch(/(?:^|\/)(?:recall|memory|lens|session|pinnedContext)(?:\/|$)/);
        expect(module).not.toMatch(RECALL_FORBIDDEN_MODULE);
      }
      expect(source).not.toMatch(/\.(?:writeFile|delete|createDirectory|rename)\(/);
    }
  });

  it('builds the lens repository only at the composition root, for the widget and the lens family alike (ADR 2026-11-17 D16)', () => {
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /\bnew\s+LexicalGravityLensRepository\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(constructions).toEqual([]);
    const extension = fs.readFileSync(path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src/extension.ts'), 'utf8');
    expect(extension.match(/\bnew\s+LexicalGravityLensRepository\s*\(/g)).toHaveLength(1);
    // One merge rule: the modal's handler and the lens family both call it, and neither folds slugs itself.
    const handler = fs.readFileSync(path.join(
      SRC_ROOT, 'application/handlers/domain/workshop/widgets/lexicalGravity/WorkshopLexicalGravityHandler.ts'
    ), 'utf8');
    const capability = fs.readFileSync(path.join(WORKSHOP_LENS_ROOT, 'WorkshopLensCapability.ts'), 'utf8');
    expect(handler).toContain('mergeLexicalGravityLibrary(');
    expect(capability).toContain('mergeLexicalGravityLibrary(');
    expect(handler).not.toMatch(/bySlug/);
  });

  it('keeps project memory on its read-only ports and off the room-frame renderers (ADR 2026-11-04 D10, D12)', () => {
    const memoryFiles = collectSourceFiles(WORKSHOP_MEMORY_ROOT);
    const imports = memoryFiles.flatMap((file) =>
      moduleImports(file, fs.readFileSync(file, 'utf8'))
        .map((entry) => ({ file: path.relative(SRC_ROOT, file), ...entry }))
    );

    expect(memoryFiles.map((file) => path.basename(file)).sort()).toEqual(WORKSHOP_MEMORY_MODULES);
    expect(WORKSHOP_CAPABILITY_BOUNDARY).toEqual(expect.arrayContaining(memoryFiles));
    expect(imports
      .filter(({ module, typeOnly }) => MEMORY_TYPE_ONLY_MODULE.test(module) && !typeOnly)
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    expect(imports
      .filter(({ module }) => RECALL_FORBIDDEN_MODULE.test(module))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // Each module stays under 500 lines.
    expect(memoryFiles.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)
      .map((file) => path.relative(SRC_ROOT, file))).toEqual([]);
  });

  it('builds the project-memory store and library only at the composition root (ADR 2026-11-04 D10, D13)', () => {
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /\bnew\s+ProjectMemory(?:Library|Store)\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(constructions).toEqual([]);
    const extension = fs.readFileSync(path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src/extension.ts'), 'utf8');
    expect(extension.match(/\bnew\s+ProjectMemoryStore\s*\(/g)).toHaveLength(1);
    expect(extension.match(/\bnew\s+ProjectMemoryLibrary\s*\(/g)).toHaveLength(1);
  });

  it('keeps the room seed port at its call sites: the coordinator\'s two room starts (ADR 2026-11-04 D9; Pinned Context Slice 2a)', () => {
    const coordinatorFile = path.join(
      SRC_ROOT, 'application/services/workshop/WorkshopSessionPersistenceCoordinator.ts'
    );
    const coordinator = fs.readFileSync(coordinatorFile, 'utf8');
    const seedImports = moduleImports(coordinatorFile, coordinator)
      .filter(({ module }) => module.endsWith('/pinnedContext/WorkshopRoomSeed'));
    expect(seedImports).toEqual([{ module: expect.any(String), typeOnly: true }]);

    // Only initializeOnce (the first room) and resetSession (carry, full reset) call it.
    const callers: string[] = [];
    const visit = (node: ts.Node): void => {
      if (ts.isMethodDeclaration(node) && node.body && /\bthis\.roomSeed\./.test(node.body.getText())) {
        callers.push(node.name.getText());
      }
      ts.forEachChild(node, visit);
    };
    visit(ts.createSourceFile(coordinatorFile, coordinator, ts.ScriptTarget.Latest, true));
    expect(callers.sort()).toEqual(['initializeOnce', 'resetSession']);
    expect(coordinator.match(/\bthis\.roomSeed\.prepare\(/g)).toHaveLength(2);
    expect(coordinator.match(/\bthis\.roomSeed\.install\(/g)).toHaveLength(2);
    expect(coordinator).toContain("this.roomSeed.prepare('first')");
    expect(coordinator).toContain("this.roomSeed.prepare(options.start === 'carry' ? 'new' : 'full-reset')");

    // No other core module reaches a seed.
    const reachers = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /\broomSeed\b|\.prepare\('first'\)/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(reachers).toEqual(['application/services/workshop/WorkshopSessionPersistenceCoordinator.ts']);
  });

  it('chooses a room seed only at the composition root (ADR 2026-11-04 D9; Slice 2b)', () => {
    const SEED_PORT = 'application/services/workshop/pinnedContext/WorkshopRoomSeed.ts';
    const PINNED_SEED = 'application/services/workshop/pinnedContext/WorkshopPinnedContextRoomSeed.ts';
    const choosers = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /\bWORKSHOP_NO_ROOM_SEED\b|\bimplements\s+WorkshopRoomSeed\b/
        .test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file))
      .sort();
    // The port defines the no-op seed, the pinned-context seed implements it, and the barrel only re-exports the no-op.
    expect(choosers).toEqual([PINNED_SEED, SEED_PORT, 'index.ts'].sort());
    const extension = fs.readFileSync(path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src/extension.ts'), 'utf8');
    // Slice 2b passes the pinned-context seed; the no-op is no longer the extension's.
    expect(extension).not.toMatch(/\bWORKSHOP_NO_ROOM_SEED\b/);
    expect(extension).toMatch(/workshopSessionStore,\s*workshopPinnedContextRoomSeed,\s*sessionLog/);
  });

  it('tells a value import of a module from a type-only one', () => {
    const source = [
      "import type { A } from '@/x/WorkshopSessionStore';",
      "import { type B, type C } from '@/x/WorkshopSessionStore';",
      "import { WorkshopSessionStore } from '@/x/WorkshopSessionStore';",
      "import { type D, E } from '@/x/WorkshopSessionStore';",
      "export { F } from '@/x/WorkshopSessionStore';",
      "export type { G } from '@/x/WorkshopSessionStore';",
      "const lazy = () => import('@/x/WorkshopSessionStore');",
      "const legacy = require('@/x/WorkshopSessionStore');"
    ].join('\n');

    expect(moduleImports('fixture.ts', source).map(({ typeOnly }) => typeOnly))
      .toEqual([true, true, false, false, false, true, false, false]);
  });

  it('Workshop has one room-frame materializer and one offset-advance call site', () => {
    const sourceFiles = collectSourceFiles(SRC_ROOT);
    const frameMaterializers = sourceFiles
      .filter((file) =>
        /import\s*\{[^}]*buildWorkshopRoomCatchUp[^}]*\}\s*from/s.test(
          fs.readFileSync(file, 'utf8')
        )
      )
      .map((file) => path.relative(SRC_ROOT, file));
    const offsetAdvancers = sourceFiles
      .filter((file) => /\.advanceRoomDeliveryOffset\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(frameMaterializers).toEqual([
      'application/services/workshop/WorkshopRoomDeliveryService.ts'
    ]);
    expect(offsetAdvancers).toEqual([
      'application/services/workshop/WorkshopRoomDeliveryService.ts'
    ]);
  });

  it('every Workshop retained-history commit records a mark at one boundary (ADR 2026-09-30 §3)', () => {
    const sourceFiles = collectSourceFiles(SRC_ROOT);
    const filesMatching = (pattern: RegExp, within = SRC_ROOT) => sourceFiles
      .filter((file) => file.startsWith(within) && pattern.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file))
      .sort();

    // Retained provider runs start only where their results reach a
    // completion function (the infrastructure seam itself is excluded).
    expect(filesMatching(
      /\.(continueConversation|startWorkshopPersonaConversation|startWorkshopGuestConversation)\(/,
      path.join(SRC_ROOT, 'application')
    )).toEqual([
      'application/handlers/domain/workshop/WorkshopRoomHandler.ts',
      'application/services/workshop/RunWorkshopToolSidePass.ts'
    ]);
    expect(filesMatching(/retainConversation:\s*true/)).toEqual([
      'application/services/workshop/RunWorkshopToolSidePass.ts'
    ]);
    // The aggregate's two provider-history commit points are finalized only
    // by the completion functions (a pressed edit offer's answer has its own,
    // ADR 2026-11-10 D5)…
    expect(filesMatching(/\.completeRun\(/)).toEqual([
      'application/services/workshop/WorkshopRunCompletion.ts',
      'application/services/workshop/fileEdits/WorkshopEditOfferAnswerCompletion.ts'
    ]);
    expect(filesMatching(/\.completeToolReport\(/)).toEqual([
      'application/services/workshop/WorkshopAnalysisSidePass.ts'
    ]);
    // …which all record through the one completion-boundary step…
    expect(filesMatching(/\brecordWorkshopRetainedHistoryCommit\(/)).toEqual([
      'application/services/workshop/WorkshopAnalysisSidePass.ts',
      'application/services/workshop/WorkshopRetainedHistoryCommit.ts',
      'application/services/workshop/WorkshopRunCompletion.ts',
      'application/services/workshop/fileEdits/WorkshopEditOfferAnswerCompletion.ts'
    ]);
    // …the only caller of the aggregate's recorder.
    expect(filesMatching(/\.recordRetainedHistoryMark\(/)).toEqual([
      'application/services/workshop/WorkshopRetainedHistoryCommit.ts'
    ]);
  });

  it('retained-history marks stay host-private (ADR 2026-09-30 §3)', () => {
    const webviewContract = [
      path.join(SRC_ROOT, 'presentation', 'webview'),
      path.join(SRC_ROOT, 'shared', 'types', 'messages')
    ];
    const offenders = collectSourceFiles(SRC_ROOT)
      .filter((file) => webviewContract.some((root) => file.startsWith(root)))
      .filter((file) =>
        /retainedHistoryMarks|WorkshopRetainedHistory(Mark|Ledger)/.test(fs.readFileSync(file, 'utf8'))
      )
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('keeps every Workshop route with its declared owner and gate classification', () => {
    const handlerFiles = collectSourceFiles(WORKSHOP_HANDLER_ROOT);
    const routeRegistration =
      /(router\.register|registerMutation)\(\s*MessageType\.([A-Z0-9_]+)\b/g;
    const actualOwnerPairs = handlerFiles.flatMap((file) => {
      const owner = path.relative(SRC_ROOT, file);
      return [...fs.readFileSync(file, 'utf8').matchAll(routeRegistration)]
        .map((match) => [
          match[2],
          owner,
          match[1] === 'registerMutation' ? 'mutation' : 'direct'
        ] as const);
    });
    const expectedOwnerPairs = WORKSHOP_ROUTE_OWNERS.flatMap(({
      owner,
      registration,
      messageTypes
    }) =>
      messageTypes.map((messageType) => [messageType, owner, registration] as const)
    );
    const duplicateLedgerEntries = expectedOwnerPairs
      .map(([messageType]) => messageType)
      .filter((messageType, index, messageTypes) =>
        messageTypes.indexOf(messageType) !== index
      );
    const toOwnerRecord = (
      ownerPairs: ReadonlyArray<readonly [string, string, 'mutation' | 'direct']>
    ) => {
      const ownersByMessageType: Record<string, string[]> = {};
      for (const [messageType, owner, registration] of ownerPairs) {
        (ownersByMessageType[messageType] ??= []).push(`${owner}#${registration}`);
      }
      return Object.fromEntries(
        Object.entries(ownersByMessageType)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([messageType, owners]) => [messageType, owners.sort()])
      );
    };

    // Lightbox Slice 4 added one of each: the tile offer (direct) and its staging (mutation).
    // Wayfinding Slice 2 added the Read in reader's two reads (direct).
    // Wayfinding Slice 4 added the bookmark set and rename (mutation).
    // Wayfinding Slice 5 added the read-only turn preview (direct).
    // Project Memory Slice 3 added five writes (mutation) and the sheet's two reads (direct).
    // Project Memory Slice 4b added the manager's listing and actions (direct).
    // Pinned Context Slice 3 added the tab's seven list routes (direct) and Attach missing (mutation).
    // Bookmark Recall Slice 2 added the Bookmarks screen's page, cancel, live rows and saved turn (direct).
    // Bookmark Recall Slice 3 added "Remember this" from a saved session (mutation).
    // Persona File Edits Slice 4a added a card's action (mutation) and a rewrite's preview (direct).
    // Helper Agent Slice 2 added the memory sheet's draft request, its cancel and the setting's read (direct).
    // Reply Edit Actions Slice 2 added the press on a reply's edit offer (mutation).
    // Message Reactions Slice 1 added the writer's reaction change and Hide on a persona's (mutation).
    // Everyday Conveniences Slice B added the selection's offer and watch (direct) and its staging (mutation).
    // Everyday Conveniences round two, item A added a long room's earlier turns (direct).
    // Workshop Persona Tools item A added the writer's Undo of a persona's to-do change (mutation)
    // and Recover… for a saved session left mid-save (direct).
    // Workshop Persona Tools item C2 added the writer's Apply on a context-paths card (mutation).
    // Passage Search Slice 4 added a persona's card: Run, Cancel and Send (mutation); its price, Stop,
    // Discard and Open report (direct).
    // Reading a sent attachment and opening its current file are both direct.
    // Highlight questions can be answered while the originating Workshop run is waiting.
    // Room Controls adds the session model pin mutation.
    // Everyday Conveniences round three adds Remove all room context as one mutation.
    // Find in Chat reads the open room directly.
    // The To-dos screen adds its pages and a reveal (direct), and Complete / Dismiss / Reopen and Undo (mutation).
    // The Reactions tab adds its pages, their cancel and the open room's reacted messages (direct).
    // Session Name Draft and Summary adds the helper's session draft, its request and cancel (direct).
    // Trailer Repair slice 1 adds Dismiss on a dropped trailer's warning (mutation).
    // Trailer Repair slice 2 adds Try again on it (mutation).
    // Trailer Repair slice 4 adds opening a persona's saved-session link (direct).
    // Workshop tab sync slice 4 adds a session file's banner choice (mutation).
    // Workshop Drawings slice 2 adds the HTML export's diagram answers (direct).
    // Image Attachments slice 3 adds Attach image… and thumbnails (direct), and the stage (mutation).
    // Image Attachments slice 4 adds the viewer's image and Open in editor tab (direct).
    // Draft Edit adds Estimate and Stop directly, Run and Cancel behind the room mutation gate.
    // Report batches use the same gate policy as Draft Edit.
    // The Reports tab adds its one request route (direct; ADR 2026-12-15 addendum R2).
    // A read-aloud card adds its price, Stop and file check (direct), and Generate, Cancel and Delete (mutation; ADR 2026-12-29 D9).
    expect(expectedOwnerPairs).toHaveLength(153);
    expect(expectedOwnerPairs.filter(([, , registration]) => registration === 'mutation'))
      .toHaveLength(74);
    expect(expectedOwnerPairs.filter(([, , registration]) => registration === 'direct'))
      .toHaveLength(79);
    expect(duplicateLedgerEntries).toEqual([]);
    expect(toOwnerRecord(actualOwnerPairs)).toEqual(toOwnerRecord(expectedOwnerPairs));
  });

  it('keeps shipped Workshop widget routes on the catalog availability policy', () => {
    const productionAvailabilityOwners = [
      path.join(
        SRC_ROOT,
        'application',
        'handlers',
        'domain',
        'workshop',
        'WorkshopSliceComposition.ts'
      ),
      path.join(
        SRC_ROOT,
        'application',
        'services',
        'workshop',
        'WorkshopRunCompletion.ts'
      )
    ];
    const sources = productionAvailabilityOwners.map((file) => fs.readFileSync(file, 'utf8'));

    expect(sources.every((source) =>
      source.includes('WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY')
    )).toBe(true);
    expect(sources.some((source) =>
      source.includes('fixedWorkshopWidgetAvailabilityPolicy')
    )).toBe(false);
  });

  it('only WorkshopRoomHandler constructs the Workshop session-state envelope', () => {
    const sessionStateLiteral = /type:\s*MessageType\.WORKSHOP_SESSION_STATE\b/;
    const owners = collectSourceFiles(WORKSHOP_HANDLER_ROOT)
      .filter((file) => sessionStateLiteral.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(owners).toEqual([WORKSHOP_ROOM_HANDLER_OWNER]);
  });

  /**
   * Scope is deliberate and narrower than the rule it protects.
   *
   * The scan covers HANDLERS_ROOT, so it proves that within the handler tree
   * only MessageHandler constructs the room owner and only
   * WorkshopSliceComposition constructs the ten siblings. It cannot see a
   * sibling built outside that tree — a factory under
   * `application/services/workshop/`, for instance — nor a construction that
   * evades the `new Workshop*Handler(` shape (aliased import, Reflect.construct,
   * a name without the Workshop prefix or Handler suffix). No such path exists
   * today; widen the root here if one is ever introduced.
   */
  it('keeps all Workshop handler construction at the two documented composition tiers', () => {
    const handlerConstruction = /new\s+(Workshop[A-Za-z0-9]+Handler)\s*\(/g;
    const constructions = collectSourceFiles(HANDLERS_ROOT).flatMap((file) =>
      [...fs.readFileSync(file, 'utf8').matchAll(handlerConstruction)]
        .map((match) => ({
          handler: match[1],
          owner: path.relative(SRC_ROOT, file)
        }))
    ).sort((left, right) => left.handler.localeCompare(right.handler));

    const expectedConstructions = [
      {
        handler: 'WorkshopRoomHandler',
        owner: MESSAGE_HANDLER_OWNER
      },
      ...WORKSHOP_COMPOSED_SLICE_HANDLER_NAMES.map((handler) => ({
        handler,
        owner: WORKSHOP_SLICE_COMPOSITION_OWNER
      }))
    ].sort((left, right) => left.handler.localeCompare(right.handler));

    expect(constructions).toEqual(expectedConstructions);
  });

  it('keeps Workshop context intake free of route, transport, session, and logging authority', () => {
    const source = fs.readFileSync(WORKSHOP_CONTEXT_INTAKE_SERVICE, 'utf8');
    const forbiddenReferences = WORKSHOP_CONTEXT_INTAKE_FORBIDDEN_REFERENCES
      .filter((reference) => new RegExp(String.raw`\b${reference}\b`).test(source));

    expect(forbiddenReferences).toEqual([]);
  });

  it('keeps extracted Workshop handler slices from importing one another', () => {
    const offenders = WORKSHOP_EXTRACTED_HANDLER_SLICES.flatMap((slice) => {
      const source = fs.readFileSync(slice.file, 'utf8');
      return WORKSHOP_EXTRACTED_HANDLER_SLICES
        .filter((sibling) => sibling.file !== slice.file)
        .filter((sibling) => importsFeature(source, sibling.reference))
        .map((sibling) =>
          `${path.relative(SRC_ROOT, slice.file)} -> ${path.relative(SRC_ROOT, sibling.file)}`
        );
    });

    expect(WORKSHOP_EXTRACTED_HANDLER_SLICES).toHaveLength(10);
    expect(offenders).toEqual([]);
  });

  it('tracks every implemented persisted widget in the feature-boundary inventory', () => {
    const describedWidgetIds = WORKSHOP_FEATURE_BOUNDARIES
      .map(({ widgetId }) => widgetId)
      .sort();
    const persistedWidgetIds = persistedWorkshopWidgetLifecycleIds().sort();
    const missingCatalogDescriptors = describedWidgetIds
      .filter((widgetId) => !workshopWidgetDescriptor(widgetId));

    expect(missingCatalogDescriptors).toEqual([]);
    expect(describedWidgetIds).toEqual(persistedWidgetIds);
  });

  it('Workshop feature modules do not import sibling features', () => {
    const sourceFiles = collectSourceFiles(SRC_ROOT);
    const featureFiles = WORKSHOP_FEATURE_BOUNDARIES.map((feature) => ({
      feature,
      files: sourceFiles.filter((file) =>
        feature.pathReference.test(path.relative(SRC_ROOT, file))
      )
    }));
    const underrepresentedFeatures = featureFiles
      .filter(({ feature, files }) => files.length < feature.minimumSourceFiles)
      .map(({ feature, files }) =>
        `${feature.name}: ${files.length} < ${feature.minimumSourceFiles}`
      );
    const offenders = featureFiles.flatMap(({ feature, files }) =>
      files.flatMap((file) => WORKSHOP_FEATURE_BOUNDARIES
        .filter((sibling) => sibling.name !== feature.name)
        .filter((sibling) => importsFeature(
          fs.readFileSync(file, 'utf8'),
          sibling.importReference
        ))
        .map((sibling) =>
          `${path.relative(SRC_ROOT, file)} -> ${sibling.name}`
        ))
    );

    expect(underrepresentedFeatures).toEqual([]);
    expect(offenders).toEqual([]);
  });

  it('one-shot feature modules import neither host mutation authority nor the legacy report parser', () => {
    const sourceFiles = collectSourceFiles(SRC_ROOT);
    const oneShotFeatures = WORKSHOP_FEATURE_BOUNDARIES
      .filter(({ widgetId }) => workshopWidgetDescriptor(widgetId)?.rail === 'oneshot');
    const oneShotFiles = sourceFiles.filter((file) => {
      const relativePath = path.relative(SRC_ROOT, file);
      return oneShotFeatures.some(({ pathReference }) => pathReference.test(relativePath));
    });
    const offenders = oneShotFiles.flatMap((file) =>
      (fs.readFileSync(file, 'utf8').match(MODULE_REFERENCE) ?? [])
        .flatMap((moduleReference) => {
          const forbiddenReference = forbiddenOneShotImportReference(moduleReference);
          return forbiddenReference
            ? [`${path.relative(SRC_ROOT, file)} -> ${forbiddenReference}`]
            : [];
        })
    );

    expect(oneShotFeatures.length).toBeGreaterThan(0);
    expect(oneShotFiles.length).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });

  it('extracts feature semantics as exact tokens without flagging known prose metrics', () => {
    const occurrences = collectWorkshopFeatureSemanticOccurrences([
      'type Drift = WorkshopGestureDrift;',
      "const result = 'gesture_dictionary';",
      'const field = lensSlug;',
      'const LENS_SLUGS = new Set();',
      'const WEIGHT_STEP = 5;',
      "const reasons = ['invalid_weight', 'invalid_reach'];",
      'const seed = { subjectText, aim: seed.aim, distance: seed.distance, requestedCount };',
      "const creativeReason = 'invalid_requested_count';",
      "const tag = '<subject-passage>';",
      'const metric = calculateLexicalDensityPercent(source);'
    ].join('\n'));

    expect(occurrences.map(({ token }) => token)).toEqual([
      'WorkshopGestureDrift',
      'gesture_dictionary',
      'lensSlug',
      'LENS_SLUGS',
      'WEIGHT_STEP',
      'invalid_weight',
      'invalid_reach',
      'subjectText',
      'aim',
      'aim',
      'distance',
      'distance',
      'requestedCount',
      'invalid_requested_count',
      'subject-passage'
    ]);
    expect(matchesApprovedFeatureToken('gesturePlayground', /gesturePlayground/)).toBe(true);
    expect(matchesApprovedFeatureToken('gesturePlaygroundExtra', /gesturePlayground/)).toBe(false);
  });

  it('non-feature Workshop modules name features only at approved family seams', () => {
    const approvals = new Map(
      WORKSHOP_APPROVED_GENERIC_FEATURE_SURFACES.map((surface) => [surface.file, surface])
    );
    const missingApprovedSurfaces = WORKSHOP_APPROVED_GENERIC_FEATURE_SURFACES
      .filter(({ file }) => !fs.existsSync(path.join(SRC_ROOT, file)))
      .map(({ file }) => file);
    const unusedApprovedSurfaces = WORKSHOP_APPROVED_GENERIC_FEATURE_SURFACES
      .filter(({ file, allowedToken }) => {
        const fullPath = path.join(SRC_ROOT, file);
        if (!fs.existsSync(fullPath)) {
          return false;
        }
        return !collectWorkshopFeatureSemanticOccurrences(
          fs.readFileSync(fullPath, 'utf8')
        ).some(({ token }) => matchesApprovedFeatureToken(token, allowedToken));
      })
      .map(({ file }) => file);
    const offenders = collectSourceFiles(SRC_ROOT).flatMap((file) => {
      const relativePath = path.relative(SRC_ROOT, file);
      if (WORKSHOP_FEATURE_BOUNDARIES.some(({ pathReference }) =>
        pathReference.test(relativePath)
      )) {
        return [];
      }
      const featureOccurrences = collectWorkshopFeatureSemanticOccurrences(
        fs.readFileSync(file, 'utf8')
      );
      if (featureOccurrences.length === 0) {
        return [];
      }
      const approval = approvals.get(relativePath);
      const unapprovedOccurrences = approval
        ? featureOccurrences.filter(({ token }) =>
            !matchesApprovedFeatureToken(token, approval.allowedToken)
          )
        : featureOccurrences;
      return unapprovedOccurrences.length > 0
        ? [{ file: relativePath, occurrences: unapprovedOccurrences }]
        : [];
    });

    expect({ missingApprovedSurfaces, unusedApprovedSurfaces, offenders }).toEqual({
      missingApprovedSurfaces: [],
      unusedApprovedSurfaces: [],
      offenders: []
    });
  });

  it('inventories every approved generic seam for Prose Controller without sibling paths', () => {
    const entries = [...PROSE_CONTROLLER_GENERIC_SEAM_ENTRIES];
    expect(inspectWorkshopGenericSeamInventory({
      entries,
      inapplicableSurfaces: PROSE_CONTROLLER_INAPPLICABLE_SURFACES
    })).toEqual({
      duplicateEntries: [],
      missingEntries: [],
      unapprovedEntries: [],
      unclassifiedApprovedSurfaces: [],
      missingInapplicabilityReasons: [],
      siblingFeatureEntries: []
    });
    expect(entries).toContain(
      'presentation/webview/hooks/domain/workshop/dispatchWorkshopWidgetActionResult.ts'
    );
    expect(entries).toContain('shared/constants/promptBudgets.ts');
  });

  it('Workshop feature hooks do not own family-generic widget config lookup', () => {
    const offenders = WORKSHOP_FEATURE_HOOKS
      .filter((file) => GENERIC_WIDGET_CONFIG_PRESENTATION_REFERENCE.test(
        fs.readFileSync(file, 'utf8')
      ))
      .map((file) => path.relative(SRC_ROOT, file));
    const widgetHostSource = fs.readFileSync(WORKSHOP_WIDGET_HOST_HOOK, 'utf8');

    expect(offenders).toEqual([]);
    expect(widgetHostSource).toMatch(/WORKSHOP_REQUEST_WIDGET_CONFIG/);
    expect(widgetHostSource).toMatch(/handleWidgetConfigData/);
  });

  it('Workshop room and session hooks stay feature-free with one-way replacement ownership', () => {
    const roomSource = fs.readFileSync(WORKSHOP_ROOM_HOOK, 'utf8');
    const sessionsSource = fs.readFileSync(WORKSHOP_SESSIONS_HOOK, 'utf8');
    const featureState = /(?:gesture|lexical|widget)/i;

    expect(featureState.test(roomSource)).toBe(false);
    expect(featureState.test(sessionsSource)).toBe(false);
    expect(roomSource).not.toMatch(/from\s+['"][^'"]*useWorkshopSessions['"]/);
    expect(sessionsSource).toMatch(/WorkshopRoomReplacementPort/);
    expect(sessionsSource).toMatch(/roomReplacement\.beginReplacement\(\)/);
    expect(fs.existsSync(path.join(
      SRC_ROOT,
      'presentation/webview/hooks/domain/useWorkshop.ts'
    ))).toBe(false);
  });

  it('keeps the shared model-output parsers feature-agnostic: they import only one another (Lightbox Slice 4H)', () => {
    const parsers = path.join(SRC_ROOT, 'infrastructure', 'api', 'parsers');
    const files = collectSourceFiles(parsers);
    expect(files.map((file) => path.relative(SRC_ROOT, file))).toEqual(expect.arrayContaining([
      'infrastructure/api/parsers/ModelJsonRepair.ts',
      'infrastructure/api/parsers/ModelJsonTokens.ts'
    ]));
    expect(files.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)).toEqual([]);
    // A parser any feature may call (Lightbox now; the Workshop widgets later) names no feature, host or platform module.
    const outside = files.flatMap((file) => moduleImports(file, fs.readFileSync(file, 'utf8'))
      .filter(({ module }) => !module.startsWith('@parsers/') && !module.startsWith('./'))
      .map(({ module }) => `${path.relative(SRC_ROOT, file)} -> ${module}`));
    expect(outside).toEqual([]);
    // And no Lightbox module keeps a JSON repair of its own: the frame reads its JSON through the shared parser.
    expect(fs.readFileSync(path.join(SRC_ROOT, 'infrastructure', 'lightbox', 'LightboxReadingFrame.ts'), 'utf8'))
      .toMatch(/from '@parsers\/ModelJsonRepair'/);
  });

  it('reads Lexical Gravity\'s model JSON through the shared parser, with its one repair kept beside the feature (Everyday Conveniences round two, item E)', () => {
    const widgets = path.join(SRC_ROOT, 'infrastructure', 'api', 'services', 'widgets');
    const service = fs.readFileSync(path.join(widgets, 'LexicalGravityModelService.ts'), 'utf8');
    const repair = fs.readFileSync(path.join(widgets, 'LexicalGravityLensReplyJson.ts'), 'utf8');
    // Neither reader parses a reply itself: the preview reads through the shared parser, the lens build through the feature's reader.
    expect(service).not.toMatch(/JSON\.parse/);
    expect(repair).not.toMatch(/JSON\.parse/);
    expect(service).toMatch(/parseModelJson\(framed\)/);
    expect(service).toMatch(/parseLexicalGravityLensJson\(framed\)/);
    // The repair is the feature's, guarded by the shared content guard, and imports nothing but the shared parsers.
    expect(repair).toMatch(/modelJsonContentMatches\(/);
    expect(moduleImports('LexicalGravityLensReplyJson.ts', repair).map(({ module }) => module).sort())
      .toEqual(['@parsers/ModelJsonRepair', '@parsers/ModelJsonTokens']);
    // And the shared parsers name no lens field.
    for (const parser of ['ModelJsonRepair.ts', 'ModelJsonTokens.ts']) {
      expect(fs.readFileSync(path.join(SRC_ROOT, 'infrastructure', 'api', 'parsers', parser), 'utf8'))
        .not.toMatch(/attention|foregrounds|backgrounds|early-closed/);
    }
  });

  it('keeps the native tool-call adapter a seam: the engine and the provider name no capability, and only the Workshop translates', () => {
    const api = path.join(SRC_ROOT, 'infrastructure', 'api');
    const read = (...segments: string[]): string => fs.readFileSync(path.join(api, ...segments), 'utf8');
    const operations = /['"`](?:dictionary|analysis|resource|transcript|memory|measure)\.[a-z-]+['"`]/;
    const translator = 'application/services/workshop/WorkshopNativeToolCallTranslator.ts';

    // The seam's own modules know no feature at all: no Workshop word, no operation name, no application import.
    for (const segments of [['orchestration', 'AgentNativeToolCalls.ts'], ['providers', 'OpenRouterToolCalls.ts']]) {
      const source = read(...segments);
      expect([segments.join('/'), /workshop/i.test(source), operations.test(source)]).toEqual([segments.join('/'), false, false]);
      expect(moduleImports(segments.join('/'), source).map(({ module }) => module).filter((module) => module.startsWith('@/application')))
        .toEqual([]);
      // A call's arguments are never parsed below the capability.
      expect(source).not.toMatch(/JSON\.parse/);
    }

    // The engine hands native calls to the seam and never reads one itself: no operation, no translator, no Workshop service.
    const engine = read('orchestration', 'AgentRunEngine.ts');
    expect(/adaptNativeToolCalls\(/.test(engine)).toBe(true);
    expect(operations.test(engine)).toBe(false);
    expect(/\.translateNativeToolCalls\(|NativeToolCallTranslator|\.arguments\b/.test(engine)).toBe(false);
    // A correction's words may be awaited, and the engine still names no feature (ADR 2026-12-04 D9).
    expect(/trailer|repair|helper/i.test(engine)).toBe(false);
    const belowTheCapability = [...collectSourceFiles(path.join(api, 'orchestration')), ...collectSourceFiles(path.join(api, 'providers'))];
    expect(belowTheCapability.flatMap((file) => moduleImports(file, fs.readFileSync(file, 'utf8'))
      .filter(({ module }) => module.startsWith('@/application/services/workshop') || module.includes('NativeToolCallTranslator'))
      .map(({ module }) => `${path.relative(SRC_ROOT, file)} -> ${module}`))).toEqual([]);

    // The translator only writes XML: it imports the closed operation list and nothing that could run a request.
    const translatorSource = fs.readFileSync(path.join(SRC_ROOT, translator), 'utf8');
    expect(moduleImports(translator, translatorSource).map(({ module }) => module)).toEqual(['@shared/types/workshopCapabilities']);
    expect(translatorSource.split('\n').length).toBeLessThanOrEqual(500);
    // And one owner calls it: the persona capability, whose codec then validates what it wrote.
    const importers = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => moduleImports(file, fs.readFileSync(file, 'utf8')).some(({ module }) => module.endsWith('WorkshopNativeToolCallTranslator')))
      .map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'));
    expect(importers).toEqual(['application/services/workshop/WorkshopPersonaCapability.ts']);
  });

  it('keeps the image content seam feature-neutral, and every persona run carries the admitted choice that holds it (ADR 2026-12-09 D7)', () => {
    const api = path.join(SRC_ROOT, 'infrastructure', 'api');
    const read = (...segments: string[]): string => fs.readFileSync(path.join(api, ...segments), 'utf8');
    // The engine, its sum and the wire builder name no feature and read no marker.
    for (const segments of [['orchestration', 'AgentRunEngine.ts'], ['orchestration', 'AgentUserContent.ts'], ['providers', 'OpenRouterUserContentBlocks.ts']]) {
      const source = read(...segments);
      expect([segments.join('/'), /workshop-image|WorkshopImage|thread-artifact/.test(source)]).toEqual([segments.join('/'), false]);
      expect(moduleImports(segments.join('/'), source).map(({ module }) => module).filter((module) => module.startsWith('@/application')))
        .toEqual([]);
    }
    expect(read('orchestration', 'AgentRunEngine.ts')).toMatch(/userContent: options\.userContent/);
    // Every call that runs a persona's conversation spreads the admitted choice, which carries the resolver.
    const callers = ['application/handlers/domain/workshop/WorkshopRoomHandler.ts', 'application/services/workshop/RunWorkshopToolSidePass.ts'];
    const calls = callers.flatMap((file) => {
      const source = fs.readFileSync(path.join(SRC_ROOT, file), 'utf8');
      return [...source.matchAll(/assistantToolService\.(startWorkshopPersonaConversation|startWorkshopGuestConversation|continueConversation)\(/g)]
        .map((match) => ({ file, method: match[1], spreadsChoice: /\.\.\.choice\b/.test(source.slice(match.index, source.indexOf(');', match.index))) }));
    });
    expect(calls.length).toBe(5);
    expect(calls.filter((call) => !call.spreadsChoice)).toEqual([]);
    expect(fs.readFileSync(path.join(SRC_ROOT, 'application/services/workshop/WorkshopEffectiveModel.ts'), 'utf8'))
      .toMatch(/userContent && \{ userContent: userContent\(model\) \}/);
  });

  it('keeps the helper agent apart: it imports no Workshop, Lightbox or Draft Edit module, and only the composition root builds it (ADR 2026-11-05 D2, D4)', () => {
    const helper = path.join(SRC_ROOT, 'infrastructure', 'api', 'services', 'helper');
    const files = collectSourceFiles(helper);
    expect(files.map((file) => path.relative(SRC_ROOT, file).split(path.sep).join('/'))).toEqual(expect.arrayContaining([
      'infrastructure/api/services/helper/HelperAgentService.ts',
      'infrastructure/api/services/helper/HelperTaskPolicies.ts',
      'infrastructure/api/services/helper/tasks/MemoryDraftTask.ts'
    ]));
    expect(files.filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)).toEqual([]);
    const imports = files.flatMap((file) => moduleImports(file, fs.readFileSync(file, 'utf8'))
      .map(({ module }) => ({ file: path.relative(SRC_ROOT, file), module })));
    // The helper writes nothing and knows no feature: tasks receive plain data.
    const feature = /workshop|lightbox|draftEdit|craftFlags|proofread|presentation|application\//i;
    expect(imports.filter(({ module }) => feature.test(module)).map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    // What it may read: its own modules, the shared parser, the run engine's contracts, prompts, budgets and shared types.
    const allowed = [
      '@services/helper/', '@parsers/', '@orchestration/AIResourceManager', '@orchestration/AgentRunPolicies',
      '@orchestration/AgentRunContracts', '@orchestration/ReasoningCatalog', '@orchestration/ReasoningRequest',
      '@/tools/shared/prompts', '@/platform', '@/utils/untilAborted', '@messages',
      // What a call would cost and did cost, for a caller that shows it (ADR 2026-12-29 D5a).
      '@orchestration/ExecutionCharges', '@orchestration/RequestContextPreflight', '@shared/utils/inferenceCharges',
      '@shared/constants/promptBudgets', '@shared/types/projectMemory',
      '@shared/types/context', '@shared/types/projectFolders'
    ];
    expect(imports.filter(({ module }) => !allowed.some((prefix) => module.startsWith(prefix)))
      .map(({ file, module }) => `${file} -> ${module}`)).toEqual([]);
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => /\bnew\s+HelperAgentService\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file))
      .filter((file) => !file.startsWith('__tests__'));
    expect(constructions).toEqual([]);
    // Its engine is the manager's own `helper` scope's.
    expect(fs.readFileSync(path.join(SRC_ROOT, 'infrastructure/api/orchestration/AIResourceManager.ts'), 'utf8'))
      .toMatch(/this\.createResourceBundle\(apiKey!, 'helper', helperModel\)/);
    expect(fs.readFileSync(path.join(helper, 'HelperAgentService.ts'), 'utf8')).toMatch(/getEngine\('helper'\)/);
  });

  it('keeps the tolerant reader to model replies: saved boards and the Workshop keep their strict readers (Lightbox Slice 4K)', () => {
    const files = collectSourceFiles(SRC_ROOT);
    const importersOf = (module: string) => files
      .filter((file) => moduleImports(file, fs.readFileSync(file, 'utf8')).some((entry) => entry.module === module))
      .map((file) => path.relative(SRC_ROOT, file))
      .sort();
    const codecs = [
      'infrastructure/lightbox/LightboxCraftCodec.ts',
      'infrastructure/lightbox/LightboxGravityCodec.ts',
      'infrastructure/lightbox/LightboxOpinionCodec.ts',
      'infrastructure/lightbox/LightboxPlotCodec.ts',
      'infrastructure/lightbox/LightboxReadingCodec.ts',
      'infrastructure/lightbox/LightboxSteeringCodec.ts',
      'infrastructure/lightbox/LightboxStoryCodec.ts'
    ];
    // `replyObject` ignores a field the format does not define; only the model-reply codecs read through it.
    const readers = importersOf('@/infrastructure/lightbox/LightboxReadingFields')
      .filter((file) => /\breplyObject\b/.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')));
    expect(readers).toEqual(codecs);
    // The block table and its repair: the same codecs, and the frame that moves a member back.
    expect(importersOf('@/infrastructure/lightbox/LightboxBlockFormat'))
      .toEqual([...codecs, 'infrastructure/lightbox/LightboxReadingFrame.ts'].sort());
    // A saved board is our own format: its schema refuses a field it does not read, and the Workshop's codecs stay exact.
    expect(fs.readFileSync(path.join(SRC_ROOT, 'infrastructure', 'storage', 'LightboxBoardSchema.ts'), 'utf8')).toMatch(/'unknown-field'/);
    expect(fs.readFileSync(path.join(SRC_ROOT, 'application', 'services', 'workshop', 'persistedValidation.ts'), 'utf8'))
      .toMatch(/contains unknown field/);
  });

  it('lists every Lightbox module, each under 500 lines (ADR 2026-10-19 D13)', () => {
    const onDisk = LIGHTBOX_FEATURE_DIRECTORIES.flatMap((directory) =>
      collectSourceFiles(path.join(SRC_ROOT, directory)).map((file) => path.relative(SRC_ROOT, file))
    );
    const listed = new Set<string>(LIGHTBOX_MODULES);
    expect(onDisk.filter((file) => !listed.has(file))).toEqual([]);

    const oversized = LIGHTBOX_MODULES
      .map((file) => ({ file, lines: fs.readFileSync(path.join(SRC_ROOT, file), 'utf8').split('\n').length }))
      .filter(({ lines }) => lines >= 500);
    expect(oversized).toEqual([]);
  });

  it('constructs the Lightbox service only at the composition root, and its handler only in MessageHandler', () => {
    const constructions = (pattern: RegExp) => collectSourceFiles(SRC_ROOT)
      .filter((file) => pattern.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(constructions(/\bnew\s+LightboxService\s*\(/)).toEqual([]);
    expect(constructions(/\bnew\s+LightboxReadingRunner\s*\(/)).toEqual([]);
    expect(constructions(/\bnew\s+LightboxContextShelf\s*\(/)).toEqual([]);
    // Slice 4B: the writer's baseline holds one cache; only the composition root builds it.
    expect(constructions(/\bnew\s+LightboxWriterBaseline\s*\(/)).toEqual([]);
    // Slice 5A: one store owns the boards folder's queue and the reload pointer.
    expect(constructions(/\bnew\s+LightboxBoardStore\s*\(/)).toEqual([]);
    // Slice 5A: one library hears every board and restores once per session.
    expect(constructions(/\bnew\s+LightboxBoardLibrary\s*\(/)).toEqual([]);
    // Slice 5A.1: the library's edits and the store's rewrites are their owners' own.
    expect(constructions(/\bnew\s+LightboxBoardEdits\s*\(/)).toEqual(['application/services/lightbox/LightboxBoardLibrary.ts']);
    expect(constructions(/\bnew\s+LightboxBoardRewrites\s*\(/)).toEqual(['infrastructure/storage/LightboxBoardStore.ts']);
    // PR #164 F-01: one store's claims settle its folder; nothing else takes or puts back a claim.
    expect(constructions(/\bnew\s+LightboxBoardClaims\s*\(/)).toEqual(['infrastructure/storage/LightboxBoardStore.ts']);
    expect(constructions(/\bnew\s+LightboxHandler\s*\(/)).toEqual([MESSAGE_HANDLER_OWNER]);
    expect(constructions(/\bnew\s+LightboxReadingHandler\s*\(/)).toEqual([MESSAGE_HANDLER_OWNER]);
    expect(constructions(/\bnew\s+LightboxPassageHandler\s*\(/)).toEqual([MESSAGE_HANDLER_OWNER]);
    expect(constructions(/\bnew\s+LightboxBoardsHandler\s*\(/)).toEqual([MESSAGE_HANDLER_OWNER]);
  });

  it('reads the Lightbox on its own model scope, whose engine only the AI resource manager builds (Slice 4L)', () => {
    const read = (file: string) => fs.readFileSync(path.join(SRC_ROOT, file), 'utf8');
    const constructions = (pattern: RegExp) => collectSourceFiles(SRC_ROOT)
      .filter((file) => pattern.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    // Every scope's engine and client, the Lightbox's included, come from the one manager;
    // core never builds the manager: the composition root does (the app's own witness pins it).
    expect(constructions(/\bnew\s+AgentRunEngine\s*\(/)).toEqual(['infrastructure/api/orchestration/AIResourceManager.ts']);
    expect(constructions(/\bnew\s+OpenRouterClient\s*\(/)).toEqual(['infrastructure/api/orchestration/AIResourceManager.ts']);
    expect(constructions(/\bnew\s+AIResourceManager\s*\(/)).toEqual([]);
    // A voice model answers with sound, not chat (ADR 2026-12-29 D2): one client of its own, built at the root,
    // and one route per view, built where the measures it reads are.
    for (const owned of ['OpenRouterSpeechClient', 'SpeechCatalog', 'ReadAloudService', 'ReadAloudAudioStore', 'ReadAloudChoices']) {
      expect(constructions(new RegExp(`\\bnew\\s+${owned}\\s*\\(`))).toEqual([]);
    }
    expect(constructions(/\bnew\s+ReadAloudRoute\s*\(/)).toEqual(['application/handlers/domain/CadenceRoute.ts']);
    expect(read('infrastructure/api/orchestration/AIResourceManager.ts'))
      .toMatch(/this\.createResourceBundle\(apiKey!, 'lightbox', lightboxModel\)/);
    // No Lightbox module asks for the assistant scope's engine or model, so no Lightbox
    // pick or run can move the Workshop's; the runner's engine surface names only its own.
    const assistantScope = /\b(?:getEngine|getResolvedModel)\(\s*['"]assistant['"]/;
    expect(LIGHTBOX_MODULES.filter((file) => assistantScope.test(read(file)))).toEqual([]);
    const contracts = read('infrastructure/lightbox/LightboxReadingRunContracts.ts');
    expect(contracts).toMatch(/getEngine\(scope: 'lightbox'\)/);
    expect(contracts).toMatch(/getResolvedModel\(scope: 'lightbox'\)/);
    expect(read('presentation/webview/LightboxApp.tsx')).toMatch(/modelScope="lightbox"/);
  });

  it('keeps Lightbox controllers off the transport, and the Lightbox off the Workshop routes', () => {
    const transportReference = /(?:useVSCodeApi|MessageType|postMessage)/;
    expect(LIGHTBOX_TRANSPORT_FREE_MODULES
      .filter((file) => transportReference.test(fs.readFileSync(path.join(SRC_ROOT, file), 'utf8'))))
      .toEqual([]);
    // D10: the Lightbox's source is its own, never the Workshop's excerpt; it
    // names no Workshop route. (Slice 4's tile bounds, a shared contract
    // constant, are not a route.)
    const workshopRoutes = new Set(Object.keys(MessageType).filter((name) => name.startsWith('WORKSHOP_')));
    expect(LIGHTBOX_MODULES
      .filter((file) => [...fs.readFileSync(path.join(SRC_ROOT, file), 'utf8').matchAll(/\bWORKSHOP_[A-Z_]+\b/g)]
        .some(([name]) => workshopRoutes.has(name))))
      .toEqual([]);
    expect(workshopRoutes.has('WORKSHOP_STAGE_LIGHTBOX_TILE')).toBe(true);
  });

  it('keeps every Lightbox route with its one owner, and every Lightbox message type placed (2026-10-20)', () => {
    const registration = /router\.register\(\s*MessageType\.(LIGHTBOX_[A-Z0-9_]+)\b/g;
    const actual = collectSourceFiles(SRC_ROOT)
      .flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(registration)]
        .map((match) => `${match[1]} ${path.relative(SRC_ROOT, file)}`))
      .filter((pair) => !pair.includes('__tests__'))
      .sort();
    const expected = LIGHTBOX_ROUTE_OWNERS
      .flatMap(({ owner, messageTypes }) => messageTypes.map((messageType) => `${messageType} ${owner}`))
      .sort();
    expect(actual).toEqual(expected);

    const inbound: string[] = LIGHTBOX_ROUTE_OWNERS.flatMap(({ messageTypes }) => [...messageTypes]);
    const placed = [...inbound, ...LIGHTBOX_OUTBOUND_MESSAGE_TYPES];
    expect(placed.filter((name, index) => placed.indexOf(name) !== index)).toEqual([]);
    expect(placed.sort()).toEqual(Object.keys(MessageType).filter((name) => name.startsWith('LIGHTBOX_')).sort());
  });

  it('keeps the shared project picker presentation-only: no transport, no route, no feature imports (2026-10-20)', () => {
    for (const { file: relative, imports: allowed } of SHARED_PROJECT_PICKER_MODULES) {
      const file = path.join(SRC_ROOT, relative);
      const source = fs.readFileSync(file, 'utf8');
      expect({ relative, transport: /useVSCodeApi|MessageType|postMessage|acquireVsCodeApi/.test(source) })
        .toEqual({ relative, transport: false });
      expect({ relative, routes: source.match(/\b(WORKSHOP|LIGHTBOX)_[A-Z_]+\b/g) ?? [] }).toEqual({ relative, routes: [] });
      expect(moduleImports(file, source).map(({ module }) => module).sort()).toEqual([...allowed].sort());
    }
  });

  it('Workshop presentation controllers receive host effects instead of owning transport', () => {
    const transportReference = /(?:useVSCodeApi|MessageType|postMessage)/;
    const offenders = collectSourceFiles(WORKSHOP_PRESENTATION_CONTROLLERS)
      .filter((file) => transportReference.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('Workshop standing removal has one generic presentation owner', () => {
    const featureOffenders = WORKSHOP_FEATURE_HOOKS
      .filter((file) => /WORKSHOP_REMOVE_STANDING_WIDGET/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    const standingOwner = fs.readFileSync(WORKSHOP_STANDING_DIRECTIVE_HOOK, 'utf8');

    expect(featureOffenders).toEqual([]);
    expect(standingOwner).toMatch(/WORKSHOP_REMOVE_STANDING_WIDGET/);
    expect(standingOwner).toMatch(/requestToken/);
    expect(standingOwner).toMatch(/workshopWidgetLabel/);
  });

  it('Workshop standing mechanics dispatch through one closed feature registry', () => {
    const genericOffenders = WORKSHOP_GENERIC_STANDING_MECHANICS
      .filter((file) => importsFeature(fs.readFileSync(file, 'utf8'), LEXICAL_FEATURE_REFERENCE))
      .map((file) => path.relative(SRC_ROOT, file));
    const operations = fs.readFileSync(WORKSHOP_STANDING_DIRECTIVE_OPERATIONS, 'utf8');

    expect(genericOffenders).toEqual([]);
    expect(operations).toMatch(/Record<WorkshopStandingDirectiveFamily/);
    expect(operations).toMatch(
      /'lexical-gravity': LEXICAL_GRAVITY_STANDING_DIRECTIVE_OPERATIONS/
    );
    expect(operations).toMatch(/'prose-controller': proseControllerEntry/);
  });

  it('Workshop generic family surfaces carry no feature-owned writer-facing copy', () => {
    const offenders = WORKSHOP_GENERIC_FEATURE_COPY_SURFACES
      .filter((file) => /\b(?:Gesture Playground|Lexical Gravity)\b/.test(
        fs.readFileSync(file, 'utf8')
      ))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('Workshop handlers cannot bypass the session aggregate through internal collaborators', () => {
    const existingLedgerFiles = [
      path.join(
        SRC_ROOT,
        'application',
        'services',
        'workshop',
        'widgets',
        'WorkshopWidgetConfigLedger.ts'
      ),
      path.join(
        SRC_ROOT,
        'application',
        'services',
        'workshop',
        'directives',
        'WorkshopStandingDirectiveLedger.ts'
      )
    ];
    const collaboratorNames = [
      ...existingLedgerFiles,
      ...collectSourceFiles(WORKSHOP_SESSION_COLLABORATOR_ROOT)
    ].flatMap((file) => {
      const className = path.basename(file, '.ts');
      return new RegExp(`export class ${className}\\b`).test(fs.readFileSync(file, 'utf8'))
        ? [className]
        : [];
    });
    const internalSessionCollaborator = new RegExp(
      `(?:${collaboratorNames.join('|')})`
    );
    const offenders = collectSourceFiles(WORKSHOP_HANDLER_ROOT)
      .filter((file) => internalSessionCollaborator.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(collaboratorNames).toEqual(expect.arrayContaining([
      'WorkshopWidgetConfigLedger',
      'WorkshopStandingDirectiveLedger',
      'WorkshopTodoLedger',
      'WorkshopTurnLedger',
      'WorkshopPassageScope',
      'WorkshopParticipantRoster'
    ]));
    expect(offenders).toEqual([]);
  });

  it('Workshop aggregate hydration prepares every collaborator before the install barrier', () => {
    const sessionSource = fs.readFileSync(
      path.join(
        SRC_ROOT,
        'application',
        'services',
        'workshop',
        'WorkshopSessionService.ts'
      ),
      'utf8'
    );
    const hydrationStart = sessionSource.indexOf('  hydrateCommittedState(');
    const hydrationEnd = sessionSource.indexOf('\n  getSnapshot()', hydrationStart);
    const hydrationBody = sessionSource.slice(hydrationStart, hydrationEnd);
    const prepareCalls = [
      ...hydrationBody.matchAll(/this\.([A-Za-z][A-Za-z0-9]*)\.prepareState\(/g)
    ];
    const installCalls = [
      ...hydrationBody.matchAll(/this\.([A-Za-z][A-Za-z0-9]*)\.installPreparedState\(/g)
    ];
    const prepareOffsets = prepareCalls.map((match) => match.index);
    const installOffsets = installCalls.map((match) => match.index);
    const firstLiveFieldInstall = hydrationBody.search(/\n\s*this\.[A-Za-z][A-Za-z0-9]*\s*=/);

    expect(hydrationStart).toBeGreaterThanOrEqual(0);
    expect(hydrationEnd).toBeGreaterThan(hydrationStart);
    expect(prepareOffsets.length).toBeGreaterThan(0);
    expect(installOffsets.length).toBeGreaterThan(0);
    expect(installCalls.map((match) => match[1]).sort())
      .toEqual(prepareCalls.map((match) => match[1]).sort());
    expect(firstLiveFieldInstall).toBeGreaterThanOrEqual(0);
    expect(prepareOffsets.every((offset) => offset < firstLiveFieldInstall)).toBe(true);
    expect(installOffsets.every((offset) => offset > firstLiveFieldInstall)).toBe(true);
  });

  it('Workshop source, test, and architecture docs agree on normalized ownership', () => {
    const workshopMessageRoot = path.join(SRC_ROOT, 'shared', 'types', 'messages', 'workshop');
    const messageModules = fs.readdirSync(workshopMessageRoot)
      .filter((file) => file.endsWith('.ts'))
      .sort();
    const ownedTests = [
      'application/services/workshop/RunWorkshopToolSidePass.integration.test.ts',
      'application/services/workshop/WorkshopPromptBuilder.threadArtifactFrame.test.ts'
    ];
    const retiredTests = [
      'application/handlers/domain/WorkshopToolSidePass.integration.test.ts',
      'application/services/workshop/WorkshopWidgetFrames.test.ts'
    ];
    const testRoot = path.join(SRC_ROOT, '__tests__');
    const documents = [
      {
        name: '.ai/central-agent-setup.md',
        anchor: '└── workshop/        # Workshop contracts behind one subdomain barrel',
        treeAnchor: '└── workshop/        # Workshop contracts behind one subdomain barrel',
        text: fs.readFileSync(
          path.join(REPOSITORY_ROOT, '.ai', 'central-agent-setup.md'),
          'utf8'
        )
      },
      {
        name: 'docs/ARCHITECTURE.md',
        anchor: 'Contracts mirror those owners under',
        treeAnchor: 'workshop/\n├── index.ts',
        text: fs.readFileSync(
          path.join(REPOSITORY_ROOT, 'docs', 'ARCHITECTURE.md'),
          'utf8'
        )
      }
    ];

    expect(messageModules).toEqual([
      'bookmarkBrowser.ts',
      'bookmarks.ts',
      'categorySearch.ts',
      'context.ts',
      'creativeVariations.ts',
      'draftEditRun.ts',
      'editOffers.ts',
      'fileEdits.ts',
      'findInChat.ts',
      'gesturePlayground.ts',
      'highlights.ts',
      'images.ts',
      'index.ts',
      'lexicalGravity.ts',
      'lightboxTiles.ts',
      'locationsProposal.ts',
      'memoryDraft.ts',
      'participants.ts',
      'passageSearch.ts',
      'pastedText.ts',
      'pinnedContext.ts',
      'projectMemory.ts',
      'projectMemoryManager.ts',
      'reactionBrowser.ts',
      'reactions.ts',
      'readAloud.ts',
      'reportBatch.ts',
      'reportBrowser.ts',
      'savedSessionOpen.ts',
      'searched.ts',
      'seedDelivery.ts',
      'selectedText.ts',
      'session.ts',
      'sessionDescription.ts',
      'sessionDraft.ts',
      'sessionFileSync.ts',
      'sessionRecovery.ts',
      'settings.ts',
      'showVsTell.ts',
      'standingDirectives.ts',
      'todoBrowser.ts',
      'todoStatus.ts',
      'trailerWarning.ts',
      'widgets.ts'
    ]);
    expect(ownedTests.filter((file) => !fs.existsSync(path.join(testRoot, file)))).toEqual([]);
    expect(retiredTests.filter((file) => fs.existsSync(path.join(testRoot, file)))).toEqual([]);
    const missingDocReferences = documents.flatMap(({ name, text }) => [
      'handlers/domain/workshop/',
      'shared/types/messages/workshop/',
      'useWorkshopRoom',
      'useWorkshopSessions'
    ].filter((reference) => !text.includes(reference))
      .map((reference) => `${name}: ${reference}`));
    const documentedMessageModules = documents.map(({ name, anchor, treeAnchor, text }) => {
      const anchorIndex = text.indexOf(anchor);
      const treeStart = anchorIndex >= 0 ? text.indexOf(treeAnchor, anchorIndex) : -1;
      const fenceEnd = treeStart >= 0 ? text.indexOf('```', treeStart) : -1;
      const workshopTree = treeStart >= 0 && fenceEnd > treeStart
        ? text.slice(treeStart, fenceEnd)
        : '';
      return {
        name,
        modules: [...workshopTree.matchAll(
          /^[│ ]*[├└]──\s+([A-Za-z][A-Za-z0-9]*\.ts)\b/gm
        )].map((match) => match[1]).sort()
      };
    });

    expect({ missingDocReferences, documentedMessageModules }).toEqual({
      missingDocReferences: [],
      documentedMessageModules: documents.map(({ name }) => ({
        name,
        modules: messageModules
      }))
    });
  });

  it('keeps the accepted Workshop legacy ownership exceptions exact during migration', () => {
    const missingFiles = WORKSHOP_LEGACY_OWNERSHIP_EXCEPTIONS
      .map(({ phase, file }) => ({ phase, file, fullPath: path.join(SRC_ROOT, file) }))
      .filter(({ fullPath }) => !fs.existsSync(fullPath))
      .map(({ phase, file }) => `P${phase}:${file}`);

    expect({ missingLegacyExceptionFiles: missingFiles }).toEqual({
      missingLegacyExceptionFiles: []
    });

    const observed = WORKSHOP_LEGACY_OWNERSHIP_EXCEPTIONS
      .filter(({ file, marker }) => {
        const fullPath = path.join(SRC_ROOT, file);
        return fs.existsSync(fullPath) && marker.test(fs.readFileSync(fullPath, 'utf8'));
      })
      .map(({ phase, file }) => `P${phase}:${file}`);

    expect(observed).toEqual([]);
  });
});

describe('the shared claimed-file primitive (Workshop Project Memory, Slice 1)', () => {
  it('keeps StoredFileClaims and StoredFileRewrite neutral: they import no Lightbox or project memory module', () => {
    const modules = ['infrastructure/storage/StoredFileClaims.ts', 'infrastructure/storage/StoredFileRewrite.ts'];
    const imports = (file: string) => [...fs.readFileSync(path.join(SRC_ROOT, file), 'utf8')
      .matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gms)].map((match) => match[1]);
    const feature = /(?:^|\/)(?:Lightbox|lightbox|ProjectMemory|projectMemory|WorkshopPinnedContext|workshopPinnedContext)[^/]*$|\/lightbox\//;
    expect(modules.flatMap((file) => imports(file).filter((specifier) => feature.test(specifier)).map((specifier) => `${file} → ${specifier}`)))
      .toEqual([]);
    // Each still imports something, so the scan reads what it means to.
    expect(modules.every((file) => imports(file).length > 0)).toBe(true);
    // Both stores reach the primitive; no other module builds its claims.
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => /\bnew\s+StoredFileClaims\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(constructions).toEqual(['infrastructure/storage/ProjectMemoryStore.ts', 'infrastructure/storage/WorkshopPinnedContextStore.ts']);
  });
});

describe('Workshop Pinned Context storage (Slice 1; ADR 2026-11-04 D5)', () => {
  const STORAGE = 'infrastructure/storage';

  it('keeps the store, its contracts, its lock and its codec in infrastructure/storage, the only modules of their names', () => {
    const named = collectSourceFiles(SRC_ROOT)
      .map((file) => path.relative(SRC_ROOT, file))
      .filter((file) => !file.startsWith('__tests__/') && /(?:^|\/)WorkshopPinnedContext(?:Store|StoreContracts|Lock|Codec)\.ts$/.test(file))
      .sort();
    expect(named).toEqual([
      `${STORAGE}/WorkshopPinnedContextCodec.ts`,
      `${STORAGE}/WorkshopPinnedContextLock.ts`,
      `${STORAGE}/WorkshopPinnedContextStore.ts`,
      `${STORAGE}/WorkshopPinnedContextStoreContracts.ts`
    ]);
  });

  it('builds the list\'s lock only inside the store (PR #204 F-01)', () => {
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => /\bnew\s+WorkshopPinnedContextLock\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(constructions).toEqual([`${STORAGE}/WorkshopPinnedContextStore.ts`]);
  });

  it('keeps the codec pure: it imports only the shared list shapes', () => {
    const source = fs.readFileSync(path.join(SRC_ROOT, STORAGE, 'WorkshopPinnedContextCodec.ts'), 'utf8');
    const specifiers = [...source.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gms)].map((match) => match[1]);
    expect(specifiers).toEqual(['@shared/types/workshopPinnedContext']);
  });

  it('lets no handler import the store, its contracts or its lock', () => {
    const offenders = collectSourceFiles(HANDLERS_ROOT)
      .filter((file) => /['"][^'"]*\/WorkshopPinnedContext(?:Store|StoreContracts|Lock)['"]/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(offenders).toEqual([]);
  });
  it('builds the store, the library and the seed only at the composition root (Slice 2b; ADR 2026-11-04 D5, D9)', () => {
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /\bnew\s+WorkshopPinnedContext(?:Store|Library|RoomSeed)\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(constructions).toEqual([]);
    const extension = fs.readFileSync(path.resolve(SRC_ROOT, '../../../apps/vscode-extension/src/extension.ts'), 'utf8');
    expect(extension.match(/\bnew\s+WorkshopPinnedContextStore\s*\(/g)).toHaveLength(1);
    expect(extension.match(/\bnew\s+WorkshopPinnedContextLibrary\s*\(/g)).toHaveLength(1);
    expect(extension.match(/\bnew\s+WorkshopPinnedContextRoomSeed\s*\(/g)).toHaveLength(1);
    // Its owed writes drain before deactivation resolves (PR #183 F-03).
    expect(extension).toMatch(/pinnedContext:\s*workshopPinnedContextStoreForShutdown/);
  });

  it('lets no handler import the library or the seed; CoreServices names pinned context through its ports, as a type only (Slices 2b, 3)', () => {
    const CONTRACTS = path.join(HANDLERS_ROOT, 'MessageHandlerContracts.ts');
    const offenders = collectSourceFiles(HANDLERS_ROOT)
      .filter((file) => file !== CONTRACTS)
      .filter((file) => /['"][^'"]*\/WorkshopPinnedContext(?:Library|RoomSeed|FileReader)['"]/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(offenders).toEqual([]);
    const contracts = fs.readFileSync(CONTRACTS, 'utf8');
    expect(moduleImports(CONTRACTS, contracts)
      .filter(({ module }) => /\/pinnedContext\//.test(module))).toEqual([{ module: expect.stringMatching(/WorkshopPinnedContextPorts$/), typeOnly: true }]);
  });

  it('keeps the Pinned context tab presentational: its panel and pin picker post nothing (Slice 3; ADR 2026-11-04 D9)', () => {
    const SETTINGS = path.join(SRC_ROOT, 'presentation/webview/components/workshop/settings');
    const offenders = ['WorkshopPinnedContextSettingsPanel.tsx', 'WorkshopPinnedContextPicker.tsx']
      .map((file) => path.join(SETTINGS, file))
      .filter((file) => /\b(?:postMessage|useVSCodeApi|MessageType|acquireVsCodeApi)\b/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(offenders).toEqual([]);
  });

  it('keeps the context sheet\'s pin marks derived: the panel posts nothing, and the session shape names no pinned mark (Slice 4; ADR 2026-11-04 D4)', () => {
    const panel = fs.readFileSync(path.join(SRC_ROOT, 'presentation/webview/components/workshop/ContextPanel.tsx'), 'utf8');
    expect(panel).not.toMatch(/\b(?:postMessage|useVSCodeApi|MessageType|acquireVsCodeApi)\b/);
    const sessionShape = fs.readFileSync(path.join(SRC_ROOT, 'application/services/workshop/WorkshopSessionStateV1.ts'), 'utf8');
    expect(sessionShape).not.toMatch(/\bpinned\b|PinnedContext/);
  });

  it('routes the tab only through its one handler, composed once (Slice 3)', () => {
    const constructions = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .filter((file) => /\bnew\s+WorkshopPinnedContextHandler\s*\(/.test(fs.readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));
    expect(constructions).toEqual([WORKSHOP_SLICE_COMPOSITION_OWNER]);
  });

  it('keeps pinnedContext/ modules under 500 lines', () => {
    const folder = path.join(SRC_ROOT, 'application/services/workshop/pinnedContext');
    expect(collectSourceFiles(folder)
      .filter((file) => fs.readFileSync(file, 'utf8').split('\n').length > 500)
      .map((file) => path.relative(SRC_ROOT, file))).toEqual([]);
  });
});

describe('Workshop named-session storage (ADR 2026-11-19 D6a, D6e)', () => {
  it('replaces and removes named session files only under the named-session lock', () => {
    const STORAGE = 'infrastructure/storage';
    const STORE = `${STORAGE}/WorkshopSessionStore.ts`;
    const LOCK = `${STORAGE}/WorkshopNamedSessionLock.ts`;
    const RECOVERY = `${STORAGE}/WorkshopNamedSessionRecovery.ts`;
    const coreFiles = collectSourceFiles(SRC_ROOT)
      .filter((file) => !file.includes(`${path.sep}__tests__${path.sep}`))
      .map((file) => ({ file: path.relative(SRC_ROOT, file).split(path.sep).join('/'), source: fs.readFileSync(file, 'utf8') }));
    const RENAME_OR_DELETE = /\bfileSystem\??\.(?:rename|delete)\s*\(/;

    // Who may rename or delete through the FileSystem port at all: storage modules only, by name.
    // A new one is added here on purpose, and is checked below against the sessions folder.
    expect(coreFiles.filter(({ source }) => RENAME_OR_DELETE.test(source)).map(({ file }) => file).sort()).toEqual([
      `${STORAGE}/DictionaryHistoryStore.ts`,
      `${STORAGE}/LexicalGravityLensRepository.ts`,
      `${STORAGE}/LightboxBoardNewFile.ts`,
      `${STORAGE}/ProjectMemoryStore.ts`,
      `${STORAGE}/RejectedModelResponseRecoveryStore.ts`,
      `${STORAGE}/StoredFileClaims.ts`,
      `${STORAGE}/StoredFileRewrite.ts`,
      // Image files beside the sessions (ADR 2026-12-09 D5): created once, never rewritten, never session files.
      // Its folder comes from the store's `imageAssetsFolder`; it reaches no session module (checked below).
      `${STORAGE}/WorkshopImageAssetStore.ts`,
      LOCK,
      RECOVERY,
      `${STORAGE}/WorkshopPinnedContextLock.ts`,
      `${STORAGE}/WorkshopPinnedContextStore.ts`,
      STORE,
      `${STORAGE}/writeNumberedFile.ts`
    ].sort());

    // Only the store builds the sessions folder's path (user-facing sentences that mention it are not paths).
    const SESSIONS_FOLDER = /['"`]prose-minion['"`]\s*,\s*['"`]sessions['"`]|['"`][^'"`\s]*prose-minion\/sessions\/?['"`]/;
    expect(coreFiles.filter(({ source }) => SESSIONS_FOLDER.test(source)).map(({ file }) => file)).toEqual([STORE]);

    // Of the modules that rename or delete, only the store and the lock family reach the sessions folder:
    // by being one, naming the folder, or importing the store or a named-session module.
    const reachesSessions = ({ file, source }: { file: string; source: string }) =>
      /(?:^|\/)(?:WorkshopSessionStore|WorkshopNamedSession\w*)\.ts$/.test(file)
      || SESSIONS_FOLDER.test(source) || moduleImports(file, source).some(({ module }) =>
        /(?:^|\/)(?:WorkshopSessionStore|WorkshopNamedSession\w*)$/.test(module));
    expect(coreFiles
      .filter((entry) => RENAME_OR_DELETE.test(entry.source) && reachesSessions(entry))
      .map(({ file }) => file).sort()).toEqual([LOCK, RECOVERY, STORE].sort());

    // Inside the store, which method each rename, delete and write call sits in.
    const store = coreFiles.find(({ file }) => file === STORE)!.source;
    const MEMBER = /^ {2}(?:(?:private|public|protected|static|readonly)\s+)*(?:async\s+)?([A-Za-z_$][\w$]*)\s*[(<]/;
    const callersOf = (call: RegExp): string[] => {
      let member = '';
      const found = new Set<string>();
      for (const line of store.split('\n')) {
        member = MEMBER.exec(line)?.[1] ?? member;
        if (call.test(line)) {
          found.add(member);
        }
      }
      return [...found].sort();
    };
    // The store can also remove a closed secondary's rolling checkpoint under its write claim.
    // Named session files are still replaced or removed only by the named-session lock.
    expect(callersOf(RENAME_OR_DELETE)).toEqual(['deleteSearchIndexIfPresent', 'deleteUnsavedRoom', 'writeJsonAtomically']);
    expect(callersOf(/this\.fileSystem\.delete\(paths\.currentPath\b/)).toEqual(['deleteUnsavedRoom']);
    expect(callersOf(/\bthis\.writeJsonAtomically\(/)).toEqual(['writeAtomically', 'writeSearchIndex']);
    expect(callersOf(/\bthis\.writeAtomically\(/)).toEqual(['writeSnapshotWithSearchIndex']);
    // A snapshot written over an existing file is only ever current.json; a named file is created, never overwritten.
    // This pins the flag at the call site; WorkshopSessionStore.test.ts ("never overwrites a file that took a named
    // checkpoint's name first") pins that the final rename honors it.
    const snapshotWrites = [...store.matchAll(/\bthis\.writeSnapshotWithSearchIndex\(([\s\S]*?)\);/g)].map((match) => match[1]);
    expect(snapshotWrites.length).toBeGreaterThan(0);
    expect(snapshotWrites.filter((args) => !/paths\.currentPath\b/.test(args) && !/,\s*false\s*$/.test(args.trim()))).toEqual([]);
    expect(store).toMatch(/\bthis\.named\.replace\(/);
    expect(store).toMatch(/\bthis\.named\.remove\(/);
  });

  it('keeps image files apart from session files: the asset store names only content-addressed files in its folder (ADR 2026-12-09 D5)', () => {
    const ASSETS = 'infrastructure/storage/WorkshopImageAssetStore.ts';
    const source = fs.readFileSync(path.join(SRC_ROOT, ASSETS), 'utf8');
    // Its folder is the session store's answer, through a port it defines; it imports no session module.
    expect(moduleImports(ASSETS, source).map(({ module }) => module)
      .filter((module) => /Workshop(?:Session|NamedSession)|services\/workshop\//.test(module))).toEqual([]);
    expect(source).not.toMatch(/['"`]sessions['"`]|\.json['"`]|\.lock['"`]/);
    // Every name it builds is `<asset>.<ext>`, `<asset>.thumb.webp` or a staging name, inside the folder, but for the
    // walk that checks no link stands between the workspace root and the folder (PR #449 P3-6): it joins only the
    // segments of `path.relative(root, directory)`, so it names the folder's own ancestors and never a file.
    expect([...source.matchAll(/path\.join\((.*)\);?$/gm)].map((match) => match[1].trim()).sort()).toEqual([
      'directory, `${asset}.${WORKSHOP_IMAGE_FORMAT_TABLE[format].extension}`',
      'directory, `${asset}.thumb.webp`',
      'directory, `.staging-${this.mintStagingId()}`',
      'current, segment'
    ].sort());
    expect(source).toMatch(/for \(const segment of path\.relative\(folder\.root, folder\.directory\)\.split\(path\.sep\)/);
  });
});
