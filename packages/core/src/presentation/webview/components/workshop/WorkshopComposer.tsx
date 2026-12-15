/**
 * WorkshopComposer — the free-text follow-up bar (ADR 2026-07-03, Sprint 3).
 *
 * Sends WORKSHOP_SEND_MESSAGE through the callback; the host decides whether
 * that starts/continues the selected persona or an explicit direct-tool
 * target. A pinned excerpt enables the first host message before any tool has
 * run. While a run streams, the send button becomes a stop affordance wired
 * to CANCEL_WORKSHOP_REQUEST.
 *
 * Phase 6B: the `+` button opens a two-item menu — add to STANDING context
 * (re-shipped, budgeted) or attach to THIS message (a one-shot
 * thread-artifact). Staged message attachments render as removable pills
 * above the input and ride the next send only.
 *
 * Everyday Conveniences (ADR 2026-11-14 D9, D14): an "Include selected text"
 * toggle sits in the controls row, beside the add button. While it is on, the editor's current
 * selection is drawn after the staged pills as a live "Selected Text" pill,
 * from props (`WorkshopSelectedTextControls`); the composer posts nothing.
 *
 * The local draft belongs to the composer. Staged attachments survive reloads with the host snapshot.
 *
 * Sprint 13A: the composer is SCOPE-AWARE (§9/§10). In an open conversation the
 * placeholder asks what you'd like to brainstorm, an "Add excerpt" affordance
 * sits beside the attach button, and Tools is `aria-disabled` with a visible
 * reason rather than silently dead — the writer learns why, and a screen reader
 * hears the same sentence. Starters seed the draft through `draftSeed`.
 *
 * Everyday Conveniences round two (item G): typing `@` opens a list of
 * project files above the composer (`WorkshopComposerMentionList`, driven by
 * `useWorkshopComposerMentions`). A pick stages the same pill the attach menu
 * stages and writes the file's token into the draft as prose. While the list
 * has an active option, Enter and Tab pick it; otherwise Enter sends.
 *
 * Images (ADR 2026-12-09 D3, D11): the `+` menu's Attach image…, a paste
 * of images alone, or a drop anywhere on the composer stages them through
 * `useWorkshopImages`; their pills, the pill of one on its way in, and the
 * line that says why one was refused sit with the others. Send waits for an
 * image on its way in, and stays off while the room's model can't see the
 * images staged (`WorkshopComposerImages`).
 *
 * Recommended Next Prompt (ADR 2026-12-04, addendum 2026-12-09, N7–N9): a
 * persona's suggestion is the empty composer's placeholder, with a hint;
 * Tab makes it the draft, Escape dismisses it for that reply (not persisted).
 * The rules are `workshopComposerGhost`; it is never sent.
 */

import * as React from 'react';
import { useWorkshopBranchComposer } from '@hooks/domain/workshop/useWorkshopBranchComposer';
import { Icon } from '@components/shared/Icon';
import { workshopComposerDraftAfterSeed } from '@utils/workshop/workshopComposerDraft';
export { workshopComposerDraftAfterSeed };
import { workshopComposerPasteHandlers } from './workshopComposerPasteHandlers';
import { useWorkshopComposerImageDrop } from './workshopComposerImageDrop';
import { WorkshopComposerAddMenu } from '@components/workshop/WorkshopComposerAddMenu';
import {
  WorkshopComposerImageLines, workshopComposerImagesBlind, type WorkshopComposerImageControls
} from '@components/workshop/WorkshopComposerImages';
import {
  workshopComposerGhost, workshopComposerGhostHint, workshopComposerGhostKey, workshopComposerPlaceholder,
  type WorkshopComposerGhostSource
} from '@utils/workshop/workshopComposerGhost';
import type { WorkshopComposerPastedText } from '@hooks/domain/workshop/useWorkshopPastedText';
import { WorkshopComposerAttachments } from '@components/workshop/WorkshopComposerAttachments';
import { WorkshopComposerFooter, type WorkshopWindowStats } from './WorkshopComposerFooter';
import { WorkshopComposerMentionList, workshopMentionOptionId } from '@components/workshop/WorkshopComposerMentionList';
import {
  WorkshopSelectedTextToggle,
  type WorkshopComposerSelectedText
} from '@components/workshop/WorkshopSelectedTextControls';
import { useWorkshopComposerMentions } from '@hooks/domain/workshop/controllers/useWorkshopComposerMentions';
import type { WorkshopMentionEdit } from '@utils/workshop/workshopComposerMentions';
import {
  LabeledContextBudgetSnapshot,
  ConfiguredResourceEntry,
  ConfiguredResourceRef,
  WORKSHOP_INTERACTION_MODE_LABELS,
  WORKSHOP_RELATIONAL_DEPTH_LABELS,
  WorkshopConversationBehavior,
  WorkshopMessageAttachmentSnapshot,
  WorkshopSessionScope
} from '@messages';

/** `@` in the composer: the catalog it lists and the message-attach action a pick stages through. */
export interface WorkshopComposerMentions {
  /** The configured-resource catalog; null until the host has answered once. */
  catalog: readonly ConfiguredResourceEntry[] | null;
  onRequestCatalog: () => void;
  onAttach: (items: ConfiguredResourceRef[]) => void;
}

const NO_MENTION_EFFECT = () => undefined;

/** The one sentence the gated tool affordances say, everywhere (§9). */
export const WORKSHOP_TOOLS_GATED_REASON = 'Add an excerpt to run analysis tools directly.';

interface WorkshopComposerProps {
  windowStats: WorkshopWindowStats;
  /** The session has a subject (excerpt or open scope) and no run is in flight. */
  canMessage: boolean;
  /** Explicit session scope — placeholder, tool gating, and copy all key off it. */
  scope: WorkshopSessionScope;
  /** True when a passage is pinned; controls direct-run copy, not persona asks. */
  hasExcerpt: boolean;
  /**
   * The scope lock (ADR 2026-07-25). Once the room has a memory the path is
   * settled, so the composer's door into the passage path closes.
   */
  roomHasMemory: boolean;
  /**
   * `keepDraft`: a text the host gives back (a refused or rolled-back send, a
   * rewound message) never replaces what the writer has typed since. It goes
   * ahead of it, a blank line between (PR #264 P2).
   */
  branch?: { editId: string; text: string; applied: (id: string) => void };
  draftSeed?: { text: string; token: number; keepDraft?: boolean };
  /** Open the shared Edit/Preview sheet to choose the passage path before memory exists. */
  onAddExcerpt: () => void;
  /** The current recipient already has a retained conversation (drives copy). */
  hasConversation: boolean;
  /** Deterministic current-recipient label for visible, accessible composer language. */
  recipientLabel: string;
  cacheEstimate?: LabeledContextBudgetSnapshot['cacheEstimate'];
  /** A run is streaming — show stop instead of send. */
  isRunning: boolean;
  /** First host snapshot has arrived. */
  sessionReady: boolean;
  /** COMMITTED room behavior (host truth) — the mode chip renders this. */
  conversationBehavior: WorkshopConversationBehavior;
  /** True when the current global profile contributes persona prompt context. */
  writerProfileShared: boolean;
  /** Staged one-shot attachments for the NEXT message (host truth). */
  messageAttachments: WorkshopMessageAttachmentSnapshot[];
  /** Selected Text (ADR 2026-11-14 D14): the "Include selected text" toggle and its live pill; absent, neither is drawn. */
  selectedText?: WorkshopComposerSelectedText;
  pastedText?: WorkshopComposerPastedText;
  /** Images on this message (ADR 2026-12-09); absent where the window keeps no image files. */
  images?: WorkshopComposerImageControls;
  /** `@` attaches a project file to this message (item G); absent, `@` is only a character. */
  mentions?: WorkshopComposerMentions;
  /** The latest reply's suggested next message, when its author is the chat target (N7); absent, no ghost. */
  ghostSource?: WorkshopComposerGhostSource;
  submissionPending?: boolean;
  onSend: (text: string) => boolean | void;
  onCancel: () => void;
  onOpenContext: () => void;
  onAttachToMessage: () => void;
  onRemoveMessageAttachment: (id: string) => void;
  onOpenConversationSettings: () => void;
  onOpenTools: () => void;
  onOpenWidgets: () => void;
}

/**
 * The mode chip's diamond, inlined from the approved comp (Conversation
 * Behavior design) — the shared Icon set has no diamond glyph, and single-use
 * comp svgs stay local to their component (ContextBudget's chevron precedent).
 */
const ModeChipDiamond: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1.5L14.5 8 8 14.5 1.5 8 8 1.5z"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
  </svg>
);

export const WorkshopComposer: React.FC<WorkshopComposerProps> = ({
  canMessage,
  scope,
  hasExcerpt,
  roomHasMemory,
  draftSeed, branch,
  onAddExcerpt,
  hasConversation,
  recipientLabel,
  windowStats,
  cacheEstimate,
  isRunning,
  sessionReady,
  conversationBehavior,
  writerProfileShared,
  messageAttachments,
  selectedText, pastedText, images,
  mentions, ghostSource,
  onSend, submissionPending,
  onCancel,
  onOpenContext,
  onAttachToMessage,
  onRemoveMessageAttachment,
  onOpenConversationSettings,
  onOpenTools,
  onOpenWidgets
}) => {
  const [draft, setDraft] = React.useState('');
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const blindLineId = React.useId();
  const hintId = React.useId();
  const ghostHintId = React.useId();
  const [dismissedGhostTurnId, setDismissedGhostTurnId] = React.useState<string>();
  const coldDescriptionId = React.useId();
  const mentionListId = React.useId();
  const composerCaretRef = React.useRef<number | null>(null);
  const mention = useWorkshopComposerMentions({
    catalog: mentions?.catalog ?? null,
    staged: messageAttachments,
    enabled: mentions !== undefined && sessionReady,
    onRequestCatalog: mentions?.onRequestCatalog ?? NO_MENTION_EFFECT,
    onAttach: mentions?.onAttach ?? NO_MENTION_EFFECT,
    onBrowse: onAttachToMessage
  });
  const { syncDraft: syncMentionDraft } = mention;
  const applyComposerEdit = (edit: WorkshopMentionEdit | undefined) => {
    if (edit) {
      composerCaretRef.current = edit.caret;
      setDraft(edit.text);
    }
  };

  const trimmed = draft.trim();
  // Not between Send and the writer's turn arriving, while the latest turn is still the reply (PR #435 P2-1).
  const ghost = canMessage && !submissionPending ? workshopComposerGhost(ghostSource, draft, dismissedGhostTurnId) : undefined;
  const liveSelection = selectedText?.includeSelectedText && selectedText.livePill && !selectedText.livePill.disabledReason;
  // A model that can't see the staged images keeps Send off, with the line saying why (C13).
  const blind = workshopComposerImagesBlind(images, messageAttachments.filter((attachment) => attachment.image).length);
  const canSend = canMessage && !submissionPending && !pastedText?.mutating() && !images?.adding
    && (trimmed.length > 0 || messageAttachments.length > 0 || !!liveSelection);

  const { paste, insertPaste } = workshopComposerPasteHandlers(pastedText, textareaRef, applyComposerEdit, canMessage && sessionReady,
    images && { add: images.addFiles, refuseLocked: images.refuseLocked });
  const drop = useWorkshopComposerImageDrop(images?.addFiles, canMessage && sessionReady);
  const removeAttachment = (id: string) => {
    images?.dismissLine();
    onRemoveMessageAttachment(id);
  };

  const sendDraft = () => {
    if (!canSend || blind || pastedText?.mutating()) {
      return;
    }
    images?.dismissLine();
    if (onSend(trimmed) !== false) {
      setDraft('');
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    sendDraft();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Nothing acts while an IME is composing: its Enter confirms a candidate.
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter' && event.altKey) {
      event.preventDefault();
      // Chromium's editing command replaces the selection, fires input, and keeps native Undo.
      event.currentTarget.ownerDocument.execCommand('insertLineBreak');
      return;
    }
    // The open file list takes its keys first; Enter sends only when it did not.
    const taken = mention.keyDown(event, draft);
    if (taken.handled) {
      event.preventDefault();
      event.stopPropagation();
      applyComposerEdit(taken.edit);
      return;
    }
    // A showing ghost: Tab makes it the draft, caret at its end; Escape dismisses it for that reply (N9).
    const ghostKey = workshopComposerGhostKey(event, ghost);
    if (ghost && ghostKey) {
      // The ghost's key is its own: an open find bar keeps its Escape for the next press (PR #435 P3-2).
      event.preventDefault();
      event.stopPropagation();
      applyComposerEdit(ghostKey === 'accept' ? { text: ghost.text, caret: ghost.text.length } : undefined);
      setDismissedGhostTurnId(ghostKey === 'dismiss' ? ghost.turnId : dismissedGhostTurnId);
      return;
    }
    // Enter sends; Shift+Enter remains native textarea behavior so writers can
    // compose a deliberate multi-line prompt without fighting the form.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendDraft();
    }
  };

  React.useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 240)}px`;
    if (composerCaretRef.current !== null) {
      textarea.setSelectionRange(composerCaretRef.current, composerCaretRef.current);
      composerCaretRef.current = null;
    }
    syncMentionDraft(draft, textarea.selectionStart);
  }, [draft, syncMentionDraft]);

  // Starter chips seed the draft rather than sending: the writer still owns the
  // turn. Keyed on the token so clicking the same starter twice works, and so a
  // re-render never re-applies a seed the writer has since edited away.
  const appliedSeedRef = React.useRef<number>();
  React.useEffect(() => {
    if (!draftSeed || appliedSeedRef.current === draftSeed.token) {
      return;
    }
    appliedSeedRef.current = draftSeed.token;
    setDraft((current) => workshopComposerDraftAfterSeed(current, draftSeed));
    textareaRef.current?.focus();
  }, [draftSeed]);

  useWorkshopBranchComposer(branch, setDraft, textareaRef);

  const openWithoutExcerpt = scope === 'open' && !hasExcerpt;
  // The passage path is only reachable from here while nobody has been
  // prompted yet; after that it is a new session, not a button.
  const canAddExcerpt = openWithoutExcerpt && !roomHasMemory;
  const placeholder = workshopComposerPlaceholder({ scope, hasExcerpt, hasConversation, recipientLabel }, ghost);

  return (
    <div className={`pm-ws-composer-wrap${drop.over ? ' is-drop-target' : ''}`} {...drop.handlers}>
      <WorkshopComposerAttachments
        attachments={messageAttachments}
        pastedText={pastedText}
        locked={!canMessage || !sessionReady}
        onInsert={insertPaste}
        focusDraft={() => textareaRef.current?.focus()}
        livePill={selectedText?.livePill ?? null}
        onRemove={removeAttachment}
        imageThumbnails={images?.thumbnails}
        addingImages={images?.adding}
        onViewImage={images?.onView}
        lines={images && <WorkshopComposerImageLines images={images} blind={blind} blindId={blindLineId} />}
      />
      {/* Sprint 13C: the composer stacks — full-width text entry on top, the
          controls row docked beneath it (approved workshop comp `.wk-crow`).
          Chips beside the textarea were squeezing the writing space. */}
      <form className="pm-ws-composer" onSubmit={submit}>
        <WorkshopComposerMentionList
          listId={mentionListId}
          mentions={mention}
          onPick={(index) => applyComposerEdit(mention.pickOption(index, draft))}
          onActivate={mention.setActiveIndex}
        />
        <textarea
          ref={textareaRef}
          className="pm-ws-comp-input"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onPaste={paste}
          onKeyDown={handleKeyDown}
          onSelect={(event) => syncMentionDraft(event.currentTarget.value, event.currentTarget.selectionStart)}
          onBlur={mention.close}
          onCompositionStart={() => mention.setComposing(true)}
          onCompositionEnd={() => mention.setComposing(false)}
          aria-describedby={`${ghost ? `${ghostHintId} ` : ''}${hintId} ${coldDescriptionId}`}
          aria-autocomplete={mentions ? 'list' : undefined}
          aria-controls={mention.open ? mentionListId : undefined}
          aria-activedescendant={
            mention.activeIndex >= 0 ? workshopMentionOptionId(mentionListId, mention.activeIndex) : undefined
          }
          disabled={!canMessage}
          placeholder={placeholder}
          aria-label={`Message ${recipientLabel}`}
        />
        {ghost && <p className="pm-ws-composer-hint pm-ws-composer-ghost-hint" id={ghostHintId}>{workshopComposerGhostHint(ghost)}</p>}
        {drop.over ? (
          <p className="pm-ws-comp-drop-note" id={hintId}><Icon name="image" size={14} /> Drop to attach the image to this message</p>
        ) : (
          <p className="pm-ws-composer-hint" id={hintId}>
            Enter to send · <span className="pm-ws-hint-key">Shift+Enter</span> or{' '}
            <span className="pm-ws-hint-key">{navigator.platform.startsWith('Mac') ? '⌥+Enter' : 'Alt+Enter'}</span> for a new line
          </p>
        )}
        <div className="pm-ws-comp-controls">
        <WorkshopComposerAddMenu
          disabled={!sessionReady}
          onAttachToMessage={onAttachToMessage}
          onAttachImage={images?.pick}
          onOpenContext={onOpenContext}
        />
        {selectedText && (
          <WorkshopSelectedTextToggle
            on={selectedText.includeSelectedText}
            disabled={!sessionReady}
            onChange={selectedText.onIncludeSelectedTextChange}
          />
        )}
        {canAddExcerpt && (
          /* The composer's own door into the passage path (§4). It sits beside
             the attach button rather than in the action cluster, because it
             changes what the room IS, not how this one message is sent — which
             is also why it closes once the room has a memory. */
          <button
            className="pm-ws-comp-add-excerpt"
            type="button"
            disabled={!sessionReady}
            title="Add an excerpt to this session"
            onClick={onAddExcerpt}
          >
            <Icon name="doc" size={14} /> Add excerpt
          </button>
        )}
        <div className="pm-ws-comp-right">
          {/* Current-mode chip (ADR 2026-07-20 §11): the visible label is the
              ACTIVE state, never the phrase "Interaction Mode"; the accessible
              name is the action it performs. Stays enabled while a response
              streams — the modal is open for inspection; only Apply locks. */}
          <button
            className="pm-ws-comp-pill pm-ws-mode-chip"
            type="button"
            disabled={!sessionReady}
            title={`Conversation settings: ${WORKSHOP_INTERACTION_MODE_LABELS[conversationBehavior.interactionMode]}, ${conversationBehavior.expressionLevel}, ${WORKSHOP_RELATIONAL_DEPTH_LABELS[conversationBehavior.relationalDepth]}, proactive assistance ${conversationBehavior.proactiveAssistance ? 'on' : 'off'}, profile ${writerProfileShared ? 'shared' : 'not shared'}`}
            aria-label={`Conversation settings: ${WORKSHOP_INTERACTION_MODE_LABELS[conversationBehavior.interactionMode]}, ${conversationBehavior.expressionLevel}, ${WORKSHOP_RELATIONAL_DEPTH_LABELS[conversationBehavior.relationalDepth]}, proactive assistance ${conversationBehavior.proactiveAssistance ? 'on' : 'off'}, profile ${writerProfileShared ? 'shared' : 'not shared'}`}
            onClick={onOpenConversationSettings}
          >
            <ModeChipDiamond />
            {writerProfileShared && <span className="pm-ws-mode-chip-profile-dot" aria-hidden="true" />}
            <span className="pm-ws-mode-chip-label">
              {WORKSHOP_INTERACTION_MODE_LABELS[conversationBehavior.interactionMode]}
            </span>
            <span className="pm-ws-mode-chip-sub">
              {conversationBehavior.expressionLevel.toUpperCase()}
            </span>
          </button>
          {/* Sprint 14: the Conversation Widgets preview — browsable registry,
              nothing opens yet. Not excerpt-gated; browsing never mutates the room. */}
          <button
            className="pm-ws-comp-pill"
            type="button"
            disabled={!sessionReady}
            title="Browse the Conversation Widgets preview"
            onClick={onOpenWidgets}
          >
            <Icon name="sparkle" size={13} /> Widgets
          </button>
          {/* Sprint 13B: this is the "ask the host" door. With an excerpt its
              picker still runs directly; without one it seeds an editable ask
              and never sends on the writer's behalf. The rail remains gated. */}
          <button
            className="pm-ws-comp-pill"
            type="button"
            disabled={!sessionReady}
            title={hasExcerpt ? 'Run a tool against the pinned excerpt' : 'Ask your host to run a tool'}
            onClick={onOpenTools}
          >
            <Icon name="grid" size={13} /> Tools
          </button>
          {isRunning ? (
            <button
              className="pm-ws-comp-send pm-ws-comp-stop"
              type="button"
              onClick={onCancel}
              title="Stop the current response"
              aria-label="Stop the current response"
            >
              <Icon name="stop" size={16} />
            </button>
          ) : (
            <button
              className="pm-ws-comp-send"
              type="submit"
              // Off for a model that can't see the images, but focusable and described by its line (C13).
              disabled={!canSend && !blind}
              aria-disabled={blind ? true : undefined}
              aria-describedby={blind ? blindLineId : undefined}
              title={
                hasConversation
                  ? `Continue with ${recipientLabel}`
                  : `Message ${recipientLabel}`
              }
              aria-label={`Send message to ${recipientLabel}`}
            >
              <Icon name="send" size={16} />
            </button>
          )}
        </div>
        </div>
      </form>
      <WorkshopComposerFooter
        {...windowStats}
        coldDescriptionId={coldDescriptionId}
        cacheEstimate={cacheEstimate}
        recipientLabel={recipientLabel}
      />
    </div>
  );
};
