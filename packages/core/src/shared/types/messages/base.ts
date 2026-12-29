/**
 * Base message types and enums
 * Foundational contracts for all messaging
 */

export enum MessageType {
  // Analysis tab messages
  ANALYZE_DIALOGUE = 'analyze_dialogue',
  ANALYZE_PROSE = 'analyze_prose',
  ANALYZE_WRITING_TOOLS = 'analyze_writing_tools',
  CADENCE_SCANSION_REPORT = 'cadence_scansion_report',
  CADENCE_SCANSION_STARTED = 'cadence_scansion_started',
  LOOKUP_DICTIONARY = 'lookup_dictionary',
  GENERATE_CONTEXT = 'generate_context',
  COPY_RESULT = 'copy_result',
  SAVE_RESULT = 'save_result',
  ASSISTANT_EXCERPT_FILE_REQUEST = 'assistant_excerpt_file_request',
  ASSISTANT_EXCERPT_FILE_REPLY = 'assistant_excerpt_file_reply',
  CANCEL_ASSISTANT_EXCERPT_SEARCH = 'cancel_assistant_excerpt_search',
  FIND_ASSISTANT_EXCERPT_SOURCE = 'find_assistant_excerpt_source',
  ASSISTANT_EXCERPT_SOURCE_RESULT = 'assistant_excerpt_source_result',
  ASSISTANT_EXCERPT_SOURCE_ADOPTED = 'assistant_excerpt_source_adopted',
  REQUEST_SELECTION = 'request_selection',

  // Metrics tab messages
  MEASURE_PROSE_STATS = 'measure_prose_stats',
  MEASURE_STYLE_FLAGS = 'measure_style_flags',
  MEASURE_WORD_FREQUENCY = 'measure_word_frequency',

  // Search tab messages (separate from Metrics)
  RUN_WORD_SEARCH = 'run_word_search',
  CATEGORY_SEARCH_REQUEST = 'category_search_request',
  CATEGORY_SEARCH_RESULT = 'category_search_result',

  // Passage Search, the third Search subtab (ADR 2026-11-20 D15)
  PASSAGE_SEARCH_PLAN_REQUEST = 'passage_search_plan_request',
  PASSAGE_SEARCH_PLAN = 'passage_search_plan',
  PASSAGE_SEARCH_RUN = 'passage_search_run',
  PASSAGE_SEARCH_PROGRESS = 'passage_search_progress',
  PASSAGE_SEARCH_RESULT = 'passage_search_result',
  PASSAGE_SEARCH_STOP = 'passage_search_stop',
  PASSAGE_SEARCH_OPEN_INSTANCE = 'passage_search_open_instance',
  PASSAGE_SEARCH_OPEN_INSTANCE_RESULT = 'passage_search_open_instance_result',
  PASSAGE_SEARCH_ORGANIZE_PLAN_REQUEST = 'passage_search_organize_plan_request',
  PASSAGE_SEARCH_ORGANIZE_PLAN = 'passage_search_organize_plan',
  PASSAGE_SEARCH_ORGANIZE_RUN = 'passage_search_organize_run',
  PASSAGE_SEARCH_COPY_REPORT = 'passage_search_copy_report',
  PASSAGE_SEARCH_SAVE_REPORT = 'passage_search_save_report',
  PASSAGE_SEARCH_REPORT_RESULT = 'passage_search_report_result',

  // Metrics source helpers
  REQUEST_ACTIVE_FILE = 'request_active_file',
  ACTIVE_FILE = 'active_file',
  REQUEST_MANUSCRIPT_GLOBS = 'request_manuscript_globs',
  MANUSCRIPT_GLOBS = 'manuscript_globs',
  REQUEST_CHAPTER_GLOBS = 'request_chapter_globs',
  CHAPTER_GLOBS = 'chapter_globs',

  // Results messages
  ANALYSIS_RESULT = 'analysis_result',
  ANALYSIS_REPORT_NOT_SAVED = 'analysis_report_not_saved',
  SAVED_REPORTS_REQUEST = 'saved_reports_request',
  SAVED_REPORTS_REPLY = 'saved_reports_reply',
  METRICS_RESULT = 'metrics_result',

  CADENCE_SOURCE_REQUEST = 'cadence_source_request',
  CADENCE_SOURCE = 'cadence_source',
  CADENCE_MEASURE = 'cadence_measure',
  CADENCE_MEASURE_RESULT = 'cadence_measure_result',
  CADENCE_COPY = 'cadence_copy',
  CADENCE_SHOW_SENTENCE = 'cadence_show_sentence',
  CADENCE_EDIT_PRONUNCIATION = 'cadence_edit_pronunciation',
  CADENCE_ACTION_RESULT = 'cadence_action_result',
  CADENCE_LISTEN_PLAN = 'cadence_listen_plan',
  CADENCE_LISTEN_RUN = 'cadence_listen_run',
  CADENCE_LISTEN_STOP = 'cadence_listen_stop',
  CADENCE_LISTEN_ESTIMATE = 'cadence_listen_estimate',
  CADENCE_LISTEN_PROGRESS = 'cadence_listen_progress',
  CADENCE_LISTEN_RESULT = 'cadence_listen_result',
  READ_ALOUD_PLAN = 'read_aloud_plan',
  READ_ALOUD_RUN = 'read_aloud_run',
  READ_ALOUD_STOP = 'read_aloud_stop',
  READ_ALOUD_AUDIO_REQUEST = 'read_aloud_audio_request',
  READ_ALOUD_ESTIMATE = 'read_aloud_estimate',
  READ_ALOUD_FOUND = 'read_aloud_found',
  READ_ALOUD_RESULT = 'read_aloud_result',
  READ_ALOUD_MODELS_REQUEST = 'read_aloud_models_request',
  READ_ALOUD_VOICES_REQUEST = 'read_aloud_voices_request',
  READ_ALOUD_CHOOSE = 'read_aloud_choose',
  READ_ALOUD_SAMPLE = 'read_aloud_sample',
  READ_ALOUD_MODELS = 'read_aloud_models',
  READ_ALOUD_VOICES = 'read_aloud_voices',
  READ_ALOUD_CHOSEN = 'read_aloud_chosen',
  READ_ALOUD_SAMPLE_RESULT = 'read_aloud_sample_result',
  READ_ALOUD_PLAYING = 'read_aloud_playing',
  READ_ALOUD_PAUSE = 'read_aloud_pause',
  READ_ALOUD_PROGRESS = 'read_aloud_progress',
  READ_ALOUD_COST = 'read_aloud_cost',
  READ_ALOUD_AUDIO_STATE = 'read_aloud_audio_state',
  SEARCH_RESULT = 'search_result',
  DICTIONARY_RESULT = 'dictionary_result',
  CONTEXT_RESULT = 'context_result',
  COPY_RESULT_SUCCESS = 'copy_result_success',
  SAVE_RESULT_SUCCESS = 'save_result_success',
  SELECTION_DATA = 'selection_data',
  ERROR = 'error',
  STATUS = 'status',

  // UI state messages
  TAB_CHANGED = 'tab_changed',
  SELECTION_UPDATED = 'selection_updated',
  OPEN_WORKSHOP = 'open_workshop',
  LIST_RECENT_WORKSHOP_SESSIONS = 'list_recent_workshop_sessions',
  OPEN_RECENT_WORKSHOP_SESSION = 'open_recent_workshop_session',
  RECENT_WORKSHOP_SESSIONS_RESULT = 'recent_workshop_sessions_result',
  LIST_UNSAVED_WORKSHOP_SESSIONS = 'list_unsaved_workshop_sessions',
  OPEN_UNSAVED_WORKSHOP_SESSION = 'open_unsaved_workshop_session',
  DELETE_UNSAVED_WORKSHOP_SESSION = 'delete_unsaved_workshop_session',
  UNSAVED_WORKSHOP_SESSIONS_RESULT = 'unsaved_workshop_sessions_result',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours; the rule's camelCase default predates the enum.
  OPEN_LIGHTBOX = 'open_lightbox',
  OPEN_ASSISTANT_SETTINGS = 'open_assistant_settings',
  REQUEST_STARTUP_NOTICE = 'request_startup_notice',
  STARTUP_NOTICE_DATA = 'startup_notice_data',
  DISMISS_STARTUP_NOTICE = 'dismiss_startup_notice',

  // Configuration messages
  REQUEST_MODEL_DATA = 'request_model_data',
  MODEL_DATA = 'model_data',
  REQUEST_MODEL_RUN_PREFERENCES = 'request_model_run_preferences',
  SET_MODEL_RUN_PREFERENCES = 'set_model_run_preferences',
  MODEL_RUN_PREFERENCES = 'model_run_preferences',
  SET_MODEL_SELECTION = 'set_model_selection',

  // Guide actions
  OPEN_GUIDE_FILE = 'open_guide_file',
  OPEN_DOCS_FILE = 'open_docs_file',
  OPEN_RESOURCE = 'open_resource',

  // Publishing standards messages
  REQUEST_PUBLISHING_STANDARDS_DATA = 'request_publishing_standards_data',
  PUBLISHING_STANDARDS_DATA = 'publishing_standards_data',
  SET_PUBLISHING_PRESET = 'set_publishing_preset',
  SET_PUBLISHING_TRIM_SIZE = 'set_publishing_trim_size',

  // Token usage/cost updates
  REQUEST_TOKEN_USAGE = 'request_token_usage',
  TOKEN_USAGE_UPDATE = 'token_usage_update',

  // OpenRouter account balance (credits + key limit)
  REQUEST_ACCOUNT_BALANCE = 'request_account_balance',
  ACCOUNT_BALANCE_DATA = 'account_balance_data',

  // Settings overlay and updates
  OPEN_SETTINGS = 'open_settings',
  OPEN_SETTINGS_TOGGLE = 'open_settings_toggle',
  REQUEST_SETTINGS_DATA = 'request_settings_data',
  SETTINGS_DATA = 'settings_data',
  UPDATE_SETTING = 'update_setting',
  RESET_TOKEN_USAGE = 'reset_token_usage',

  // Secure API key management
  REQUEST_API_KEY = 'request_api_key',
  API_KEY_STATUS = 'api_key_status',
  UPDATE_API_KEY = 'update_api_key',
  DELETE_API_KEY = 'delete_api_key',
  CLEAR_TRANSIENT_API_KEY_WARNING = 'clear_transient_api_key_warning',

  // Webview diagnostics
  WEBVIEW_ERROR = 'webview_error',

  // Fast dictionary generation (parallel)
  FAST_GENERATE_DICTIONARY = 'fast_generate_dictionary',
  FAST_GENERATE_DICTIONARY_RESULT = 'fast_generate_dictionary_result',
  DICTIONARY_GENERATION_PROGRESS = 'dictionary_generation_progress',

  // Dictionary lookup history (ADR 2026-10-14)
  REQUEST_DICTIONARY_HISTORY = 'request_dictionary_history',
  DICTIONARY_HISTORY = 'dictionary_history',
  REQUEST_DICTIONARY_HISTORY_ENTRY = 'request_dictionary_history_entry',
  DICTIONARY_HISTORY_ENTRY = 'dictionary_history_entry',
  DELETE_DICTIONARY_HISTORY_ENTRY = 'delete_dictionary_history_entry',
  CLEAR_DICTIONARY_HISTORY = 'clear_dictionary_history',
  SEARCH_DICTIONARY_HISTORY = 'search_dictionary_history',
  DICTIONARY_HISTORY_SEARCH_RESULT = 'dictionary_history_search_result',

  // The project's context paths, set up from Settings (ADR 2026-11-19 D21–D25)
  CONTEXT_PATHS_SUGGEST = 'context_paths_suggest',
  CONTEXT_PATHS_SUGGESTION = 'context_paths_suggestion',
  CONTEXT_PATHS_APPLY = 'context_paths_apply',
  CONTEXT_PATHS_APPLIED = 'context_paths_applied',
  CONTEXT_PATHS_STATUS_REQUEST = 'context_paths_status_request',
  CONTEXT_PATHS_STATUS = 'context_paths_status',

  // Streaming API responses
  STREAM_STARTED = 'stream_started',
  STREAM_CHUNK = 'stream_chunk',
  STREAM_COMPLETE = 'stream_complete',
  CANCEL_ANALYSIS_REQUEST = 'cancel_analysis_request',
  CANCEL_DICTIONARY_REQUEST = 'cancel_dictionary_request',
  CANCEL_CONTEXT_REQUEST = 'cancel_context_request',
  CANCEL_CATEGORY_SEARCH_REQUEST = 'cancel_category_search_request',
  CANCEL_WORKSHOP_REQUEST = 'cancel_workshop_request',

  // Workshop editor tab (ADR 2026-07-03; Sprint 2 session spine, Sprint 3 multi-turn)
  WORKSHOP_RUN_TOOL = 'workshop_run_tool',
  WORKSHOP_QUICK_ACTION = 'workshop_quick_action',
  WORKSHOP_SEND_MESSAGE = 'workshop_send_message',
  WORKSHOP_SEND_ACKNOWLEDGED = 'workshop_send_acknowledged',
  WORKSHOP_INVITE_GUEST = 'workshop_invite_guest',
  WORKSHOP_DISMISS_GUEST = 'workshop_dismiss_guest',
  WORKSHOP_SELECT_PERSONA = 'workshop_select_persona',
  WORKSHOP_SET_CHAT_TARGET = 'workshop_set_chat_target',
  WORKSHOP_SET_CONVERSATION_SETTINGS = 'workshop_set_conversation_settings',
  WORKSHOP_SET_EXCERPT = 'workshop_set_excerpt',
  WORKSHOP_ADD_CONTEXT_TEXT = 'workshop_add_context_text',
  WORKSHOP_ADD_CONTEXT_FILE = 'workshop_add_context_file',
  WORKSHOP_REFRESH_CONTEXT_FILES = 'workshop_refresh_context_files',
  WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS = 'workshop_remove_all_context_attachments',
  WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS_RESULT = 'workshop_remove_all_context_attachments_result',
  WORKSHOP_REMOVE_CONTEXT_ATTACHMENT = 'workshop_remove_context_attachment',
  WORKSHOP_UPDATE_CONTEXT_TEXT = 'workshop_update_context_text',
  WORKSHOP_REQUEST_CONTEXT_ATTACHMENT = 'workshop_request_context_attachment',
  WORKSHOP_CONTEXT_ATTACHMENT_CONTENT = 'workshop_context_attachment_content',
  WORKSHOP_OPEN_CONTEXT_ATTACHMENT_FILE = 'workshop_open_context_attachment_file',
  // Read in reader: a file a persona read, by { group, path } (ADR 2026-11-03 D4)
  /* eslint-disable @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours; the rule's camelCase default predates the enum. */
  WORKSHOP_REQUEST_MESSAGE_ATTACHMENT = 'workshop_request_message_attachment',
  WORKSHOP_MESSAGE_ATTACHMENT_CONTENT = 'workshop_message_attachment_content',
  WORKSHOP_OPEN_MESSAGE_ATTACHMENT_FILE = 'workshop_open_message_attachment_file',
  WORKSHOP_REQUEST_READ_IN_RESOURCE = 'workshop_request_read_in_resource',
  WORKSHOP_READ_IN_RESOURCE_CONTENT = 'workshop_read_in_resource_content',
  WORKSHOP_OPEN_READ_IN_RESOURCE = 'workshop_open_read_in_resource',
  /* eslint-enable @typescript-eslint/naming-convention */
  WORKSHOP_REQUEST_CONTEXT_CATALOG = 'workshop_request_context_catalog',
  WORKSHOP_CONTEXT_CATALOG = 'workshop_context_catalog',
  WORKSHOP_SEARCH_CONTEXT_RESOURCES = 'workshop_search_context_resources',
  WORKSHOP_CONTEXT_SEARCH_RESULTS = 'workshop_context_search_results',
  WORKSHOP_ADD_CONTEXT_RESOURCES = 'workshop_add_context_resources',
  WORKSHOP_ATTACH_MESSAGE_RESOURCES = 'workshop_attach_message_resources',
  WORKSHOP_ATTACH_MESSAGE_FILE = 'workshop_attach_message_file',
  WORKSHOP_STAGE_MESSAGE_TEXT = 'workshop_stage_message_text',
  WORKSHOP_MESSAGE_TEXT_RESULT = 'workshop_message_text_result',
  // Images on a message (ADR 2026-12-09 D3, D10): the picker, its bytes for the pixel work, the stage, its answer, thumbnails.
  WORKSHOP_PICK_IMAGE = 'workshop_pick_image',
  WORKSHOP_PREPARE_IMAGE = 'workshop_prepare_image',
  WORKSHOP_STAGE_IMAGE = 'workshop_stage_image',
  WORKSHOP_IMAGE_RESULT = 'workshop_image_result',
  WORKSHOP_REQUEST_IMAGE_THUMBNAILS = 'workshop_request_image_thumbnails',
  WORKSHOP_IMAGE_THUMBNAILS = 'workshop_image_thumbnails',
  WORKSHOP_REQUEST_IMAGE = 'workshop_request_image',
  WORKSHOP_IMAGE_CONTENT = 'workshop_image_content',
  WORKSHOP_OPEN_IMAGE_FILE = 'workshop_open_image_file',
  WORKSHOP_IMAGE_FILE_OPENED = 'workshop_image_file_opened',
  WORKSHOP_REMOVE_MESSAGE_ATTACHMENT = 'workshop_remove_message_attachment',
  WORKSHOP_SET_EXCERPT_RESOURCE = 'workshop_set_excerpt_resource',
  WORKSHOP_RUN_CONTEXT_WIZARD = 'workshop_run_context_wizard',
  WORKSHOP_TODO_ACTION = 'workshop_todo_action',
  // A persona's to-do status change undone by the writer, and what it came to (ADR 2026-11-19 D8).
  WORKSHOP_UNDO_TODO_STATUS = 'workshop_undo_todo_status',
  WORKSHOP_TODO_STATUS_UNDO_RESULT = 'workshop_todo_status_undo_result',
  // A persona's context-paths proposal card applied or declined by the writer (ADR 2026-11-19 D27).
  WORKSHOP_APPLY_LOCATIONS_PROPOSAL = 'workshop_apply_locations_proposal',
  WORKSHOP_LOCATIONS_PROPOSAL_RESULT = 'workshop_locations_proposal_result',
  WORKSHOP_SHOW_HIGHLIGHTS = 'workshop_show_highlights',
  WORKSHOP_CLEAR_HIGHLIGHTS = 'workshop_clear_highlights',
  WORKSHOP_ANSWER_HIGHLIGHT_PROMPT = 'workshop_answer_highlight_prompt',
  // A persona's passage-search card: its price, Run, Stop, Cancel, Send, Discard and Open report (ADR 2026-11-20 D20).
  WORKSHOP_PASSAGE_SEARCH_ESTIMATE = 'workshop_passage_search_estimate',
  WORKSHOP_PASSAGE_SEARCH_RUN = 'workshop_passage_search_run',
  WORKSHOP_PASSAGE_SEARCH_STOP = 'workshop_passage_search_stop',
  WORKSHOP_PASSAGE_SEARCH_CANCEL = 'workshop_passage_search_cancel',
  WORKSHOP_PASSAGE_SEARCH_SEND = 'workshop_passage_search_send',
  WORKSHOP_PASSAGE_SEARCH_DISCARD = 'workshop_passage_search_discard',
  WORKSHOP_PASSAGE_SEARCH_OPEN_REPORT = 'workshop_passage_search_open_report',
  WORKSHOP_PASSAGE_SEARCH_RESULT = 'workshop_passage_search_result',
  WORKSHOP_PASSAGE_SEARCH_PROGRESS = 'workshop_passage_search_progress',
  WORKSHOP_DRAFT_EDIT_ESTIMATE = 'workshop_draft_edit_estimate',
  WORKSHOP_DRAFT_EDIT_RUN = 'workshop_draft_edit_run',
  WORKSHOP_DRAFT_EDIT_STOP = 'workshop_draft_edit_stop',
  WORKSHOP_DRAFT_EDIT_CANCEL = 'workshop_draft_edit_cancel',
  WORKSHOP_DRAFT_EDIT_RESULT = 'workshop_draft_edit_result',
  WORKSHOP_REPORT_BATCH_ESTIMATE = 'workshop_report_batch_estimate',
  WORKSHOP_REPORT_BATCH_RUN = 'workshop_report_batch_run',
  WORKSHOP_REPORT_BATCH_STOP = 'workshop_report_batch_stop',
  WORKSHOP_REPORT_BATCH_CANCEL = 'workshop_report_batch_cancel',
  WORKSHOP_REPORT_BATCH_RESULT = 'workshop_report_batch_result',
  WORKSHOP_READ_ALOUD_ESTIMATE = 'workshop_read_aloud_estimate',
  WORKSHOP_READ_ALOUD_RUN = 'workshop_read_aloud_run',
  WORKSHOP_READ_ALOUD_STOP = 'workshop_read_aloud_stop',
  WORKSHOP_READ_ALOUD_CANCEL = 'workshop_read_aloud_cancel',
  WORKSHOP_READ_ALOUD_CHECK = 'workshop_read_aloud_check',
  WORKSHOP_READ_ALOUD_DELETE = 'workshop_read_aloud_delete',
  WORKSHOP_READ_ALOUD_RESULT = 'workshop_read_aloud_result',
  WORKSHOP_RECOVER_NAMED_SESSION = 'workshop_recover_named_session',
  WORKSHOP_NAMED_SESSION_RECOVERY_RESULT = 'workshop_named_session_recovery_result',
  WORKSHOP_SET_TURN_BOOKMARK = 'workshop_set_turn_bookmark',
  WORKSHOP_RENAME_BOOKMARK = 'workshop_rename_bookmark',
  WORKSHOP_RENAME_BOOKMARK_RESULT = 'workshop_rename_bookmark_result',
  // Workshop message reactions (ADR 2026-11-07 D2): the writer's, and Hide on a persona's.
  WORKSHOP_SET_TURN_REACTION = 'workshop_set_turn_reaction',
  WORKSHOP_HIDE_TURN_REACTION = 'workshop_hide_turn_reaction',
  WORKSHOP_REQUEST_TURN_PREVIEW = 'workshop_request_turn_preview',
  WORKSHOP_TURN_PREVIEW = 'workshop_turn_preview',
  // A long room's earlier turns, a page at a time (ADR 2026-11-17 D1).
  // eslint-disable-next-line @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours.
  WORKSHOP_REQUEST_EARLIER_TURNS = 'workshop_request_earlier_turns',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours.
  WORKSHOP_EARLIER_TURNS = 'workshop_earlier_turns',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- message enum members are uppercase.
  WORKSHOP_FIND_IN_CHAT = 'workshop_find_in_chat',
  // eslint-disable-next-line @typescript-eslint/naming-convention -- message enum members are uppercase.
  WORKSHOP_FIND_IN_CHAT_RESULT = 'workshop_find_in_chat_result',
  /* eslint-disable @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours; the rule's camelCase default predates the enum. */
  WORKSHOP_REQUEST_BOOKMARK_PAGE = 'workshop_request_bookmark_page',
  WORKSHOP_CANCEL_BOOKMARK_PAGE = 'workshop_cancel_bookmark_page',
  WORKSHOP_BOOKMARK_PAGE = 'workshop_bookmark_page',
  WORKSHOP_REQUEST_LIVE_BOOKMARKS = 'workshop_request_live_bookmarks',
  WORKSHOP_LIVE_BOOKMARKS = 'workshop_live_bookmarks',
  WORKSHOP_REQUEST_SAVED_TURN_PREVIEW = 'workshop_request_saved_turn_preview',
  WORKSHOP_SAVED_TURN_PREVIEW = 'workshop_saved_turn_preview',
  // The To-dos screen (ADR 2026-12-04 D3–D6)
  WORKSHOP_REQUEST_TODO_PAGE = 'workshop_request_todo_page',
  WORKSHOP_CANCEL_TODO_PAGE = 'workshop_cancel_todo_page',
  WORKSHOP_TODO_PAGE = 'workshop_todo_page',
  WORKSHOP_TODO_SCREEN_CHANGE = 'workshop_todo_screen_change',
  WORKSHOP_TODO_SCREEN_UNDO = 'workshop_todo_screen_undo',
  WORKSHOP_TODO_SCREEN_RESULT = 'workshop_todo_screen_result',
  WORKSHOP_SAVED_SCREEN_REVEAL_AT = 'workshop_saved_screen_reveal_at',
  WORKSHOP_SAVED_SCREEN_REVEAL_RESULT = 'workshop_saved_screen_reveal_result',
  WORKSHOP_REVEAL_TURN = 'workshop_reveal_turn',
  // The Reactions tab (ADR 2026-12-04 D10)
  WORKSHOP_REQUEST_REACTION_PAGE = 'workshop_request_reaction_page',
  WORKSHOP_CANCEL_REACTION_PAGE = 'workshop_cancel_reaction_page',
  WORKSHOP_REACTION_PAGE = 'workshop_reaction_page',
  WORKSHOP_REQUEST_LIVE_REACTIONS = 'workshop_request_live_reactions',
  WORKSHOP_LIVE_REACTIONS = 'workshop_live_reactions',
  WORKSHOP_REPORT_BROWSER_REQUEST = 'workshop_report_browser_request',
  WORKSHOP_REPORT_BROWSER_REPLY = 'workshop_report_browser_reply',
  WORKSHOP_MEMORY_PROPOSAL_ACTION = 'workshop_memory_proposal_action',
  // Workshop Persona File Edits: Apply, Review in editor…, Decline and Preview (epic Slice 4a)
  WORKSHOP_FILE_EDIT_ACTION = 'workshop_file_edit_action',
  WORKSHOP_FILE_EDIT_RESULT = 'workshop_file_edit_result',
  WORKSHOP_FILE_EDIT_PREVIEW = 'workshop_file_edit_preview',
  WORKSHOP_FILE_EDIT_PREVIEW_RESULT = 'workshop_file_edit_preview_result',
  // Workshop Reply Edit Actions: a press on a reply's offer, and what it came to (epic Slice 2)
  WORKSHOP_EDIT_OFFER_ACTION = 'workshop_edit_offer_action',
  WORKSHOP_EDIT_OFFER_RESULT = 'workshop_edit_offer_result',
  // A dropped trailer's warning: Dismiss, and what it came to (ADR 2026-12-04 D2)
  WORKSHOP_DISMISS_TRAILER_WARNING = 'workshop_dismiss_trailer_warning',
  WORKSHOP_TRAILER_WARNING_RESULT = 'workshop_trailer_warning_result',
  // Try again on it, and what it came to (ADR 2026-12-04 D5)
  WORKSHOP_TRAILER_RETRY = 'workshop_trailer_retry',
  WORKSHOP_TRAILER_RETRY_RESULT = 'workshop_trailer_retry_result',
  // A persona's saved-session link, opened in a tab, and what it came to (ADR 2026-12-04 D13)
  WORKSHOP_OPEN_SAVED_SESSION = 'workshop_open_saved_session',
  WORKSHOP_OPEN_SAVED_SESSION_RESULT = 'workshop_open_saved_session_result',
  // Where a destination tab lands once its session is in place (D13)
  WORKSHOP_LAND_ON_TURN = 'workshop_land_on_turn',
  // A tab following its session file on disk: what a check came to (ADR 2026-12-09 D8)
  WORKSHOP_SESSION_FILE_SYNC = 'workshop_session_file_sync',
  WORKSHOP_SESSION_FILE_SYNC_CHOICE = 'workshop_session_file_sync_choice',
  WORKSHOP_SESSION_FILE_SYNC_CHOICE_RESULT = 'workshop_session_file_sync_choice_result',
  WORKSHOP_SAVE_TURN_TO_MEMORY = 'workshop_save_turn_to_memory',
  WORKSHOP_SAVE_SAVED_TURN_TO_MEMORY = 'workshop_save_saved_turn_to_memory',
  WORKSHOP_MEMORY_CREATE = 'workshop_memory_create',
  WORKSHOP_MEMORY_UPDATE = 'workshop_memory_update',
  WORKSHOP_MEMORY_FORGET = 'workshop_memory_forget',
  WORKSHOP_MEMORY_WRITE_RESULT = 'workshop_memory_write_result',
  WORKSHOP_MEMORY_REQUEST_EDIT = 'workshop_memory_request_edit',
  WORKSHOP_MEMORY_EDIT_DATA = 'workshop_memory_edit_data',
  WORKSHOP_MEMORY_ESTIMATE = 'workshop_memory_estimate',
  WORKSHOP_MEMORY_ESTIMATE_RESULT = 'workshop_memory_estimate_result',
  // The helper's draft of a memory's title, summary and kind (Helper Agent Slice 2)
  WORKSHOP_MEMORY_DRAFT_REQUEST = 'workshop_memory_draft_request',
  WORKSHOP_MEMORY_DRAFT_RESULT = 'workshop_memory_draft_result',
  WORKSHOP_MEMORY_DRAFT_CANCEL = 'workshop_memory_draft_cancel',
  WORKSHOP_SESSION_DRAFT_REQUEST = 'workshop_session_draft_request',
  WORKSHOP_SESSION_DRAFT_RESULT = 'workshop_session_draft_result',
  WORKSHOP_SESSION_DRAFT_CANCEL = 'workshop_session_draft_cancel',
  WORKSHOP_REQUEST_HELPER_DRAFTS_SETTING = 'workshop_request_helper_drafts_setting',
  WORKSHOP_HELPER_DRAFTS_SETTING = 'workshop_helper_drafts_setting',
  // Workshop Project Memory: the manager (epic Slice 4b)
  WORKSHOP_MEMORY_LIST = 'workshop_memory_list',
  WORKSHOP_MEMORY_LISTING = 'workshop_memory_listing',
  // The start-of-conversation list size changed (ADR 2026-11-17 D9): the tab asks for its listing again
  WORKSHOP_MEMORY_LIST_SIZE_SETTING = 'workshop_memory_list_size_setting',
  WORKSHOP_MEMORY_MANAGER_ACTION = 'workshop_memory_manager_action',
  WORKSHOP_MEMORY_MANAGER_RESULT = 'workshop_memory_manager_result',
  // Workshop Pinned Context: the settings tab (epic Slice 3)
  WORKSHOP_REQUEST_PINNED_CONTEXT = 'workshop_request_pinned_context',
  WORKSHOP_PINNED_CONTEXT = 'workshop_pinned_context',
  WORKSHOP_PIN_CONTEXT_RESOURCES = 'workshop_pin_context_resources',
  WORKSHOP_PIN_CONTEXT_ATTACHMENTS = 'workshop_pin_context_attachments',
  WORKSHOP_PIN_CONTEXT_PICK_FILE = 'workshop_pin_context_pick_file',
  WORKSHOP_UNPIN_CONTEXT = 'workshop_unpin_context',
  WORKSHOP_MOVE_PINNED_CONTEXT = 'workshop_move_pinned_context',
  WORKSHOP_ATTACH_PINNED_CONTEXT = 'workshop_attach_pinned_context',
  WORKSHOP_OPEN_PINNED_CONTEXT_FILE = 'workshop_open_pinned_context_file',
  /* eslint-enable @typescript-eslint/naming-convention */
  WORKSHOP_PICK_EXCERPT_FILE = 'workshop_pick_excerpt_file',
  WORKSHOP_REREAD_EXCERPT = 'workshop_reread_excerpt',
  WORKSHOP_SET_SESSION_SCOPE = 'workshop_set_session_scope',
  WORKSHOP_REPIN_EXCERPT = 'workshop_repin_excerpt',
  WORKSHOP_RESET_SESSION = 'workshop_reset_session',
  WORKSHOP_REWIND_SESSION = 'workshop_rewind_session',
  WORKSHOP_BRANCH_SESSION = 'workshop_branch_session',
  WORKSHOP_REQUEST_SESSION = 'workshop_request_session',
  WORKSHOP_DISMISS_ERROR = 'workshop_dismiss_error',
  WORKSHOP_SAVE_SESSION = 'workshop_save_session',
  WORKSHOP_LIST_SESSIONS = 'workshop_list_sessions',
  WORKSHOP_OPEN_SESSION = 'workshop_open_session',
  WORKSHOP_SET_MODEL_PIN = 'workshop_set_model_pin',
  WORKSHOP_RENAME_SESSION = 'workshop_rename_session',
  WORKSHOP_SET_SESSION_DESCRIPTION = 'workshop_set_session_description',
  WORKSHOP_DUPLICATE_SESSION = 'workshop_duplicate_session',
  WORKSHOP_REVEAL_SESSION = 'workshop_reveal_session',
  WORKSHOP_DELETE_SESSION = 'workshop_delete_session',
  WORKSHOP_EXPORT_SESSION = 'workshop_export_session',
  WORKSHOP_EXPORT_DIAGRAMS_REQUEST = 'workshop_export_diagrams_request',
  WORKSHOP_EXPORT_DIAGRAMS_RESULT = 'workshop_export_diagrams_result',
  WORKSHOP_TURN = 'workshop_turn',
  WORKSHOP_COMPOSER_DRAFT_RESTORED = 'workshop_composer_draft_restored',
  WORKSHOP_SESSION_STATE = 'workshop_session_state',
  WORKSHOP_SESSIONS_DATA = 'workshop_sessions_data',
  WORKSHOP_SESSION_ACTION_RESULT = 'workshop_session_action_result',
  WORKSHOP_SESSION_CONTEXT_SCAN = 'workshop_session_context_scan',
  WORKSHOP_SESSION_SAVE_STATUS = 'workshop_session_save_status',
  WORKSHOP_SESSION_RECOVERY_NOTICE = 'workshop_session_recovery_notice',

  // Conversation Widgets (ADR 2026-07-22; Sprint 01 widget host + Gesture Playground)
  WORKSHOP_GESTURE_PLAYGROUND_GENERATE = 'workshop_gesture_playground_generate',
  WORKSHOP_GESTURE_PLAYGROUND_GENERATION_PROGRESS = 'workshop_gesture_playground_generation_progress',
  WORKSHOP_GESTURE_PLAYGROUND_MENU_RESULT = 'workshop_gesture_playground_menu_result',
  WORKSHOP_CREATIVE_VARIATIONS_GENERATE = 'workshop_creative_variations_generate',
  WORKSHOP_CREATIVE_VARIATIONS_GENERATION_PROGRESS = 'workshop_creative_variations_generation_progress',
  WORKSHOP_CREATIVE_VARIATIONS_RESULT = 'workshop_creative_variations_result',
  WORKSHOP_SHOW_VS_TELL_GENERATE = 'workshop_show_vs_tell_generate',
  WORKSHOP_SHOW_VS_TELL_GENERATION_PROGRESS = 'workshop_show_vs_tell_generation_progress',
  WORKSHOP_SHOW_VS_TELL_RESULT = 'workshop_show_vs_tell_result',
  WORKSHOP_REQUEST_LEXICAL_GRAVITY_LENSES = 'workshop_request_lexical_gravity_lenses',
  WORKSHOP_LEXICAL_GRAVITY_LENSES_DATA = 'workshop_lexical_gravity_lenses_data',
  WORKSHOP_PREVIEW_LEXICAL_GRAVITY = 'workshop_preview_lexical_gravity',
  WORKSHOP_LEXICAL_GRAVITY_PREVIEW_RESULT = 'workshop_lexical_gravity_preview_result',
  WORKSHOP_BUILD_LEXICAL_GRAVITY_LENS = 'workshop_build_lexical_gravity_lens',
  WORKSHOP_LEXICAL_GRAVITY_LENS_CANDIDATES = 'workshop_lexical_gravity_lens_candidates',
  WORKSHOP_SAVE_LEXICAL_GRAVITY_LENSES = 'workshop_save_lexical_gravity_lenses',
  WORKSHOP_LEXICAL_GRAVITY_LENSES_SAVED = 'workshop_lexical_gravity_lenses_saved',
  // Build lens from a seed handed over by another tab (Lightbox, ADR 2026-10-19 D11)
  /* eslint-disable @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours; the rule's camelCase default predates the enum. */
  WORKSHOP_OPEN_LEXICAL_GRAVITY_BUILD = 'workshop_open_lexical_gravity_build',
  WORKSHOP_LEXICAL_GRAVITY_BUILD_SEED = 'workshop_lexical_gravity_build_seed',
  // Seed delivery: claim before opening, then answer (PR #150 F-03)
  WORKSHOP_SEED_CLAIM = 'workshop_seed_claim',
  WORKSHOP_SEED_CLAIM_RESULT = 'workshop_seed_claim_result',
  WORKSHOP_SEED_ANSWER = 'workshop_seed_answer',
  WORKSHOP_BRANCH_EDIT_OFFERED = 'workshop_branch_edit_offered',
  WORKSHOP_BRANCH_EDIT_SETTLED = 'workshop_branch_edit_settled',
  WORKSHOP_SEED_RECEIVER = 'workshop_seed_receiver',
  // A Lightbox tile staged above the composer, through seed delivery (Lightbox Slice 4)
  WORKSHOP_STAGE_LIGHTBOX_TILE = 'workshop_stage_lightbox_tile',
  WORKSHOP_LIGHTBOX_TILE_OFFERED = 'workshop_lightbox_tile_offered',
  WORKSHOP_ACCEPT_LIGHTBOX_TILE = 'workshop_accept_lightbox_tile',
  WORKSHOP_LIGHTBOX_TILE_STAGED = 'workshop_lightbox_tile_staged',
  // Selected Text: the editor's selection as a one-shot attachment, by seed or by toggle (ADR 2026-11-14 D17)
  WORKSHOP_STAGE_SELECTED_TEXT = 'workshop_stage_selected_text',
  WORKSHOP_SELECTED_TEXT_OFFERED = 'workshop_selected_text_offered',
  WORKSHOP_ACCEPT_SELECTED_TEXT = 'workshop_accept_selected_text',
  WORKSHOP_SELECTED_TEXT_STAGED = 'workshop_selected_text_staged',
  WORKSHOP_SELECTED_TEXT_WATCH = 'workshop_selected_text_watch',
  WORKSHOP_SELECTED_TEXT_CURRENT = 'workshop_selected_text_current',
  /* eslint-enable @typescript-eslint/naming-convention */
  WORKSHOP_REQUEST_WIDGET_CONFIG = 'workshop_request_widget_config',
  WORKSHOP_WIDGET_CONFIG_DATA = 'workshop_widget_config_data',
  WORKSHOP_WIDGET_CONFIG_RESTORED = 'workshop_widget_config_restored',
  WORKSHOP_COMMIT_WIDGET = 'workshop_commit_widget',
  WORKSHOP_APPLY_STANDING_WIDGET = 'workshop_apply_standing_widget',
  WORKSHOP_REMOVE_STANDING_WIDGET = 'workshop_remove_standing_widget',
  WORKSHOP_WIDGET_ACTION_RESULT = 'workshop_widget_action_result',
  CANCEL_GESTURE_PLAYGROUND_GENERATE_REQUEST = 'cancel_gesture_playground_generate_request',
  CANCEL_CREATIVE_VARIATIONS_GENERATE_REQUEST = 'cancel_creative_variations_generate_request',
  CANCEL_SHOW_VS_TELL_GENERATE_REQUEST = 'cancel_show_vs_tell_generate_request',

  // Lightbox editor tab (ADR 2026-10-19 D10; Slice 2A counted board, Slice 2B readings)
  /* eslint-disable @typescript-eslint/naming-convention -- members match their UPPER_CASE neighbours; the rule's camelCase default predates the enum. */
  LIGHTBOX_REQUEST_BOARD = 'lightbox_request_board',
  LIGHTBOX_SET_SOURCE = 'lightbox_set_source',
  LIGHTBOX_PICK_SOURCE_FILE = 'lightbox_pick_source_file',
  LIGHTBOX_REFRESH_SOURCE = 'lightbox_refresh_source',
  LIGHTBOX_DISMISS_REFUSAL = 'lightbox_dismiss_refusal',
  LIGHTBOX_BOARD = 'lightbox_board',
  LIGHTBOX_SOURCE_REFUSED = 'lightbox_source_refused',
  // Slice 2B readings: lenses, estimate, runs, and context files
  LIGHTBOX_SET_LENSES = 'lightbox_set_lenses',
  LIGHTBOX_RUN_ESTIMATE = 'lightbox_run_estimate',
  LIGHTBOX_RUN = 'lightbox_run',
  LIGHTBOX_CANCEL_RUN = 'lightbox_cancel_run',
  LIGHTBOX_RUN_PROGRESS = 'lightbox_run_progress',
  LIGHTBOX_GROUP_RESULT = 'lightbox_group_result',
  LIGHTBOX_ADD_CONTEXT_FILES = 'lightbox_add_context_files',
  LIGHTBOX_REMOVE_CONTEXT_FILE = 'lightbox_remove_context_file',
  LIGHTBOX_CONTEXT_FILES = 'lightbox_context_files',
  // Slice 3: handoffs to the Workshop, through its own message path (D11)
  LIGHTBOX_HAND_OFF = 'lightbox_hand_off',
  LIGHTBOX_HAND_OFF_RESULT = 'lightbox_hand_off_result',
  // Slice 4: the Spark lane's "Not for me" and its Undo
  LIGHTBOX_SET_SPARK_DISMISSED = 'lightbox_set_spark_dismissed',
  // Slice 4: the tiles waiting above the Workshop composer, and the way there
  LIGHTBOX_WORKSHOP_TRAY = 'lightbox_workshop_tray',
  LIGHTBOX_OPEN_WORKSHOP = 'lightbox_open_workshop',
  // Source picker (2026-10-20): the shared project picker over the configured catalog
  LIGHTBOX_REQUEST_PROJECT_CATALOG = 'lightbox_request_project_catalog',
  LIGHTBOX_PROJECT_CATALOG = 'lightbox_project_catalog',
  LIGHTBOX_SEARCH_PROJECT_CATALOG = 'lightbox_search_project_catalog',
  LIGHTBOX_PROJECT_CATALOG_SEARCH_RESULTS = 'lightbox_project_catalog_search_results',
  LIGHTBOX_CHOOSE_PROJECT_SOURCE = 'lightbox_choose_project_source',
  // Context from the project picker (2026-10-20); answered by LIGHTBOX_CONTEXT_FILES
  LIGHTBOX_ADD_PROJECT_CONTEXT = 'lightbox_add_project_context',
  // Slice 4E: the text a pinned paragraph or counted item stands in, by request id
  LIGHTBOX_REQUEST_PASSAGE = 'lightbox_request_passage',
  LIGHTBOX_PASSAGE = 'lightbox_passage',
  // Saved boards (Slice 5A, ADR 2026-10-19 D12 addendum): the rail's shelf, open and delete
  LIGHTBOX_REQUEST_BOARDS = 'lightbox_request_boards',
  LIGHTBOX_BOARDS = 'lightbox_boards',
  LIGHTBOX_OPEN_BOARD = 'lightbox_open_board',
  LIGHTBOX_DELETE_BOARD = 'lightbox_delete_board',
  // Slice 5A.1: name a saved board, or the board on screen; answered with LIGHTBOX_BOARDS
  LIGHTBOX_RENAME_BOARD = 'lightbox_rename_board',
  // Slice 5A.2: open a board file the writer picks with the system picker; answered with LIGHTBOX_BOARDS
  LIGHTBOX_OPEN_BOARD_FILE = 'lightbox_open_board_file'
  /* eslint-enable @typescript-eslint/naming-convention */
}

export interface BaseMessage {
  type: MessageType;
  timestamp?: number;
}

/**
 * Message source type - identifies where a message originated
 *
 * Format: `domain.component` (hierarchical, dot-separated)
 *
 * Extension sources:
 * - extension.configuration
 * - extension.analysis
 * - extension.metrics
 * - extension.search
 * - extension.dictionary
 * - extension.context
 * - extension.publishing
 * - extension.sources
 * - extension.ui
 * - extension.file_ops
 *
 * Webview sources:
 * - webview.settings.overlay
 * - webview.settings.tab_bar
 * - webview.analysis.tab
 * - webview.metrics.tab
 * - webview.dictionary.tab
 * - webview.search.tab
 * - webview.context.assistant
 * - webview.selection
 */
export type MessageSource =
  | `extension.${string}`
  | `webview.${string}`
  | 'unknown';

/**
 * Standard message envelope for all messages
 *
 * Provides consistent structure across all message types with routing metadata.
 * Enables source tracking, correlation, and future features like tracing middleware.
 *
 * @example
 * ```typescript
 * // Extension sending MODEL_DATA
 * const message: ModelDataMessage = {
 *   type: MessageType.MODEL_DATA,
 *   source: 'extension.configuration',
 *   payload: {
 *     modelOptions: { ... },
 *     modelSelections: { ... }
 *   },
 *   timestamp: Date.now()
 * };
 *
 * // Webview sending UPDATE_SETTING
 * const message: UpdateSettingMessage = {
 *   type: MessageType.UPDATE_SETTING,
 *   source: 'webview.settings.overlay',
 *   payload: {
 *     key: 'ui.showTokenWidget',
 *     value: true
 *   },
 *   timestamp: Date.now()
 * };
 * ```
 */
export interface MessageEnvelope<TPayload = any> {
  /** Message type for routing */
  type: MessageType;

  /** Source of the message (e.g., 'webview.settings.overlay', 'extension.configuration') */
  source: MessageSource;

  /** Message-specific data (type varies by MessageType) */
  payload: TPayload;

  /** Timestamp of message creation */
  timestamp: number;

  /** Optional target hint for routing (e.g., 'extension.configuration') */
  target?: MessageSource;

  /** Optional correlation ID for request/response tracking */
  correlationId?: string;
}
