/**
 * Workshop startup-notice contract — the version string the host compares
 * against the recorded dismissal, the GlobalStateStore key it lives under, and
 * the names of the screenshots the notice renders.
 *
 * The notice COPY lives with its modal in the webview (it is presentation
 * copy); only the version and the screenshot names cross the message boundary.
 * Revise the copy → bump the version → every machine sees the box once more.
 * That re-show is deliberate product behavior (Sprint 14 §5), not a bug.
 */

export const WORKSHOP_STARTUP_NOTICE_VERSION = 'v18';

export const WORKSHOP_STARTUP_NOTICE_DISMISSED_KEY =
  'proseMinion.workshopNotice.dismissedVersion';

/**
 * Folder under the extension's `assets/` holding the notice screenshots.
 * The webview cannot build `vscode-webview://` URIs itself, so the host
 * resolves one per name into `window.proseMinionAssets.noticeShots`.
 */
export const WORKSHOP_NOTICE_SHOT_DIR = 'workshop-notices';

/**
 * Screenshots the notice modal and the project-configuration guide render,
 * named after what they SHOW rather than when they were captured — re-shooting
 * a control means replacing one file, not editing three call sites. Each name
 * is `<name>.png` inside `assets/workshop-notices/`.
 */
export const WORKSHOP_NOTICE_SHOTS = [
  'header-cluster',
  'talking-to-rail',
  'composer-controls',
  'vscode-open-folder',
  'sidebar-settings-gear',
  'controller-behavior',
  'controller-about-you',
  'controller-advanced',
  'project-layout',
  'settings-resource-locations',
  'composer-cache-clock',
  'reply-cached-badge',
  'settings-cache-duration',
  'attach-menu',
  'message-attachment-slots',
  'context-intake-meter',
  'tools-craft-steering',
  'dictionary-topic-switch',
  'dictionary-topic-entry',
  'sessions-menu-export',
  'export-transcript-formats',
  'recall-card-and-reply',
  'show-vs-tell-continuum',
  'show-vs-tell-kept-variant',
  'dictionary-palette-switch',
  'dictionary-palette-entry',
  'lightbox-run-line',
  'lightbox-checked-evidence',
  'draft-edit-menu',
  'proofread-refactor-preview',
  'reply-edit-offers',
  'file-edit-card',
  'memory-suggested-card',
  'memory-sheet-draft',
  'pinned-context-tab',
  'context-pinned-pills',
  'bookmarks-screen',
  'reaction-palette',
  'selected-text-composer',
  'selected-text-sent',
  'multi-file-read-card',
  'rail-collapsed',
  'dictionary-history-search',
  'context-by-part',
  'earlier-turns-control',
  'bookmarks-earlier-in-thread',
  'composer-at-mention',
  'composer-at-mention-pill',
  'memory-suggest-notes',
  'help-read-card',
  'passage-search-scope',
  'passage-search-estimate',
  'workshop-passage-search-proposal',
  'workshop-passage-search-partial',
  'todo-status-receipt',
  'history-compare',
  'context-paths-review',
  'workshop-tabs-menu',
  'model-speed-reasoning',
  'model-pin-header',
  'reply-usage-breakdown',
  'composer-footer-stats',
  'highlights-apply',
  'highlights-chip',
  'workshop-category-search-request',
  'workshop-category-search-partial',
  'pasted-text-pill',
  'split-reply-reaction',
  'cadence-measured',
  'cadence-reading',
  'persona-measure-card',
  'session-save-summary',
  'saved-screen-todos',
  'saved-screen-reactions',
  'trailer-warning',
  'saved-session-link',
  'find-in-chat',
  'searched-well',
  'assistant-excerpt-source',
  'image-pills-staged',
  'image-sent-thumbnails',
  'theme-toggle-light',
  'theme-toggle-high-contrast',
  'next-prompt-ghost',
  'advanced-drawings-next-prompt',
  'drawing-in-reply',
  'session-file-changed',
  'saved-reports-list',
  'report-batch-card',
  'create-file-card',
  'create-file-created',
  'draft-edit-card',
  'draft-edit-result',
  'numbered-read-card',
  'category-search-sections',
  'context-rows',
  'assistant-whole-file-excerpt',
  'reports-tab-search',
  'reports-tab-text-hit',
  'tools-restraint-verbs',
  'restraint-volume-ladder',
  'verbs-parked-energy',
  'settings-max-tokens',
  'no-reply-at-limit',
  'reply-cost-own-key',
  'reply-cost-call-table',
  'launcher-unsaved-sessions',
  'tools-technical-descriptions'
] as const;

export type WorkshopNoticeShot = (typeof WORKSHOP_NOTICE_SHOTS)[number];
