import {
  WORKSHOP_SNAPSHOT_TURN_WINDOW,
  WorkshopSessionActiveRunPersistenceError,
  WorkshopSessionService
} from '@/application/services/workshop/WorkshopSessionService';
import {
  WorkshopRoomDeliveryService
} from '@/application/services/workshop/WorkshopRoomDeliveryService';
import {
  parseWorkshopSessionStateV1,
  WorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import { WorkshopConversationBehavior } from '@messages';
import type { WorkshopCapabilityArtifactDetails } from '@shared/types/workshopCapabilities';
import { setupCoordinator } from '@/__tests__/application/services/workshop/session/WorkshopCoordinatorHarness';

const currentBehavior: WorkshopConversationBehavior = {
  interactionMode: 'conversational',
  expressionLevel: 'subtle',
  relationalDepth: 'reserved',
  carryCuesThroughSession: false,
  proactiveAssistance: true
};

const buildCompleteState = (): WorkshopSessionStateV1 => {
  let now = 1_000;
  const session = new WorkshopSessionService(() => ++now);
  session.setExcerpt({
    text: 'The first cup waits.',
    source: {
      kind: 'file',
      sourceUri: 'file:///workspace/chapters/one.md',
      relativePath: 'chapters/one.md',
      configuredResource: { group: 'chapters', path: 'chapters/one.md' }
    },
    sourceFingerprint: 'sha256:first',
    truncation: { pinnedWords: 4, totalWords: 40 }
  });
  session.recordSessionMarker('start', 'Session started at 10:00 AM.');
  session.beginPersonaMessage('host-open', 'Begin.');
  session.completeRun('host-open', 'I am here.', undefined, false, 'host-runtime-before-save', [], [{
    url: 'https://www.anthropic.com/news/claude-opus-5',
    title: 'Introducing Claude Opus 5',
    startIndex: 0,
    endIndex: 4
  }]);

  session.replaceExcerpt({
    text: 'The second cup breaks.',
    source: {
      kind: 'editor-selection',
      sourceUri: 'file:///workspace/chapters/two.md',
      relativePath: 'chapters/two.md',
      startLine: 10,
      endLine: 12
    },
    sourceFingerprint: 'sha256:second'
  });

  session.addContextAttachment({
    kind: 'file',
    origin: 'writer',
    label: 'raven.md',
    words: 4,
    content: 'Raven remembers the cup.',
    sourceUri: 'file:///workspace/Characters/raven.md',
    relativePath: 'Characters/raven.md',
    configuredResource: { group: 'characters', path: 'Characters/raven.md' },
    truncation: { keptWords: 4, totalWords: 80 }
  });
  session.addContextAttachment({
    kind: 'text',
    origin: 'wizard',
    label: 'Continuity note…',
    words: 3,
    content: 'The cup was blue.'
  });
  session.removeContextAttachment('ctx-1');

  session.addMessageAttachment({
    label: 'discarded.md',
    words: 1,
    content: 'Discarded.',
    sourceUri: 'file:///workspace/discarded.md',
    relativePath: 'discarded.md'
  });
  session.removeMessageAttachment('ta-1');
  session.addMessageAttachment({
    label: 'pending.md',
    words: 3,
    content: 'Pending exact content.',
    sourceUri: 'file:///workspace/pending.md',
    relativePath: 'pending.md',
    truncation: { keptWords: 3, totalWords: 9 }
  });

  session.beginToolRun('prose', 'prose-report');
  const report = session.completeToolReport(
    'prose-report',
    '1. Tighten the second sentence.',
    'tool-runtime-before-save',
    undefined,
    false,
    [{ key: 'finding-1', text: 'Tighten the second sentence.', ordinal: 1, priority: 'high' }]
  )!.turn;
  session.addTodoFromFinding(report.id, 'finding-1');
  session.adoptPersonaGuest('margot', 'guest-runtime-before-save', []);
  session.setChatTarget({ kind: 'personaGuest', personaId: 'margot' });
  session.beginPersonaGuestMessage('margot', 'guest-message', 'How does the voice sound?');
  session.completeRun('guest-message', 'Close and controlled.');
  session.recordSessionMarker('resume', 'Session resumed at 11:30 AM.');
  const hostDelivery = new WorkshopRoomDeliveryService(session);
  hostDelivery.commit(hostDelivery.prepare({ kind: 'host' }));

  return session.exportCommittedState();
};

describe('WorkshopSessionService committed persistence', () => {
  it('preflights a valid exported state into a deep defensive clone', () => {
    const state = buildCompleteState();
    const raw: unknown = JSON.parse(JSON.stringify(state));
    const parsed = parseWorkshopSessionStateV1(raw);

    expect(parsed).toEqual(state);
    parsed.excerpt!.text = 'Mutated parsed state.';
    parsed.turns[0].content = 'Mutated parsed turn.';
    parsed.writerSources.host[0].label = 'Mutated parsed source.';
    expect(state.excerpt!.text).toBe('The second cup breaks.');
    expect(state.turns[0].content).not.toBe('Mutated parsed turn.');
    expect(state.writerSources.host[0].label).not.toBe('Mutated parsed source.');
    expect(parsed.turns.find((turn) => turn.citations !== undefined)?.citations).toEqual([{
      url: 'https://www.anthropic.com/news/claude-opus-5',
      title: 'Introducing Claude Opus 5',
      startIndex: 0,
      endIndex: 4
    }]);
  });

  it('reopens the exact measures a host reply shared with its guest', () => {
    const session = new WorkshopSessionService(() => 1);
    session.setExcerpt({ text: 'The cup waits.', source: { kind: 'manual' } });
    const guest = { kind: 'personaGuest', personaId: 'felix' } as const;
    session.adoptPersonaGuest(guest.personaId, 'guest-before', []);
    const guestEvidence = (room: WorkshopSessionService) =>
      new WorkshopRoomDeliveryService(room).prepareJoinSnapshot(guest, 'invitation')
        .filter(turn => turn.capability)
        .map(turn => [turn.artifact, turn.capability!.publishedWithTurnId, turn.content]);
    const record = (requestId: string, operation: WorkshopCapabilityArtifactDetails['operation'],
      status: WorkshopCapabilityArtifactDetails['status'], content: string) => {
      expect(session.recordCapabilityArtifact({
        requestId, excerptVersion: session.getExcerptVersion(),
        details: { operation, status, requestSummary: operation, requestedByPersonaId: 'jill', invokedBy: { kind: 'host' } },
        result: { capability: operation, status, requestSummary: operation, content }
      })).toBeDefined();
    };
    session.beginPersonaMessage('cancelled', 'Count the nouns.');
    record('cancelled', 'measure.frequency', 'success', 'Nouns: cup × 1');
    session.abandonRun('cancelled');
    session.beginPersonaMessage('committed', 'Measure the excerpt.');
    record('committed', 'measure.stats', 'success', 'Words: 3');
    record('committed', 'measure.search', 'partial', 'cup: 1 occurrence');
    record('committed', 'measure.flags', 'rejected', 'Scope unavailable');
    expect(guestEvidence(session)).toEqual([]);

    const reply = session.completeRun('committed', 'There are three words.', undefined, false, 'host-before')!;
    const shared = [
      ['measure_stats', reply.id, 'Words: 3'],
      ['measure_search', reply.id, 'cup: 1 occurrence']
    ];
    expect(guestEvidence(session)).toEqual(shared);

    const state = parseWorkshopSessionStateV1(JSON.parse(JSON.stringify(session.exportCommittedState())));
    const restored = new WorkshopSessionService(() => 2);
    restored.hydrateCommittedState(state, { host: 'host-after', ['guest:felix']: 'guest-after' }, currentBehavior);
    expect(guestEvidence(restored)).toEqual(shared);
    expect(restored.readRoomLedger().filter(turn => turn.capability).map(turn => turn.artifact))
      .toEqual(['measure_frequency', 'measure_stats', 'measure_search', 'measure_flags']);
  });

  it('round-trips guest-origin next steps with their persona provenance', () => {
    const session = new WorkshopSessionService(() => 1);
    session.setExcerpt({ text: 'Pinned.', source: { kind: 'manual' } });
    session.adoptPersonaGuest('felix', 'felix-before-save', []);
    session.beginPersonaGuestMessage('felix', 'felix-run', 'What should change?');
    const guestTurn = session.completeRun(
      'felix-run',
      'Review.',
      undefined,
      false,
      'felix-before-save',
      [{ key: 'finding-1', ordinal: 1, text: 'Restore the breath.', priority: 'high' }]
    )!;
    session.addTodoFromFinding(guestTurn.id, 'finding-1');

    const restored = new WorkshopSessionService(() => 2);
    restored.hydrateCommittedState(
      parseWorkshopSessionStateV1(
        JSON.parse(JSON.stringify(session.exportCommittedState()))
      ),
      { ['guest:felix']: 'felix-after-save' },
      currentBehavior
    );

    expect(restored.getSnapshot().todos).toEqual([
      expect.objectContaining({
        text: 'Restore the breath.',
        source: expect.objectContaining({
          kind: 'guest_turn',
          turnId: guestTurn.id,
          personaId: 'felix',
          participantLabel: 'Felix'
        })
      })
    ]);
  });

  it('saves and reopens a guest finding promoted to a to-do through the coordinator and store', async () => {
    const { coordinator, manager, session, store } = setupCoordinator();
    await coordinator.initialize();
    session.setExcerpt({ text: 'Pinned.', source: { kind: 'manual' } });
    const conversationId = manager.startConversation('workshop_felix', 'Felix system');
    session.adoptPersonaGuest('felix', conversationId, []);
    session.beginPersonaGuestMessage('felix', 'felix-run', 'What should change?');
    const guestTurn = session.completeRun(
      'felix-run',
      'Review.',
      undefined,
      false,
      conversationId,
      [{ key: 'finding-1', ordinal: 1, text: 'Restore the breath.', priority: 'high' }]
    )!;
    manager.addMessage(conversationId, { role: 'user', content: 'What should change?' });
    manager.addMessage(conversationId, { role: 'assistant', content: 'Review.' });
    session.addTodoFromFinding(guestTurn.id, 'finding-1');

    coordinator.markDirty('guest task promoted');
    await coordinator.flush();
    expect((await store.readCurrent())?.workshop.todos[0].source.kind).toBe('guest_turn');

    const saved = await coordinator.saveNamed('Guest tasks');
    await coordinator.resetSession({ start: 'carry' });
    await coordinator.openNamed(saved.sessionId);

    expect(session.getSnapshot().todos).toEqual([
      expect.objectContaining({
        text: 'Restore the breath.',
        source: expect.objectContaining({
          kind: 'guest_turn',
          turnId: guestTurn.id,
          personaId: 'felix'
        })
      })
    ]);
  });

  it.each([
    {
      label: 'a nested collection is not an array',
      mutate: (value: unknown) => {
        (value as { contextAttachments: unknown }).contextAttachments = {};
      },
      message: 'contextAttachments must be array'
    },
    {
      label: 'a nested discriminated union has an unknown variant',
      mutate: (value: unknown) => {
        (value as { excerpt: { source: { kind: unknown } } }).excerpt.source.kind = 'cloud';
      },
      message: 'source.kind must be manual, file, or editor-selection'
    },
    {
      label: 'a counter has the wrong primitive shape',
      mutate: (value: unknown) => {
        (value as { counters: { turn: unknown } }).counters.turn = 'twelve';
      },
      message: 'counters.turn must be finite number'
    },
    {
      label: 'a nested array field has the wrong shape',
      mutate: (value: unknown) => {
        const report = (value as { turns: Array<{ actionableFindings?: unknown }> }).turns
          .find((turn) => turn.actionableFindings !== undefined)!;
        report.actionableFindings = {};
      },
      message: 'actionableFindings must be array'
    },
    {
      label: 'a persisted citation has an unsafe URL',
      mutate: (value: unknown) => {
        const report = (value as { turns: Array<{ citations?: Array<{ url: string }> }> }).turns
          .find((turn) => turn.citations !== undefined)!;
        report.citations![0].url = 'file:///private/draft';
      },
      message: 'citations[0].url must be a complete HTTP(S) URL'
    },
    {
      label: 'a participant union contains an invalid liveness value',
      mutate: (value: unknown) => {
        (value as { participants: { personaGuests: Array<{ liveness: unknown }> } })
          .participants.personaGuests[0].liveness = 'sleeping';
      },
      message: 'liveness must be live | disposed'
    },
    {
      label: 'a nested object carries an unknown extension field',
      mutate: (value: unknown) => {
        (
          value as {
            contextAttachments: Array<Record<string, unknown>>;
          }
        ).contextAttachments[0].futureBag = {};
      },
      message: 'contains unknown field futureBag'
    },
    {
      label: 'a structurally valid counter trails a minted id',
      mutate: (value: unknown) => {
        (value as { counters: { turn: number } }).counters.turn = 0;
      },
      message: 'turn counter trails'
    },
    /**
     * Sprint 13A: the aggregate always clears one slot when it fills the
     * other, so this state is unreachable through the live API — which is
     * exactly why it needs a test. The guard exists for a hand-edited or
     * corrupted checkpoint, and without this case it could be inverted or
     * dropped and nothing would fail red. A malformed state would then
     * hydrate silently, with `excerpt ?? shelvedExcerpt` quietly picking one
     * slot and ignoring the other's version.
     */
    {
      label: 'a checkpoint claims the passage is both pinned and shelved',
      mutate: (value: unknown) => {
        const state = value as { excerpt: unknown; shelvedExcerpt: unknown };
        state.shelvedExcerpt = JSON.parse(JSON.stringify(state.excerpt));
      },
      message: 'both a pinned and a shelved excerpt'
    },
    {
      label: 'the host manifest contains multiple live pins',
      mutate: (value: unknown) => {
        const state = value as WorkshopSessionStateV1;
        const livePin = state.writerSources.host.find(
          (source) => source.kind === 'pin' && source.stale !== true
        );
        if (!livePin) {
          throw new Error('Fixture no longer contains a live host pin.');
        }
        state.writerSources.host.push({ ...livePin });
      },
      message: 'multiple live host pins (count=2; excerptVersions=1,1)'
    }
  ])('rejects raw state when $label', ({ mutate, message }) => {
    const value: unknown = buildCompleteState();
    mutate(value);
    expect(() => parseWorkshopSessionStateV1(value)).toThrow(message);
  });

  /**
   * Regression: the write side validates the LIVE object, where any optional
   * capability-metadata field the persona omitted is an `undefined` member.
   * `clonePersistedJson` documents that such a member is omitted exactly as
   * JSON.stringify omits it, so the shape check has to agree — it used to
   * reject one, which failed every save (auto and manual) of a session
   * containing a `resource.read` without an explicit `endLine`.
   */
  describe('capability metadata across the durable boundary', () => {
    /** Stamp one `resource.read` capability artifact onto an existing turn. */
    const withMetadata = (metadata: Record<string, unknown>): unknown => {
      const value = buildCompleteState();
      const turn = value.turns.find((candidate) => candidate.participant === 'tool');
      if (!turn) {
        throw new Error('Fixture no longer contains a tool turn to stamp.');
      }
      turn.capability = {
        operation: 'resource.read',
        status: 'success',
        requestSummary: 'resource.read chapters/05.md',
        requestedByPersonaId: 'jill',
        invokedBy: { kind: 'host' },
        metadata
      };
      return value;
    };

    it('accepts an omitted optional field as the absent member it will be written as', () => {
      const value = withMetadata({
        group: 'chapters',
        path: 'chapters/05.md',
        startLine: 1,
        requestedEndLine: undefined,
        defaultLineWindow: true
      });

      expect(() => parseWorkshopSessionStateV1(value)).not.toThrow();
      // And it is genuinely gone from the decoded clone, not carried as null.
      const parsed = parseWorkshopSessionStateV1(value);
      const metadata = parsed.turns.find((turn) => turn.capability)!.capability!.metadata!;
      expect('requestedEndLine' in metadata).toBe(false);
      expect(metadata.defaultLineWindow).toBe(true);
    });

    it('accepts an omitted field nested deeper in the metadata bag', () => {
      const value = withMetadata({ slice: { startLine: 1, endLine: undefined } });
      expect(() => parseWorkshopSessionStateV1(value)).not.toThrow();
    });

    it('still refuses an undefined ARRAY item, which JSON would write as null', () => {
      const value = withMetadata({ partialFailures: ['timeout', undefined] });
      expect(() => parseWorkshopSessionStateV1(value)).toThrow(/would be written as null/);
    });

    it('still refuses a genuinely non-JSON metadata value', () => {
      const value = withMetadata({ startLine: Number.NaN });
      expect(() => parseWorkshopSessionStateV1(value)).toThrow('must be finite number');
    });
  });

  it('rejects unknown top-level extension bags', () => {
    const value = buildCompleteState() as unknown as Record<string, unknown>;
    value.extensions = { someday: true };
    expect(() => parseWorkshopSessionStateV1(value))
      .toThrow('contains unknown field extensions');
  });

  it('round-trips the full host-private aggregate and injects current global behavior', () => {
    const state = buildCompleteState();
    expect(state.contextAttachments[0]).toMatchObject({
      id: 'ctx-2',
      content: 'The cup was blue.'
    });
    expect(state.pendingMessageAttachments[0]).toMatchObject({
      id: 'ta-2',
      content: 'Pending exact content.',
      sourceUri: 'file:///workspace/pending.md'
    });
    expect(state.excerpt).toMatchObject({
      sourceFingerprint: 'sha256:second',
      source: {
        kind: 'editor-selection',
        sourceUri: 'file:///workspace/chapters/two.md'
      }
    });
    expect(state.revisions).toMatchObject({
      excerpt: 2,
      pendingExcerpt: 2,
      pendingContext: 3
    });
    expect(state.participants).toMatchObject({
      host: { personaId: 'jill', conversationKey: 'host' },
      toolSidecars: [{
        toolId: 'prose',
        conversationKey: 'tool:prose'
      }],
      personaGuests: [{
        personaId: 'margot',
        conversationKey: 'guest:margot',
        liveness: 'live'
      }],
      chatTarget: { kind: 'personaGuest', personaId: 'margot' }
    });
    expect(state.turns.map((turn) => turn.artifact)).toEqual(expect.arrayContaining([
      'session_start',
      'session_resume',
      'excerpt_revision',
      'context_change',
      'tool_report',
      'persona_message'
    ]));
    expect(JSON.stringify(state)).not.toContain('runtime-before-save');

    const restored = new WorkshopSessionService(() => 50_000);
    const result = restored.hydrateCommittedState(
      state,
      {
        host: 'host-runtime-after-open',
        ['tool:prose']: 'tool-runtime-after-open',
        ['guest:margot']: 'guest-runtime-after-open'
      },
      currentBehavior
    );

    expect(result).toEqual({
      discardedConversationIds: [],
      degradedConversationKeys: [],
      normalizations: [],
      recoveryNotices: []
    });
    expect(restored.getHostConversationId()).toBe('host-runtime-after-open');
    expect(restored.getToolSidecarConversationId('prose')).toBe('tool-runtime-after-open');
    expect(restored.getPersonaGuestConversationId('margot')).toBe('guest-runtime-after-open');
    expect(restored.getConversationBehavior()).toEqual(currentBehavior);
    expect(restored.exportCommittedState()).toEqual({
      ...state,
      // Current global behavior is deliberately absent from the durable state,
      // so exporting after hydrate reproduces the same product checkpoint.
      lastCommittedPersonaBehavior: state.lastCommittedPersonaBehavior
    });

    // activeHostPin must point into the restored host manifest, not a detached
    // clone: committing the pending pin stales the old row in place.
    restored.commitPendingHostUpdates(restored.collectPendingHostUpdates()!);
    expect(restored.collectWriterSources({ kind: 'host' }).filter((source) => source.kind === 'pin'))
      .toEqual([
        expect.objectContaining({ excerptVersion: 1, stale: true }),
        expect.objectContaining({ excerptVersion: 2 })
      ]);

    expect(restored.addContextAttachment({
      kind: 'text',
      origin: 'writer',
      label: 'Next…',
      words: 1,
      content: 'Next.'
    })).toMatchObject({ ok: true, attachment: { id: 'ctx-3' } });
    expect(restored.addMessageAttachment({
      label: 'next.md',
      words: 1,
      content: 'Next.',
      relativePath: 'next.md'
    })).toMatchObject({ ok: true, attachment: { id: 'ta-3' } });
  });

  it('stamps the host principal on pre-13C capability artifacts during hydration', () => {
    const state = buildCompleteState();
    const toolTurn = state.turns.find((turn) => turn.participant === 'tool');
    if (!toolTurn) {
      throw new Error('Fixture no longer contains a tool turn to stamp.');
    }
    // A checkpoint written before Sprint 13C: capability provenance without an
    // invoking principal. The host was the only possible invoker back then.
    toolTurn.capability = {
      operation: 'dictionary.lookup',
      status: 'success',
      requestSummary: 'liminal',
      requestedByPersonaId: 'jill'
    } as unknown as NonNullable<typeof toolTurn.capability>;

    const restored = new WorkshopSessionService(() => 50_000);
    const result = restored.hydrateCommittedState(state, {}, currentBehavior);

    expect(result.normalizations).toContain('defaulted-capability-principal');
    const hydrated = restored.exportCommittedState().turns
      .find((turn) => turn.capability)!;
    expect(hydrated.capability!.invokedBy).toEqual({ kind: 'host' });
  });

  it('records proactive assistance as off on historical behavior stamps', () => {
    const state = buildCompleteState();
    const stampedTurn = state.turns.find((turn) => turn.behavior !== undefined);
    if (!stampedTurn?.behavior) {
      throw new Error('Fixture no longer contains a behavior-stamped turn.');
    }
    delete (stampedTurn.behavior as Partial<typeof stampedTurn.behavior>).proactiveAssistance;

    expect(() => parseWorkshopSessionStateV1(state)).not.toThrow();
    const restored = new WorkshopSessionService(() => 50_000);
    const result = restored.hydrateCommittedState(state, {}, currentBehavior);

    expect(result.normalizations).toContain('defaulted-proactive-assistance');
    expect(restored.exportCommittedState().turns.find((turn) => turn.id === stampedTurn.id)?.behavior)
      .toMatchObject({ proactiveAssistance: false });
  });

  it('never relabels an already-stamped guest principal during hydration (review #10)', () => {
    const state = buildCompleteState();
    const toolTurn = state.turns.find((turn) => turn.participant === 'tool');
    if (!toolTurn) {
      throw new Error('Fixture no longer contains a tool turn to stamp.');
    }
    toolTurn.capability = {
      operation: 'dictionary.lookup',
      status: 'success',
      requestSummary: 'liminal',
      requestedByPersonaId: 'margot',
      invokedBy: { kind: 'personaGuest', personaId: 'margot' }
    };

    const restored = new WorkshopSessionService(() => 50_000);
    const result = restored.hydrateCommittedState(state, {}, currentBehavior);

    // A regression to always-stamp would relabel guest evidence as host —
    // silently defeating the privacy guarantee on the next save/load.
    expect(result.normalizations).not.toContain('defaulted-capability-principal');
    const hydrated = restored.exportCommittedState().turns
      .find((turn) => turn.capability)!;
    expect(hydrated.capability!.invokedBy).toEqual({ kind: 'personaGuest', personaId: 'margot' });
  });

  it('drops legacy delivery cursors and heads missing room offsets during hydration', () => {
    const state = buildCompleteState();
    const headTurnId = state.turns.at(-1)!.id;
    delete state.participants.host.lastSeenRoomTurnId;
    state.participants.toolSidecars[0].deliveredToHostThroughTurnId =
      state.participants.toolSidecars[0].latestReportTurnId;
    const guest = state.participants.personaGuests[0];
    delete guest.lastSeenRoomTurnId;
    guest.lastSeenHostTurnId = state.turns[0].id;
    guest.deliveredToHostThroughTurnId = state.turns[1].id;

    const restored = new WorkshopSessionService(() => 50_000);
    const result = restored.hydrateCommittedState(state, {
      host: 'restored-host',
      ['tool:prose']: 'restored-tool',
      ['guest:margot']: 'restored-guest'
    }, currentBehavior);
    const normalized = restored.exportCommittedState();

    expect(result.normalizations).toEqual(expect.arrayContaining([
      'discarded-legacy-delivery-cursors',
      'headed-missing-room-offsets'
    ]));
    expect(normalized.participants.host.lastSeenRoomTurnId).toBe(headTurnId);
    expect(normalized.participants.personaGuests[0].lastSeenRoomTurnId).toBe(headTurnId);
    expect(normalized.participants.toolSidecars[0])
      .not.toHaveProperty('deliveredToHostThroughTurnId');
    expect(normalized.participants.personaGuests[0]).not.toHaveProperty('lastSeenHostTurnId');
    expect(normalized.participants.personaGuests[0])
      .not.toHaveProperty('deliveredToHostThroughTurnId');
  });

  it('leaves absent offsets absent for participants that retain no conversation (ADR 2026-09-30)', () => {
    const state = buildCompleteState();
    // An unbound host has read nothing; a disposed guest reads nothing again
    // until a re-invitation adopts a fresh offset at its join.
    delete state.participants.host.conversationKey;
    delete state.participants.host.lastSeenRoomTurnId;
    state.writerSources.host = [];
    delete state.revisions.pendingExcerpt;
    delete state.revisions.pendingContext;
    state.participants.personaGuests = state.participants.personaGuests.map((guest) => ({
      personaId: guest.personaId,
      liveness: 'disposed' as const
    }));
    state.writerSources.guests = [];
    state.participants.chatTarget = { kind: 'host' };
    state.retainedHistoryMarks = (state.retainedHistoryMarks ?? [])
      .filter((mark) => mark.conversationKey.startsWith('tool:'));

    const restored = new WorkshopSessionService(() => 50_000);
    const result = restored.hydrateCommittedState(state, {
      ['tool:prose']: 'restored-tool'
    }, currentBehavior);
    const hydrated = restored.exportCommittedState();

    expect(result.normalizations).not.toContain('headed-missing-room-offsets');
    expect(hydrated.participants.host.lastSeenRoomTurnId).toBeUndefined();
    expect(hydrated.participants.personaGuests[0].lastSeenRoomTurnId).toBeUndefined();
    // The fresh host's first run therefore receives the whole room as catch-up.
    expect(restored.readRoomDeliveryState({ kind: 'host' }).lastSeenRoomTurnId).toBeUndefined();
  });

  it('rejects capability publication that does not point to its participant reply', () => {
    const state = buildCompleteState();
    const capabilityTurn = state.turns.find((turn) => turn.artifact === 'tool_report')!;
    capabilityTurn.capability = {
      operation: 'analysis.run',
      status: 'success',
      requestSummary: 'Continuity',
      requestedByPersonaId: 'jill',
      invokedBy: { kind: 'host' },
      publishedWithTurnId: state.turns[0].id
    };

    expect(() => parseWorkshopSessionStateV1(state))
      .toThrow(`capability ${capabilityTurn.id} has an invalid publication response`);
  });

  it('exports defensively and hydrates from defensive clones', () => {
    const source = buildCompleteState();
    const originalText = source.excerpt!.text;
    source.excerpt!.text = 'Mutated exported state.';
    source.writerSources.host[0].label = 'Mutated manifest.';

    const fresh = buildCompleteState();
    expect(fresh.excerpt!.text).toBe(originalText);
    expect(fresh.writerSources.host[0].label).not.toBe('Mutated manifest.');

    const restored = new WorkshopSessionService(() => 9);
    restored.hydrateCommittedState(
      fresh,
      {
        host: 'host-new',
        ['tool:prose']: 'tool-new',
        ['guest:margot']: 'guest-new'
      },
      currentBehavior
    );
    fresh.excerpt!.text = 'Mutated after hydrate.';
    fresh.contextAttachments[0].content = 'Mutated context.';
    fresh.turns[0].content = 'Mutated turn.';
    fresh.todos[0].source.findingText = 'Mutated task source.';

    const roundTrip = restored.exportCommittedState();
    expect(roundTrip.excerpt!.text).toBe(originalText);
    expect(roundTrip.contextAttachments[0].content).toBe('The cup was blue.');
    expect(roundTrip.turns[0].content).not.toBe('Mutated turn.');
    expect(roundTrip.todos[0].source.findingText).toBe('Tighten the second sentence.');
  });

  it('refuses an active run rather than exporting mismatched product and provider state', () => {
    const session = new WorkshopSessionService(() => 1);
    session.setExcerpt({ text: 'Pinned.', source: { kind: 'manual' } });
    session.beginPersonaMessage('active', 'This provider turn has not committed.');

    expect(() => session.exportCommittedState())
      .toThrow(WorkshopSessionActiveRunPersistenceError);
  });

  it('degrades missing or duplicate bindings per participant and repairs the target', () => {
    const state = buildCompleteState();
    state.participants.chatTarget = { kind: 'tool', toolId: 'prose' };
    const restored = new WorkshopSessionService(() => 1);

    const result = restored.hydrateCommittedState(
      state,
      {
        // Duplicate runtime ids are not a valid logical remap; both
        // participants fail closed. The guest binding is missing outright.
        host: 'duplicate-runtime',
        ['tool:prose']: 'duplicate-runtime'
      },
      currentBehavior
    );

    expect(result.degradedConversationKeys).toEqual([
      'host',
      'tool:prose',
      'guest:margot'
    ]);
    expect(restored.getHostConversationId()).toBeUndefined();
    expect(restored.getToolSidecarConversationId('prose')).toBeUndefined();
    expect(restored.getPersonaGuestConversationId('margot')).toBeUndefined();
    expect(restored.getChatTarget()).toEqual({ kind: 'host' });
    expect(restored.getSnapshot().pendingHostUpdate).toBeUndefined();
    expect(restored.getSnapshot().participants.personaGuests).toEqual([
      expect.objectContaining({ personaId: 'margot', liveness: 'disposed', hasConversation: false })
    ]);
    expect(restored.collectWriterSources({ kind: 'host' })).toEqual([
      // Standing context is derived live even before a fresh host exists.
      expect.objectContaining({ kind: 'attachment', label: 'Continuity note…' })
    ]);
    expect(restored.collectWriterSources({ kind: 'tool', toolId: 'prose' })).toEqual([]);
    expect(restored.collectWriterSources({ kind: 'personaGuest', personaId: 'margot' })).toEqual([]);
  });

  it('validates completely before replacing the live aggregate', () => {
    const session = new WorkshopSessionService(() => 1);
    session.setExcerpt({ text: 'Live state.', source: { kind: 'manual' } });
    session.recordSessionMarker('start', 'Live marker.');
    const before = session.exportCommittedState();
    const invalid = buildCompleteState();
    invalid.counters.turn = 0;

    expect(() => session.hydrateCommittedState(invalid, {}, currentBehavior))
      .toThrow('turn counter trails');
    expect(session.exportCommittedState()).toEqual(before);
  });

  it('does not partially hydrate when the final collaborator preparation fails', () => {
    const session = new WorkshopSessionService(() => 90_000);
    session.hydrateCommittedState(
      buildCompleteState(),
      {
        host: 'live-host',
        ['tool:prose']: 'live-tool',
        ['guest:margot']: 'live-guest'
      },
      currentBehavior
    );
    const before = session.exportCommittedState();
    const incoming = buildCompleteState();
    incoming.excerpt!.text = 'Incoming passage.';
    incoming.turns[0].content = 'Incoming turn.';
    incoming.todos[0].text = 'Incoming task.';
    incoming.participants.chatTarget = { kind: 'host' };
    incoming.counters.widgetConfig = 12;
    incoming.counters.standingDirective = 14;

    const roster = (
      session as unknown as {
        participantRoster: { prepareState: (...args: unknown[]) => unknown };
      }
    ).participantRoster;
    jest.spyOn(roster, 'prepareState').mockImplementation(() => {
      throw new Error('roster preparation failed');
    });

    expect(() => session.hydrateCommittedState(
      incoming,
      {
        host: 'incoming-host',
        ['tool:prose']: 'incoming-tool',
        ['guest:margot']: 'incoming-guest'
      },
      currentBehavior
    )).toThrow('roster preparation failed');
    expect(session.exportCommittedState()).toEqual(before);
  });

  it('preserves skipped monotonic counters instead of inferring them from surviving rows', () => {
    const state = buildCompleteState();
    state.counters = {
      attachment: 41,
      threadArtifact: 70,
      turn: 50,
      todo: 60
    };
    const report = state.turns.find((turn) => turn.artifact === 'tool_report')!;
    report.actionableFindings!.push({
      key: 'finding-2',
      text: 'Keep the cup visible.',
      ordinal: 2,
      priority: 'medium'
    });
    const restored = new WorkshopSessionService(() => 80_000);
    restored.hydrateCommittedState(
      state,
      {
        host: 'host-new',
        ['tool:prose']: 'tool-new',
        ['guest:margot']: 'guest-new'
      },
      currentBehavior
    );

    expect(restored.recordSessionMarker('resume', 'Later.').id)
      .toMatch(/^turn-51-system-/);
    expect(restored.addContextAttachment({
      kind: 'text',
      origin: 'writer',
      label: 'Counter…',
      words: 1,
      content: 'Counter.'
    })).toMatchObject({ ok: true, attachment: { id: 'ctx-42' } });
    expect(restored.addMessageAttachment({
      label: 'counter.md',
      words: 1,
      content: 'Counter.',
      relativePath: 'counter.md'
    })).toMatchObject({ ok: true, attachment: { id: 'ta-71' } });
    expect(restored.addTodoFromFinding(report.id, 'finding-2').id)
      .toMatch(/^todo-61-/);
  });

  it('exports and restores the full ledger even when the webview projection is windowed', () => {
    const session = new WorkshopSessionService(() => 1);
    const storedTurns = WORKSHOP_SNAPSHOT_TURN_WINDOW + 5;
    for (let index = 0; index < storedTurns; index += 1) {
      session.recordSessionMarker(index === 0 ? 'start' : 'resume', `Marker ${index}.`);
    }

    expect(session.getSnapshot().turns).toHaveLength(WORKSHOP_SNAPSHOT_TURN_WINDOW);
    const state = session.exportCommittedState();
    expect(state.turns).toHaveLength(storedTurns);
    const restored = new WorkshopSessionService(() => 2);
    restored.hydrateCommittedState(state, {}, currentBehavior);
    expect(restored.exportCommittedState().turns).toHaveLength(storedTurns);
    expect(restored.exportCommittedState().turns[0].content).toBe('Marker 0.');
  });

  it('round-trips host-private room artifact bodies without exposing them in the snapshot', () => {
    const session = new WorkshopSessionService(() => 1);
    session.setSessionScope('open');
    const staged = session.addMessageAttachment({
      label: 'mara.md',
      words: 5,
      content: 'Mara turns the mug once before answering.'
    });
    if (!staged.ok) {
      throw new Error('Expected the room-artifact fixture to stage.');
    }
    const writerTurn = session.beginPersonaMessage(
      'host-run',
      'Use this reference.',
      [{ id: staged.attachment.id, label: staged.attachment.label, words: 5 }]
    );
    session.completeRun('host-run', 'I will use it.', undefined, false, 'host-before-save');
    session.recordRoomThreadArtifacts(writerTurn.id, [{
      id: staged.attachment.id,
      name: 'mara.md',
      content: 'Mara turns the mug once before answering.'
    }]);
    session.commitMessageAttachments([staged.attachment.id]);

    expect(JSON.stringify(session.getSnapshot()))
      .not.toContain('Mara turns the mug once before answering.');
    const state = parseWorkshopSessionStateV1(
      JSON.parse(JSON.stringify(session.exportCommittedState()))
    );
    expect(state.threadArtifacts).toEqual([
      expect.objectContaining({ id: 'ta-1', turnId: writerTurn.id })
    ]);

    const restored = new WorkshopSessionService(() => 2);
    restored.hydrateCommittedState(
      state,
      { host: 'host-after-save' },
      currentBehavior
    );
    expect(restored.getRoomThreadArtifactsForTurn(writerTurn.id)).toEqual([{
      id: 'ta-1',
      turnId: writerTurn.id,
      name: 'mara.md',
      content: 'Mara turns the mug once before answering.'
    }]);
  });

  it('refuses to publish a room artifact against a private direct-tool turn', () => {
    const session = new WorkshopSessionService(() => 1);
    session.setExcerpt({ text: 'Pinned.', source: { kind: 'manual' } });
    session.beginToolRun('prose', 'report-run');
    session.completeToolReport('report-run', 'Report.', 'prose-conv');
    const privateTurn = session.beginDirectToolMessage(
      'prose',
      'private-run',
      'Private follow-up.',
      [{ id: 'ta-1', label: 'private.md', words: 1 }]
    );
    session.completeRun('private-run', 'Private answer.');

    expect(() => session.recordRoomThreadArtifacts(privateTurn.id, [{
      id: 'ta-1',
      name: 'private.md',
      content: 'Private body.'
    }])).toThrow(/private turn/);
  });

  it('rejects blank markers and persists deterministic start/resume dividers', () => {
    let now = 10;
    const session = new WorkshopSessionService(() => ++now);
    expect(() => session.recordSessionMarker('start', '  ')).toThrow('cannot be blank');

    const start = session.recordSessionMarker('start', 'Started.');
    const resume = session.recordSessionMarker('resume', 'Resumed.');
    expect([start, resume]).toEqual([
      expect.objectContaining({
        id: 'turn-1-system-11',
        kind: 'divider',
        participant: 'session',
        artifact: 'session_start',
        content: 'Started.',
        timestamp: 12
      }),
      expect.objectContaining({
        id: 'turn-2-system-13',
        kind: 'divider',
        participant: 'session',
        artifact: 'session_resume',
        content: 'Resumed.',
        timestamp: 14
      })
    ]);
    expect(session.exportCommittedState().turns).toEqual([start, resume]);
  });
});
