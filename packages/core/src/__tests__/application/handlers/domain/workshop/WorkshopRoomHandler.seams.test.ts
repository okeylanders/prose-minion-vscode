import {
  MessageType
} from '@messages';
import {
  analysisResult,
  message,
  createWorkshopRouteTestHarness
} from './WorkshopRouteTestHarness';
import type { WorkshopRouteTestHarness } from './WorkshopRouteTestHarness';
import {
  generatedDraft
} from '@/__tests__/presentation/webview/components/workshop/widgets/creativeVariations/creativeVariationsFixtures';
import {
  generatedShowVsTellDraft,
  ungeneratedShowVsTellDraft
} from '@/__tests__/application/services/workshop/widgets/showVsTell/showVsTellFixtures';
import {
  WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY
} from '@/application/services/workshop/widgets/WorkshopWidgetAvailabilityPolicy';
import {
  parseWorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  computeCreativeVariationsTextualOverlap
} from '@/application/services/workshop/widgets/creativeVariations/CreativeVariationsDistinctness';

describe('WorkshopRoomHandler routing — cross-owner seams', () => {
  let session: WorkshopRouteTestHarness['session'];
  let log: WorkshopRouteTestHarness['log'];
  let service: WorkshopRouteTestHarness['service'];
  let contextAssistant: WorkshopRouteTestHarness['contextAssistant'];
  let router: WorkshopRouteTestHarness['router'];
  let persistence: WorkshopRouteTestHarness['persistence'];
  let posted: WorkshopRouteTestHarness['posted'];
  let pin: WorkshopRouteTestHarness['pin'];
  let runProse: WorkshopRouteTestHarness['runProse'];
  let creativeVariationsGenerate: WorkshopRouteTestHarness['creativeVariationsGenerate'];
  let showVsTellGenerate: WorkshopRouteTestHarness['showVsTellGenerate'];

  beforeEach(() => {
    ({
      session,
      log,
      service,
      contextAssistant,
      router,
      persistence,
      posted,
      pin,
      runProse,
      creativeVariationsGenerate,
      showVsTellGenerate
    } = createWorkshopRouteTestHarness());
  });

  it('registers one composer route and one target route without enter/exit variants', () => {
    expect(router.hasHandler(MessageType.WORKSHOP_SET_CHAT_TARGET)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SEND_MESSAGE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ADD_CONTEXT_TEXT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ADD_CONTEXT_FILE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REFRESH_CONTEXT_FILES)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REMOVE_CONTEXT_ATTACHMENT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_TODO_ACTION)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SET_TURN_BOOKMARK)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_RENAME_BOOKMARK)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REREAD_EXCERPT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REQUEST_CONTEXT_CATALOG)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SEARCH_CONTEXT_RESOURCES)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ADD_CONTEXT_RESOURCES)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SET_EXCERPT_RESOURCE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_RUN_CONTEXT_WIZARD)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ATTACH_MESSAGE_RESOURCES)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ATTACH_MESSAGE_FILE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REMOVE_MESSAGE_ATTACHMENT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_STAGE_MESSAGE_TEXT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SET_CONVERSATION_SETTINGS)).toBe(true);
    // Conversation Widgets (ADR 2026-07-22): generate + cancel are free
    // preview routes; commit is mutation-gated.
    expect(router.hasHandler(MessageType.WORKSHOP_GESTURE_PLAYGROUND_GENERATE)).toBe(true);
    expect(router.hasHandler(MessageType.CANCEL_GESTURE_PLAYGROUND_GENERATE_REQUEST)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REQUEST_WIDGET_CONFIG)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_COMMIT_WIDGET)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_CREATIVE_VARIATIONS_GENERATE)).toBe(true);
    expect(router.hasHandler(MessageType.CANCEL_CREATIVE_VARIATIONS_GENERATE_REQUEST)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SHOW_VS_TELL_GENERATE)).toBe(true);
    expect(router.hasHandler(MessageType.CANCEL_SHOW_VS_TELL_GENERATE_REQUEST)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REWIND_SESSION)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_BRANCH_SESSION)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_EXPORT_SESSION)).toBe(true);
    // 56 until Lightbox Slice 3 added WORKSHOP_OPEN_LEXICAL_GRAVITY_BUILD; Slice 4 added
    // WORKSHOP_STAGE_LIGHTBOX_TILE and WORKSHOP_ACCEPT_LIGHTBOX_TILE; Wayfinding Slice 2
    // added WORKSHOP_REQUEST_READ_IN_RESOURCE and WORKSHOP_OPEN_READ_IN_RESOURCE;
    // Wayfinding Slice 4 added WORKSHOP_SET_TURN_BOOKMARK and WORKSHOP_RENAME_BOOKMARK;
    // Slice 5 added WORKSHOP_REQUEST_TURN_PREVIEW. Project Memory Slice 3
    // added its seven write and sheet routes; Slice 4b the manager's listing and actions.
    // Pinned Context Slice 3 added the tab's eight routes.
    // Bookmark Recall Slice 2 added the Bookmarks screen's four reads.
    // Bookmark Recall Slice 3 added "Remember this" from a saved session.
    // Persona File Edits Slice 4a added a card's action and a rewrite's preview.
    expect(router.hasHandler(MessageType.WORKSHOP_FILE_EDIT_ACTION)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_FILE_EDIT_PREVIEW)).toBe(true);
    // Helper Agent Slice 2 added the memory sheet's draft request, its cancel and the setting's read.
    expect(router.hasHandler(MessageType.WORKSHOP_MEMORY_DRAFT_REQUEST)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_MEMORY_DRAFT_CANCEL)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REQUEST_HELPER_DRAFTS_SETTING)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_EDIT_OFFER_ACTION)).toBe(true);
    // Message Reactions Slice 1 added the writer's reaction change and Hide on a persona's.
    expect(router.hasHandler(MessageType.WORKSHOP_SET_TURN_REACTION)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_HIDE_TURN_REACTION)).toBe(true);
    // Everyday Conveniences Slice B added Selected Text's offer, its staging and the toggle's watch.
    expect(router.hasHandler(MessageType.WORKSHOP_STAGE_SELECTED_TEXT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ACCEPT_SELECTED_TEXT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SELECTED_TEXT_WATCH)).toBe(true);
    // Everyday Conveniences round two, item A added a long room's earlier turns.
    // Workshop Persona Tools item A added the writer's Undo of a persona's to-do change, and Recover… (D6e).
    expect(router.hasHandler(MessageType.WORKSHOP_REQUEST_EARLIER_TURNS)).toBe(true);
    // Workshop Persona Tools item C2 added the writer's Apply on a context-paths card.
    // Passage Search Slice 4 added a persona's card: seven routes (ADR 2026-11-20 D20).
    expect(router.hasHandler(MessageType.WORKSHOP_PASSAGE_SEARCH_RUN)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SHOW_HIGHLIGHTS)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_CLEAR_HIGHLIGHTS)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_ANSWER_HIGHLIGHT_PROMPT)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SET_MODEL_PIN)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REMOVE_ALL_CONTEXT_ATTACHMENTS)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_FIND_IN_CHAT)).toBe(true);
    // The To-dos screen (ADR 2026-12-04): pages, cancel, change, Undo and a reveal in another tab; the Reactions tab: pages, cancel, live.
    expect(router.hasHandler(MessageType.WORKSHOP_TODO_SCREEN_CHANGE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SESSION_DRAFT_REQUEST)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_SESSION_DRAFT_CANCEL)).toBe(true);
    // Trailer Repair slice 1 added Dismiss on a dropped trailer's warning (ADR 2026-12-04 D2).
    expect(router.hasHandler(MessageType.WORKSHOP_DISMISS_TRAILER_WARNING)).toBe(true);
    // Trailer Repair slice 4 added opening a persona's saved-session link (ADR 2026-12-04 D13).
    expect(router.hasHandler(MessageType.WORKSHOP_OPEN_SAVED_SESSION)).toBe(true);
    // A tab follows its session file (ADR 2026-12-09 D5, D7): the banner's choice.
    expect(router.hasHandler(MessageType.WORKSHOP_SESSION_FILE_SYNC_CHOICE)).toBe(true);
    // Workshop Drawings slice 2 added the HTML export's diagram answers (ADR 2026-12-09 D7).
    expect(router.hasHandler(MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT)).toBe(true);
    // A Draft Edit request prices, starts, stops or dismisses one card (ADR 2026-11-19 D29–D31).
    expect(router.hasHandler(MessageType.WORKSHOP_DRAFT_EDIT_ESTIMATE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REPORT_BATCH_ESTIMATE)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_DRAFT_EDIT_RUN)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REPORT_BATCH_RUN)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_DRAFT_EDIT_STOP)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REPORT_BATCH_STOP)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_DRAFT_EDIT_CANCEL)).toBe(true);
    expect(router.hasHandler(MessageType.WORKSHOP_REPORT_BATCH_CANCEL)).toBe(true);
    // The Reports tab's one request route (ADR 2026-12-15 addendum R2).
    expect(router.hasHandler(MessageType.WORKSHOP_REPORT_BROWSER_REQUEST)).toBe(true);
    expect(router.handlerCount).toBe(142);
  });

  it('refuses a live non-one-shot wire id through the real closed generation adapter', async () => {
    await expect(router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'lexical-gravity',
      requestToken: 'commit-wrong-rail',
      draft: {}
    }) as any)).resolves.toBeUndefined();

    expect(posted(MessageType.WORKSHOP_WIDGET_ACTION_RESULT).at(-1)).toMatchObject({
      payload: {
        action: 'commit',
        requestToken: 'commit-wrong-rail',
        widgetId: 'lexical-gravity',
        ok: false,
        message: 'That widget does not support one-shot commits.'
      }
    });
    expect(session.getWidgetConfig('wc-1')).toBeUndefined();
  });

  it('routes Creative generation through the real live catalog policy with exact correlation', async () => {
    creativeVariationsGenerate.mockImplementationOnce(async ({ workupId }) => {
      const cards = generatedDraft.workup!.cards.map((card) => ({
        ...card,
        invariantFlags: []
      }));
      return {
        cancelled: false,
        workup: {
          workupId,
          generationProtocolVersion: generatedDraft.workup!.generationProtocolVersion,
          cards,
          overlap: computeCreativeVariationsTextualOverlap(
            generatedDraft.subject.text,
            cards
          )
        },
        truncated: false
      };
    });

    await router.route(message(MessageType.WORKSHOP_CREATIVE_VARIATIONS_GENERATE, {
      widgetId: 'creative-variations',
      token: 'creative-live-route',
      subject: generatedDraft.subject,
      surroundingContext: generatedDraft.surroundingContext,
      invariants: generatedDraft.invariants,
      intent: generatedDraft.intent,
      requestedCount: generatedDraft.requestedCount
    }) as any);

    expect(creativeVariationsGenerate).toHaveBeenCalledWith(expect.objectContaining({
      workupId: expect.stringMatching(/^cvw-/),
      requestedCount: 3,
      signal: expect.any(AbortSignal)
    }));
    const result = posted(MessageType.WORKSHOP_CREATIVE_VARIATIONS_RESULT).at(-1);
    expect(result).toBeDefined();
    expect(result).toMatchObject({
      payload: {
        widgetId: 'creative-variations',
        token: 'creative-live-route',
        ok: true,
        workup: expect.objectContaining({
          workupId: result!.payload.workupId
        })
      }
    });
    expect(result!.payload.workupId).toMatch(/^cvw-/);
  });

  it('routes Show vs. Tell generation through the real production catalog policy with exact correlation', async () => {
    const draft = ungeneratedShowVsTellDraft();
    showVsTellGenerate.mockImplementationOnce(async ({ workupId }) => ({
      cancelled: false,
      workup: { ...generatedShowVsTellDraft().workup!, workupId },
      truncated: false
    }));

    await router.route(message(MessageType.WORKSHOP_SHOW_VS_TELL_GENERATE, {
      widgetId: 'show-vs-tell',
      token: 'show-vs-tell-live-route',
      beat: draft.beat,
      surroundingContext: draft.surroundingContext,
      pov: draft.pov,
      invariants: draft.invariants,
      channels: draft.channels,
      lengthBudget: draft.lengthBudget,
      position: draft.position
    }) as any);

    expect(WORKSHOP_WIDGET_CATALOG_AVAILABILITY_POLICY.isAvailable('show-vs-tell')).toBe(true);
    expect(showVsTellGenerate).toHaveBeenCalledTimes(1);
    expect(showVsTellGenerate).toHaveBeenCalledWith(expect.objectContaining({
      workupId: expect.stringMatching(/^svtw-/),
      position: 'hinge',
      signal: expect.any(AbortSignal)
    }));
    const result = posted(MessageType.WORKSHOP_SHOW_VS_TELL_RESULT).at(-1);
    expect(result).toMatchObject({
      payload: {
        widgetId: 'show-vs-tell',
        token: 'show-vs-tell-live-route',
        ok: true,
        workup: { workupId: expect.stringMatching(/^svtw-/) }
      }
    });
    expect(result.payload.workup.workupId).toBe(result.payload.workupId);
    const phases = posted(MessageType.WORKSHOP_SHOW_VS_TELL_GENERATION_PROGRESS)
      .map((entry) => entry.payload.phase);
    expect(phases[0]).toBe('started');
    expect(phases.at(-1)).toBe('completed');
  });

  it('refuses a dormant widget through the real production catalog policy', async () => {
    await router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'topic-relationship',
      requestToken: 'commit-dormant-widget',
      draft: {}
    }) as any);

    expect(posted(MessageType.WORKSHOP_WIDGET_ACTION_RESULT).at(-1)).toMatchObject({
      payload: {
        action: 'commit',
        requestToken: 'commit-dormant-widget',
        widgetId: 'topic-relationship',
        ok: false,
        message: 'That widget is not available yet.'
      }
    });
    expect(session.getWidgetConfig('wc-1')).toBeUndefined();
    expect(creativeVariationsGenerate).not.toHaveBeenCalled();
  });

  it('keeps a failed widget send as a complete retryable user turn plus artifact', async () => {
    session.setSessionScope('open');
    service.startWorkshopPersonaConversation.mockRejectedValueOnce(
      new Error('provider unavailable')
    );
    const widgetMenu = Array.from({ length: 4 }, (_, index) => ({
      heading: `Route ${index + 1}`,
      options: [`Option ${index + 1}.1`, `Option ${index + 1}.2`, `Option ${index + 1}.3`]
    }));

    await router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'gesture-playground',
      requestToken: 'commit-retry',
      draft: {
        targetPhrase: 'she smiled',
        writerInstructions: '',
        contextText: '',
        characterNotes: '',
        sourceReferences: [],
        dictionaryMarkdown: '# Gesture Dictionary\n\nA quiet refusal.',
        menu: widgetMenu,
        selections: ['Option 1.1'],
        note: '',
        includeDictionaryInCommit: false
      }
    }) as any);

    const state = session.exportCommittedState();
    const writerTurn = state.turns.find((turn) => turn.widgetCommit);
    expect(writerTurn).toEqual(expect.objectContaining({
      participant: 'writer',
      widgetCommit: expect.objectContaining({
        widgetConfigId: 'wc-1',
        artifactId: 'ta-1'
      })
    }));
    expect(state.threadArtifacts).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'ta-1',
        turnId: writerTurn?.id,
        content: expect.stringContaining('Option 1.1')
      })
    ]));
    expect(session.getWidgetConfig('wc-1')).toBeDefined();
    expect(posted(MessageType.WORKSHOP_WIDGET_ACTION_RESULT).at(-1)).toMatchObject({
      source: 'extension.workshop.widget',
      payload: {
        action: 'commit',
        requestToken: 'commit-retry',
        widgetId: 'gesture-playground',
        ok: true,
        widgetConfigId: 'wc-1',
        turnId: writerTurn?.id
      }
    });
  });

  it('commits and clone-recommits Creative through fresh linked records without regeneration', async () => {
    session.setSessionScope('open');
    const exactDraft = {
      ...JSON.parse(JSON.stringify(generatedDraft)),
      intent: { ...generatedDraft.intent, aim: '' },
      selections: [{
        position: 1,
        carryMode: 'direction' as const,
      }],
      note: 'Ask whether the quieter direction earns its silence.'
    };

    await router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'creative-variations',
      requestToken: 'creative-original',
      draft: exactDraft
    }) as any);

    const original = session.getWidgetConfig('wc-1');
    const originalState = JSON.parse(JSON.stringify(original));
    const originalTurn = session.exportCommittedState().turns.find(
      (turn) => turn.widgetCommit?.widgetConfigId === 'wc-1'
    );
    expect(original).toMatchObject({
      widgetId: 'creative-variations',
      draft: expect.objectContaining({
        intent: expect.objectContaining({ aim: '' }),
        workup: generatedDraft.workup,
        selections: exactDraft.selections
      }),
      artifactId: 'ta-1',
      committedTurnId: originalTurn?.id
    });
    expect(originalTurn?.widgetCommit).toMatchObject({
      widgetId: 'creative-variations',
      widgetConfigId: 'wc-1',
      artifactId: 'ta-1',
      selectionCount: 1
    });
    expect(originalTurn?.content).toContain(
      'for “He set the mug down where her hand could reach it without asking. She smiled.”'
    );

    await router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'creative-variations',
      requestToken: 'creative-clone',
      draft: exactDraft,
      clonedFromConfigId: 'wc-1'
    }) as any);

    const committed = session.exportCommittedState();
    const cloned = session.getWidgetConfig('wc-2');
    const cloneTurn = committed.turns.find(
      (turn) => turn.widgetCommit?.widgetConfigId === 'wc-2'
    );
    expect(cloned).toMatchObject({
      widgetId: 'creative-variations',
      clonedFromConfigId: 'wc-1',
      artifactId: 'ta-2',
      committedTurnId: cloneTurn?.id
    });
    expect(cloneTurn?.id).not.toBe(originalTurn?.id);
    expect(session.getWidgetConfig('wc-1')).toEqual(originalState);
    expect(committed.threadArtifacts).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'ta-1',
        turnId: originalTurn?.id,
        kind: 'widget:creative-variations'
      }),
      expect.objectContaining({
        id: 'ta-2',
        turnId: cloneTurn?.id,
        kind: 'widget:creative-variations'
      })
    ]));
    expect(creativeVariationsGenerate).not.toHaveBeenCalled();
    expect(posted(MessageType.WORKSHOP_WIDGET_ACTION_RESULT).slice(-2))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({
          payload: expect.objectContaining({
            requestToken: 'creative-original',
            widgetId: 'creative-variations',
            ok: true,
            widgetConfigId: 'wc-1'
          })
        }),
        expect.objectContaining({
          payload: expect.objectContaining({
            requestToken: 'creative-clone',
            widgetId: 'creative-variations',
            ok: true,
            widgetConfigId: 'wc-2'
          })
        })
      ]));
  });

  it('rejects unknown Creative clone provenance before mutation and exports valid state', async () => {
    session.setSessionScope('open');
    const exactDraft = {
      ...JSON.parse(JSON.stringify(generatedDraft)),
      selections: [{
        position: 1,
        carryMode: 'direction' as const,
      }]
    };

    await router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'creative-variations',
      requestToken: 'creative-invalid-clone',
      draft: exactDraft,
      clonedFromConfigId: 'wc-999'
    }) as any);

    expect(session.getWidgetConfig('wc-1')).toBeUndefined();
    expect(posted(MessageType.WORKSHOP_WIDGET_ACTION_RESULT).at(-1)).toMatchObject({
      payload: {
        action: 'commit',
        requestToken: 'creative-invalid-clone',
        widgetId: 'creative-variations',
        ok: false,
        message: expect.stringMatching(/source widget configuration is no longer available/i)
      }
    });
    expect(() => parseWorkshopSessionStateV1(session.exportCommittedState())).not.toThrow();
  });

  it('guards routed room mutations while a shared session operation is pending', async () => {
    persistence.isSessionOperationPending.mockReturnValue(true);

    await router.route(message(MessageType.WORKSHOP_SET_EXCERPT, {
      text: 'Must not race an open.',
      source: { kind: 'manual' }
    }) as any);

    expect(session.getExcerpt()).toBeUndefined();
    expect(posted(MessageType.ERROR).at(-1).payload.message)
      .toMatch(/session save or replacement/i);
    expect(log.appendLine).toHaveBeenCalledWith(
      '[WorkshopExcerptScopeHandler] ERROR [workshop]: ' +
      'Wait for the current session save or replacement to finish before changing the room.'
    );
  });

  it('gives a send refused by the session gate its draft back, in the gate\'s words', async () => {
    persistence.isSessionOperationPending.mockReturnValue(true);
    const roomRevision = session.readRoomRevision();
    const turns = session.getSnapshot().turns;

    // A correlated send: refused by acknowledgement, which the composer answers by restoring its draft.
    await router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, {
      text: 'Alice kept her place in the queue.', submissionId: 'send-gated', roomRevision
    }) as any);
    expect(posted(MessageType.WORKSHOP_SEND_ACKNOWLEDGED).at(-1).payload)
      .toEqual({ submissionId: 'send-gated', roomRevision, accepted: false });
    expect(posted(MessageType.ERROR).at(-1).payload.message)
      .toBe('Wait for the current session save or replacement to finish before changing the room.');
    expect(posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED)).toHaveLength(0);

    // An uncorrelated send has no acknowledgement to answer: the shared restore gives its text back, trimmed.
    await router.route(message(MessageType.WORKSHOP_SEND_MESSAGE, { text: '  The Hatter waited too.  ' }) as any);
    expect(posted(MessageType.WORKSHOP_COMPOSER_DRAFT_RESTORED).at(-1).payload).toEqual({ text: 'The Hatter waited too.' });
    expect(posted(MessageType.ERROR).at(-1).payload.message)
      .toBe('Wait for the current session save or replacement to finish before changing the room.');
    expect(session.getSnapshot().turns).toEqual(turns);
  });

  it('returns a widget-owned rejection when commit meets the session-operation gate', async () => {
    persistence.isSessionOperationPending.mockReturnValue(true);

    await router.route(message(MessageType.WORKSHOP_COMMIT_WIDGET, {
      widgetId: 'gesture-playground',
      requestToken: 'commit-blocked',
      draft: {
        targetPhrase: 'she smiled',
        writerInstructions: '',
        contextText: '',
        characterNotes: '',
        sourceReferences: [],
        dictionaryMarkdown: '# Gesture Dictionary\n\nA quiet refusal.',
        menu: Array.from({ length: 4 }, (_, index) => ({
          heading: `Route ${index + 1}`,
          options: [`Option ${index + 1}.1`, `Option ${index + 1}.2`, `Option ${index + 1}.3`]
        })),
        selections: ['Option 1.1'],
        note: '',
        includeDictionaryInCommit: false
      }
    }) as any);

    expect(session.getWidgetConfig('wc-1')).toBeUndefined();
    expect(posted(MessageType.WORKSHOP_WIDGET_ACTION_RESULT).at(-1)).toMatchObject({
      source: 'extension.workshop.widget',
      payload: {
        action: 'commit',
        requestToken: 'commit-blocked',
        widgetId: 'gesture-playground',
        ok: false,
        message: expect.stringMatching(/session save or replacement/i)
      }
    });
  });

  it('does not duplicate a brief when the first host attempt fails and is retried', async () => {
    await pin();
    let rejectFirst!: (error: Error) => void;
    service.startWorkshopPersonaConversation.mockImplementationOnce(
      async () => new Promise((_resolve, reject) => {
        rejectFirst = reject;
      })
    );

    const firstAttempt = router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Start host.' }
    ) as any);
    await Promise.resolve();
    await router.route(message(
      MessageType.WORKSHOP_ADD_CONTEXT_TEXT,
      { text: 'Mara is hiding her identity.' }
    ) as any);
    rejectFirst(new Error('temporary failure'));
    await firstAttempt;

    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Retry host.' }
    ) as any);

    const retryInput = service.startWorkshopPersonaConversation.mock.calls.at(-1)![0];
    expect(retryInput.contextAttachmentsFrame).toContain('Mara is hiding her identity.');
    expect(retryInput.message).toContain('<workshop-room-catch-up>');
    expect(retryInput.message).toContain('Retry host.');
    expect(retryInput.message).not.toContain('<workshop-host-update>');
    expect(session.getSnapshot().pendingHostUpdate).toBeUndefined();
  });

  it('delivers collapsed excerpt and context updates once after a successful host turn', async () => {
    await pin();
    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Read the first version.' }
    ) as any);
    service.continueConversation.mockClear();

    await router.route(message(
      MessageType.WORKSHOP_ADD_CONTEXT_TEXT,
      { text: 'The story is a winter mystery.' }
    ) as any);
    await router.route(message(
      MessageType.WORKSHOP_SET_EXCERPT,
      {
        text: 'Second version.',
        source: { kind: 'file', sourceUri: 'file:///chapter-two.md', relativePath: 'chapter-two.md' }
      }
    ) as any);
    await router.route(message(
      MessageType.WORKSHOP_SET_EXCERPT,
      {
        text: 'Newest version.',
        source: { kind: 'file', sourceUri: 'file:///chapter-three.md', relativePath: 'chapter-three.md' }
      }
    ) as any);

    expect(session.getHostConversationId()).toBe('host-conv');
    expect(service.continueConversation).not.toHaveBeenCalled();
    expect(session.getSnapshot().pendingHostUpdate).toEqual({
      excerptVersion: 3,
      context: true
    });
    expect(posted(MessageType.WORKSHOP_TURN).at(-1).payload.turn).toMatchObject({
      artifact: 'excerpt_revision',
      excerptVersion: 3
    });

    service.continueConversation.mockRejectedValueOnce(new Error('temporary failure'));
    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Compare this revision.' }
    ) as any);
    expect(session.getSnapshot().pendingHostUpdate).toBeDefined();

    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Try the comparison again.' }
    ) as any);
    const delivered = service.continueConversation.mock.calls.at(-1)![1];
    const deliveryOptions = service.continueConversation.mock.calls.at(-1)![2];
    expect(delivered).toContain('<pinned-excerpt version="3">');
    expect(delivered).toContain('Newest version.');
    expect(delivered).not.toContain('Second version.');
    expect(delivered).toContain('The story is a winter mystery.');
    expect(deliveryOptions?.capability).toEqual(expect.objectContaining({
      catalog: 'workshopPersona'
    }));
    expect(session.getSnapshot().pendingHostUpdate).toBeUndefined();
    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('Pending host update prepared')
    );
    expect(log.appendLine).toHaveBeenCalledWith(
      expect.stringContaining('Pending host update committed')
    );

    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'One more thought.' }
    ) as any);
    expect(service.continueConversation.mock.calls.at(-1)![1]).toContain('One more thought.');
  });

  it('keeps a revision pending when its host delivery is cancelled', async () => {
    await pin();
    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Read the first version.' }
    ) as any);
    await router.route(message(
      MessageType.WORKSHOP_SET_EXCERPT,
      { text: 'A revision awaiting delivery.' }
    ) as any);
    service.continueConversation.mockImplementationOnce(
      async (_conversationId, _text, options) => new Promise((resolve) => {
        options?.signal?.addEventListener('abort', () => resolve(
          analysisResult('partial host response', { conversationId: 'host-conv' }) as any
        ));
      }) as any
    );

    const delivery = router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Compare it.' }
    ) as any);
    await Promise.resolve();
    const requestId = session.getSnapshot().activeRequestId!;
    await router.route(message(
      MessageType.CANCEL_WORKSHOP_REQUEST,
      { requestId, domain: 'workshop' }
    ) as any);
    await delivery;

    expect(session.getSnapshot().pendingHostUpdate).toEqual({
      excerptVersion: 2,
      context: false
    });
    expect(session.getSnapshot().turns.some(
      (turn) => turn.content === 'partial host response'
    )).toBe(false);
  });

  describe('session persistence routes', () => {
    const invokeStateReplacingActions = async () => {
      await router.route(message(
        MessageType.WORKSHOP_SAVE_SESSION,
        { title: 'Saved Room' }
      ) as any);
      await router.route(message(
        MessageType.WORKSHOP_OPEN_SESSION,
        { sessionId: 'saved-1' }
      ) as any);
      await router.route(message(
        MessageType.WORKSHOP_RESET_SESSION,
        { start: 'carry' }
      ) as any);
      await router.route(message(
        MessageType.WORKSHOP_RENAME_SESSION,
        { sessionId: 'saved-1', title: 'Renamed Room' }
      ) as any);
      await router.route(message(
        MessageType.WORKSHOP_DUPLICATE_SESSION,
        { sessionId: 'saved-1', title: 'Copied Room' }
      ) as any);
      await router.route(message(
        MessageType.WORKSHOP_DELETE_SESSION,
        { sessionId: 'saved-1' }
      ) as any);
    };

    it.each(['persona response', 'Context wizard'] as const)(
      'blocks state replacement during an active %s but permits list and reveal',
      async (activeKind) => {
        await pin();
        let settle!: () => void;
        let active: Promise<void>;
        if (activeKind === 'persona response') {
          service.startWorkshopPersonaConversation.mockImplementationOnce(
            async () => new Promise((resolve) => {
              settle = () => resolve(
                analysisResult('Finished.', { conversationId: 'host-conv' }) as any
              );
            })
          );
          active = router.route(message(
            MessageType.WORKSHOP_SEND_MESSAGE,
            { text: 'Keep thinking.' }
          ) as any);
        } else {
          contextAssistant.generateContext.mockImplementationOnce(
            async () => new Promise((resolve) => {
              settle = () => resolve({
                toolName: 'context_assistant',
                content: 'Wizard finished.',
                timestamp: new Date(0),
                requestedResources: []
              });
            })
          );
          active = router.route(message(
            MessageType.WORKSHOP_RUN_CONTEXT_WIZARD,
            {}
          ) as any);
        }
        await Promise.resolve();

        await invokeStateReplacingActions();
        await router.route(message(
          MessageType.WORKSHOP_LIST_SESSIONS,
          { requestId: 'allowed-list' }
        ) as any);
        await router.route(message(
          MessageType.WORKSHOP_REVEAL_SESSION,
          { sessionId: 'saved-1' }
        ) as any);

        expect(persistence.saveNamed).not.toHaveBeenCalled();
        expect(persistence.openNamed).not.toHaveBeenCalled();
        expect(persistence.resetSession).not.toHaveBeenCalled();
        expect(persistence.renameNamed).not.toHaveBeenCalled();
        expect(persistence.duplicateNamed).not.toHaveBeenCalled();
        expect(persistence.deleteNamed).not.toHaveBeenCalled();
        expect(persistence.list).toHaveBeenCalledWith(undefined, expect.any(AbortSignal));
        expect(persistence.resolveRevealPath).toHaveBeenCalledWith('saved-1');
        expect(posted(MessageType.WORKSHOP_SESSION_ACTION_RESULT).slice(0, 6).map(
          (entry) => entry.payload
        )).toEqual([
          expect.objectContaining({ action: 'save', ok: false }),
          expect.objectContaining({ action: 'open', ok: false }),
          expect.objectContaining({ action: 'new', ok: false }),
          expect.objectContaining({ action: 'rename', ok: false }),
          expect.objectContaining({ action: 'duplicate', ok: false }),
          expect.objectContaining({ action: 'delete', ok: false })
        ]);
        expect(posted(MessageType.WORKSHOP_SESSIONS_DATA).at(-1).payload.requestId)
          .toBe('allowed-list');
        expect(posted(MessageType.WORKSHOP_SESSION_ACTION_RESULT).at(-1).payload)
          .toMatchObject({ action: 'reveal', ok: true });

        settle();
        await active;
      }
    );
  });

  describe('Context wizard (Sprint 12 Phase 5)', () => {
    const runWizard = () =>
      router.route(message(MessageType.WORKSHOP_RUN_CONTEXT_WIZARD, {}) as any);

    it('uses one run-state precedence for excerpt and session-operation refusals', async () => {
      await pin();
      let finishRoom!: () => void;
      let finishWizard!: () => void;
      service.startWorkshopPersonaConversation.mockImplementationOnce(
        () => new Promise((resolve) => {
          finishRoom = () => resolve(
            analysisResult('Room reply.', { conversationId: 'host-conv' }) as any
          );
        })
      );
      contextAssistant.generateContext.mockImplementationOnce(
        () => new Promise((resolve) => {
          finishWizard = () => resolve({
            toolName: 'context_assistant',
            content: '',
            timestamp: new Date(0),
            requestedResources: []
          });
        })
      );

      const roomRun = router.route(message(
        MessageType.WORKSHOP_SEND_MESSAGE,
        { text: 'Keep thinking.' }
      ) as any);
      await Promise.resolve();
      const wizardRun = runWizard();
      await Promise.resolve();
      expect(service.startWorkshopPersonaConversation).toHaveBeenCalledTimes(1);
      expect(contextAssistant.generateContext).toHaveBeenCalledTimes(1);

      await router.route(message(MessageType.WORKSHOP_SET_EXCERPT, {
        text: 'A replacement that must wait.',
        source: { kind: 'manual' }
      }) as any);
      expect(posted(MessageType.ERROR).at(-1).payload.message).toBe(
        'A tool is still running. Wait for it to finish (or start a new session) before replacing the excerpt.'
      );

      await router.route(message(MessageType.WORKSHOP_RENAME_SESSION, {
        sessionId: 'saved-1',
        title: 'Must Wait'
      }) as any);
      expect(posted(MessageType.WORKSHOP_SESSION_ACTION_RESULT).at(-1).payload).toEqual({
        action: 'rename',
        ok: false,
        message: 'Wait for the current response to finish before you rename a saved session.'
      });

      finishRoom();
      finishWizard();
      await Promise.all([roomRun, wizardRun]);
    });

    it('routes a wizard-time excerpt refusal through the excerpt owner', async () => {
      await pin();
      let reject!: (reason: unknown) => void;
      contextAssistant.generateContext.mockReturnValueOnce(
        new Promise((_resolve, rejectRun) => { reject = rejectRun; })
      );

      const run = runWizard();
      await Promise.resolve();
      await router.route(message(MessageType.WORKSHOP_SET_EXCERPT, {
        text: 'A replacement that must wait.',
        source: { kind: 'selection' }
      }) as any);

      const refusal = 'The Context wizard is still running. Wait for it to finish or cancel it before replacing the excerpt.';
      expect(posted(MessageType.ERROR).at(-1).payload.message).toBe(refusal);
      expect(log.appendLine).toHaveBeenCalledWith(
        `[WorkshopExcerptScopeHandler] ERROR [workshop]: ${refusal}`
      );
      expect(session.getSnapshot().excerpt?.text).toBe('A pinned excerpt.');

      const requestId = posted(MessageType.STREAM_STARTED).at(-1).payload.requestId;
      await router.route(message(MessageType.CANCEL_WORKSHOP_REQUEST, {
        requestId,
        domain: 'workshop-context'
      }) as any);
      reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
      await run;
    });

    it('keeps a cancelled wizard in its slot until that run settles', async () => {
      await pin();
      let reject!: (reason: unknown) => void;
      contextAssistant.generateContext.mockReturnValueOnce(
        new Promise((_resolve, rejectRun) => { reject = rejectRun; })
      );

      const run = runWizard();
      await Promise.resolve();
      const requestId = posted(MessageType.STREAM_STARTED).at(-1).payload.requestId;
      await router.route(message(MessageType.CANCEL_WORKSHOP_REQUEST, {
        requestId,
        domain: 'workshop-context'
      }) as any);

      await runWizard();
      expect(contextAssistant.generateContext).toHaveBeenCalledTimes(1);
      expect(posted(MessageType.ERROR).at(-1).payload.message).toMatch(/already running/i);

      reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
      await run;

      expect(session.getContextAttachments()).toEqual([]);
      expect(posted(MessageType.STREAM_COMPLETE).at(-1).payload).toMatchObject({
        requestId,
        domain: 'workshop-context',
        cancelled: true
      });

      await runWizard();
      expect(contextAssistant.generateContext).toHaveBeenCalledTimes(2);
    });

    it('logs a stale Context-wizard cancellation request', async () => {
      await pin();
      let finish!: () => void;
      contextAssistant.generateContext.mockImplementationOnce(
        () => new Promise((resolve) => {
          finish = () => resolve({
            toolName: 'context_assistant',
            content: '',
            timestamp: new Date(0),
            requestedResources: []
          });
        })
      );

      const run = runWizard();
      await Promise.resolve();
      await router.route(message(MessageType.CANCEL_WORKSHOP_REQUEST, {
        requestId: 'stale-wizard-request',
        domain: 'workshop-context'
      }) as any);

      expect(log.appendLine).toHaveBeenCalledWith(
        '[WorkshopRoomHandler] Cancel ignored: stale-wizard-request (domain=workshop-context)'
      );
      finish();
      await run;
    });

    it('rejects a session reset while the Context wizard is active', async () => {
      await pin();
      let reject!: (reason: unknown) => void;
      let signal!: AbortSignal;
      contextAssistant.generateContext.mockImplementationOnce((_input: unknown, options: { signal: AbortSignal; }) => {
        signal = options.signal;
        return new Promise((_resolve, rejectRun) => { reject = rejectRun; });
      });

      const run = runWizard();
      await Promise.resolve();
      await router.route(message(MessageType.WORKSHOP_RESET_SESSION, { start: 'carry' }) as any);
      expect(signal.aborted).toBe(false);
      expect(persistence.resetSession).not.toHaveBeenCalled();
      reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
      await run;
    });
  });

  it('refuses a message until the writer chooses a path for the new room', async () => {
    await pin();
    await router.route(message(MessageType.WORKSHOP_RESET_SESSION, { start: 'carry' }) as any);
    service.startWorkshopPersonaConversation.mockClear();

    await router.route(message(
      MessageType.WORKSHOP_SEND_MESSAGE,
      { text: 'Straight into it.' }
    ) as any);

    expect(service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    expect(posted(MessageType.ERROR).at(-1)?.payload.message)
      .toContain('Choose how to start this session');
  });

  describe('message attachments — one-shot thread-artifacts (Phase 6B)', () => {
    const attachRaven = () => router.route(message(
      MessageType.WORKSHOP_ATTACH_MESSAGE_RESOURCES,
      { items: [{ group: 'characters', path: 'Characters/raven.md' }] }
    ) as any);

    it('ships staged artifacts inside one send, stamps the turn, and clears pending on success', async () => {
      await pin();
      await attachRaven();

      await router.route(message(
        MessageType.WORKSHOP_SEND_MESSAGE,
        { text: 'Does Raven read as seventeen here?' }
      ) as any);

      const [input] = service.startWorkshopPersonaConversation.mock.calls[0];
      expect(input.message).toContain('<thread-artifact id="ta-1">');
      expect(input.message).toContain('Name: raven.md');
      expect(input.message).toContain('Raven is seventeen and keeps the marked token.');
      expect(input.message.indexOf('</thread-artifact>'))
        .toBeLessThan(input.message.indexOf('WRITER MESSAGE:'));

      const userTurn = posted(MessageType.WORKSHOP_TURN)
        .map((entry) => entry.payload.turn)
        .find((turn) => turn.artifact === 'persona_message' && turn.role === 'user');
      expect(userTurn?.messageAttachments).toEqual([
        expect.objectContaining({ id: 'ta-1', label: 'raven.md' })
      ]);
      expect(session.getRoomThreadArtifactsForTurn(userTurn!.id)).toEqual([
        expect.objectContaining({
          id: 'ta-1',
          name: 'raven.md',
          content: 'Raven is seventeen and keeps the marked token.'
        })
      ]);
      expect(session.getSnapshot().pendingMessageAttachments).toHaveLength(0);
    });

    it('retains staged artifacts when the send fails, so a retry ships the same ids', async () => {
      await pin();
      await attachRaven();
      service.startWorkshopPersonaConversation.mockRejectedValueOnce(new Error('transport down'));

      await router.route(message(
        MessageType.WORKSHOP_SEND_MESSAGE,
        { text: 'First try.' }
      ) as any);

      expect(session.getSnapshot().pendingMessageAttachments).toEqual([
        expect.objectContaining({ id: 'ta-1' })
      ]);

      await router.route(message(
        MessageType.WORKSHOP_SEND_MESSAGE,
        { text: 'Second try.' }
      ) as any);

      const [retryInput] = service.startWorkshopPersonaConversation.mock.calls[1];
      expect(retryInput.message).toContain('<thread-artifact id="ta-1">');
      expect(session.getSnapshot().pendingMessageAttachments).toEqual([]);
    });

    it('never lets a deterministic quick action consume staged message attachments', async () => {
      await pin();
      await runProse();
      await attachRaven();
      const reportTurnId = session.getSnapshot().participants.toolSidecars[0].latestReportTurnId;
      service.continueConversation.mockClear();

      await router.route(message(MessageType.WORKSHOP_QUICK_ACTION, {
        toolId: 'prose',
        reportTurnId,
        label: 'Rewrite for flow'
      }) as any);

      const [, quickActionMessage] = service.continueConversation.mock.calls[0];
      expect(quickActionMessage).not.toContain('<thread-artifact');
      expect(session.getSnapshot().pendingMessageAttachments).toHaveLength(1);
    });
  });
});
