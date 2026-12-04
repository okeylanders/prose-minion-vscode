/**
 * The session-owned widget-config spine (ADR 2026-07-22 decisions 5–6):
 * `wc-N` minting, clone lineage, commit linkage, the shared `ta-N` counter,
 * snapshot exposure, reset, and the frozen-V1 export → hydrate round-trip
 * (including the absent-hydrates-empty path for pre-widget checkpoints).
 */

import {
  WorkshopSessionService
} from '@/application/services/workshop/WorkshopSessionService';
import {
  assertCurrentWorkshopSessionStateV1,
  parseWorkshopSessionStateV1
} from '@/application/services/workshop/WorkshopSessionStateV1';
import {
  normalizeWorkshopSessionCheckpointForHydration
} from '@/application/services/workshop/WorkshopSessionCheckpointNormalization';
import {
  DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR,
  WorkshopCreativeVariationsRecommendationSeed,
  WorkshopGesturePlaygroundDraft,
  WorkshopGesturePlaygroundRecommendationSeed,
  WorkshopGesturePlaygroundWidgetConfigSnapshot,
  WorkshopLexicalGravityDraft,
  WorkshopLexicalGravityWidgetConfigSnapshot,
  WorkshopThreadArtifactWidgetCommit,
  WorkshopWidgetConfigSnapshot,
  WorkshopWidgetRecommendation
} from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import {
  builtInLexicalGravityLens
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityLenses';
import {
  lexicalGravityConfigKey
} from '@/application/services/workshop/widgets/lexicalGravity/LexicalGravityConfigCodec';

const oversizedContextAttachmentId = `ctx-${'9'.repeat(500)}`;

const gestureConfig = (
  config: WorkshopWidgetConfigSnapshot | undefined
): WorkshopGesturePlaygroundWidgetConfigSnapshot => {
  if (config?.widgetId !== 'gesture-playground') {
    throw new Error('Expected Gesture Playground config');
  }
  return config;
};

const gestureSeed = (
  recommendation: WorkshopWidgetRecommendation | undefined
): WorkshopGesturePlaygroundRecommendationSeed => {
  if (recommendation?.widgetId !== 'gesture-playground' || !recommendation.seed) {
    throw new Error('Expected Gesture Playground recommendation seed');
  }
  return recommendation.seed;
};

const creativeSeed = (
  recommendation: WorkshopWidgetRecommendation | undefined
): WorkshopCreativeVariationsRecommendationSeed => {
  if (recommendation?.widgetId !== 'creative-variations' || !recommendation.seed) {
    throw new Error('Expected Creative Variations recommendation seed');
  }
  return recommendation.seed;
};

const lexicalConfig = (
  config: WorkshopWidgetConfigSnapshot | undefined
): WorkshopLexicalGravityWidgetConfigSnapshot => {
  if (config?.widgetId !== 'lexical-gravity') {
    throw new Error('Expected Lexical Gravity config');
  }
  return config;
};

const lexicalDraft = (): WorkshopLexicalGravityDraft => ({
  lensSlug: 'photography',
  applicationMode: 'interpret',
  evidenceMode: 'blend',
  weight: 60,
  reach: 2,
  metaphorPull: false,
  resolvedLens: builtInLexicalGravityLens('photography')!
});

const threadArtifactCommit = (
  commit: import('@messages').WorkshopTurnWidgetCommit | undefined
): WorkshopThreadArtifactWidgetCommit => {
  if (commit?.rail !== 'thread-artifact') {
    throw new Error('Expected thread-artifact widget commit');
  }
  return commit;
};

const draft = (overrides: Partial<WorkshopGesturePlaygroundDraft> = {}): WorkshopGesturePlaygroundDraft => ({
  targetPhrase: 'she smiled',
  writerInstructions: 'Keep the reaction private.',
  contextText: 'He set the mug down. She smiled.',
  characterNotes: 'Mara — guarded.',
  sourceReferences: [],
  dictionaryMarkdown: '# Gesture Dictionary\n\nA private deflection.',
  menu: [
    {
      heading: 'Delay the answer',
      options: ['Her gaze snagged', 'The smile arrived late', 'The answer waited']
    },
    {
      heading: 'Move it into the hands',
      options: ['She turned her mug a quarter-turn, then back', 'Her thumb found the seam', 'The spoon went still']
    },
    {
      heading: 'Let the observer read it',
      options: ['He knew that quiet', 'He mistook it for ease', 'The delay told him enough']
    },
    {
      heading: 'Use the room',
      options: ['The kettle clicked', 'Silence took the chair', 'The doorway stayed open']
    }
  ],
  selections: ['She turned her mug a quarter-turn, then back'],
  note: 'keep it small',
  includeDictionaryInCommit: false,
  ...overrides
});

const richRecommendation = (): WorkshopWidgetRecommendation => ({
  widgetId: 'gesture-playground',
  seed: {
    targetPhrase: 'she smiled',
    writerInstructions:
      'Preserve the defensive deflection. Avoid stock smile language and explore the mug as displaced action.',
    contextText:
      'Mara turned the cooling mug between her palms. “That is one version of it.” She smiled without looking up.',
    characterNotes:
      'Mara is cornered but refuses to offer a clean reaction. Her restraint is deliberate, and the mug gives the pressure somewhere physical to go.',
    sourceReferences: [
      { kind: 'active-excerpt' },
      { kind: 'context-attachment', attachmentId: 'ctx-2' }
    ]
  }
});

const creativeRecommendation = (): WorkshopWidgetRecommendation => ({
  widgetId: 'creative-variations',
  seed: {
    subjectText: 'Mara turned the mug until the chipped handle faced the wall.',
    contextText: 'Nate waited across the table without repeating the invitation.',
    sourceReferences: [
      { kind: 'active-excerpt' },
      { kind: 'context-attachment', attachmentId: 'ctx-2' }
    ],
    mustSurvive: 'Mara refuses without saying no.',
    mustNotChange: 'Keep close third person and the chipped mug.',
    aim: '',
    distance: 'tail',
    requestedCount: 4
  }
});

describe('WorkshopSessionService — widget configs', () => {
  let clock: number;
  let session: WorkshopSessionService;

  beforeEach(() => {
    clock = 0;
    session = new WorkshopSessionService(() => ++clock);
  });

  it('mints monotonic wc-N ids, revision 1, and defensive clones', () => {
    const first = session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const second = session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    expect(first.id).toBe('wc-1');
    expect(second.id).toBe('wc-2');
    expect(first.revision).toBe(1);
    // Mutating the returned clone must not touch the stored config.
    gestureConfig(first).draft.selections.push('sneaky');
    gestureConfig(first).draft.sourceReferences.push({
      kind: 'context-attachment',
      attachmentId: 'ctx-99'
    });
    expect(gestureConfig(session.getWidgetConfig('wc-1')).draft.selections).toHaveLength(1);
    expect(gestureConfig(session.getWidgetConfig('wc-1')).draft.sourceReferences).toEqual([]);
  });

  it('records clone lineage without retiring the source config', () => {
    const original = session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const clone = session.createWidgetConfig({
      widgetId: 'gesture-playground',
      draft: draft({ note: 'louder this time' }),
      clonedFromConfigId: original.id
    });
    expect(clone.clonedFromConfigId).toBe('wc-1');
    expect(session.getWidgetConfig('wc-1')).toBeDefined();
    expect(gestureConfig(session.getWidgetConfig('wc-2')).draft.note).toBe('louder this time');
  });

  it('shares the ta-N counter with message attachments — ids never collide', () => {
    session.addMessageAttachment({ label: 'notes.md', words: 5, content: 'notes' });
    const widgetArtifactId = session.mintWidgetArtifactId();
    expect(widgetArtifactId).toBe('ta-2');
  });

  it('stamps commit linkage and exposes only bounded config summaries in the snapshot', () => {
    session.setSessionScope('open');
    const config = session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const artifactId = session.mintWidgetArtifactId();
    const turn = session.beginPersonaMessage('req-1', 'For “she smiled”…', undefined, {
      widgetId: 'gesture-playground',
      widgetConfigId: config.id,
      rail: 'thread-artifact',
      artifactId,
      selectionCount: 1
    });
    expect(turn.widgetCommit).toEqual(expect.objectContaining({
      widgetConfigId: 'wc-1',
      artifactId: 'ta-1',
      rail: 'thread-artifact'
    }));
    session.completeRun('req-1', 'Took the beat again.');
    session.recordWidgetCommit(config.id, { turnId: turn.id, artifactId });

    const snapshot = session.getSnapshot();
    expect(snapshot.widgetConfigs).toHaveLength(1);
    expect(snapshot.widgetConfigs[0]).toEqual(expect.objectContaining({
      id: 'wc-1',
      committedTurnId: turn.id,
      artifactId: 'ta-1',
      targetPhrase: 'she smiled',
      selectionCount: 1
    }));
    expect(snapshot.widgetConfigs[0]).not.toHaveProperty('draft');
    expect(gestureConfig(session.getWidgetConfig('wc-1')).draft.dictionaryMarkdown).toContain(
      'Gesture Dictionary'
    );
    expect(snapshot.turns.at(-2)?.widgetCommit?.widgetConfigId).toBe('wc-1');
  });

  it('throws when stamping linkage on an unknown config', () => {
    expect(() => session.recordWidgetCommit('wc-9', { turnId: 't', artifactId: 'ta-1' }))
      .toThrow(/Unknown widget config/);
  });

  it('round-trips configs, counters, and turn decoration through V1 state', () => {
    session.setSessionScope('open');
    const config = session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const artifactId = session.mintWidgetArtifactId();
    const turn = session.beginPersonaMessage('req-1', 'commit message', undefined, {
      widgetId: 'gesture-playground',
      widgetConfigId: config.id,
      rail: 'thread-artifact',
      artifactId,
      selectionCount: 1
    });
    session.completeRun('req-1', 'reply');
    session.recordWidgetCommit(config.id, { turnId: turn.id, artifactId });

    const state = session.exportCommittedState();
    expect(state.counters.widgetConfig).toBe(1);
    expect(state.widgetConfigs).toHaveLength(1);

    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(state, {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    expect(restored.getWidgetConfig('wc-1')!.draft).toEqual(draft());
    // The counter survives, so the next mint cannot collide with history.
    expect(restored.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() }).id)
      .toBe('wc-2');
    const restoredTurns = restored.getSnapshot().turns;
    expect(threadArtifactCommit(
      restoredTurns.find((candidate) => candidate.id === turn.id)?.widgetCommit
    ).artifactId)
      .toBe('ta-1');
  });

  it('preserves a pre-turn Gesture retry token from prior Workshop chats', () => {
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });

    const state = parseWorkshopSessionStateV1(session.exportCommittedState());
    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(state, {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);

    const retryToken = restored.getWidgetConfig('wc-1');
    expect(retryToken).toEqual(expect.objectContaining({ widgetId: 'gesture-playground' }));
    expect(retryToken).not.toHaveProperty('committedTurnId');
    expect(retryToken).not.toHaveProperty('artifactId');
  });

  it('round-trips a current Lexical Gravity grammar through V1 session state', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'lexical-gravity', draft: lexicalDraft() });
    const state = parseWorkshopSessionStateV1(session.exportCommittedState());

    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(state, {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);

    expect(lexicalConfig(restored.getWidgetConfig('wc-1')).draft).toEqual(lexicalDraft());
  });

  it('rejects widget semantic corruption after normalization and before live mutation', () => {
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const before = session.exportCommittedState();

    const incoming = new WorkshopSessionService(() => 10_000);
    incoming.setSessionScope('open');
    incoming.createWidgetConfig({ widgetId: 'lexical-gravity', draft: lexicalDraft() });
    const state = incoming.exportCommittedState();
    const persistedDraft = lexicalConfig(state.widgetConfigs![0]).draft;
    persistedDraft.preview = {
      version: 2,
      configKey: lexicalGravityConfigKey(persistedDraft),
      sourceText: 'The room waited.',
      semanticPositions: [{
        element: 'the room',
        roleId: 'unknown-role',
        axisId: null,
        axisPosition: null,
        significance: 'The room holds the pressure.'
      }],
      selectedDynamicId: null,
      openEntailment: null,
      text: 'The room waited.'
    };

    const decoded = parseWorkshopSessionStateV1(state);
    expect(() => session.hydrateCommittedState(
      decoded,
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    )).toThrow(/roleId.*selected lens/);
    expect(session.exportCommittedState()).toEqual(before);
  });

  it('recovers an exact pre-v2 Lexical Gravity word field without inventing grammar', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'lexical-gravity', draft: lexicalDraft() });
    const state = session.exportCommittedState();
    const persistedDraft = state.widgetConfigs![0].draft as unknown as Record<string, unknown>;
    delete persistedDraft.applicationMode;
    delete persistedDraft.evidenceMode;
    const persistedLens = persistedDraft.resolvedLens as Record<string, unknown>;
    persistedLens.version = 1;
    delete persistedLens.logic;

    const restored = new WorkshopSessionService(() => 10_000);
    const result = restored.hydrateCommittedState(
      parseWorkshopSessionStateV1(state),
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    );

    expect(result.normalizations).toContain('recovered-widget-lexical-gravity-v1');
    expect(result.recoveryNotices).toHaveLength(1);
    expect(lexicalConfig(restored.getWidgetConfig('wc-1')).draft).toMatchObject({
      applicationMode: 'lexical',
      evidenceMode: 'blend',
      resolvedLens: { version: 1 }
    });
  });

  it('does not partially hydrate the committed aggregate when ledger preparation fails', () => {
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const before = session.exportCommittedState();

    const incoming = new WorkshopSessionService(() => 10_000);
    incoming.setSessionScope('open');
    incoming.createWidgetConfig({
      widgetId: 'gesture-playground',
      draft: draft({ targetPhrase: 'incoming state' })
    });
    const state = incoming.exportCommittedState();
    const ledger = (
      session as unknown as {
        widgetConfigLedger: { prepareState: (...args: unknown[]) => unknown };
      }
    ).widgetConfigLedger;
    jest.spyOn(ledger, 'prepareState').mockImplementation(() => {
      throw new Error('clone failed');
    });

    expect(() => session.hydrateCommittedState(
      state,
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    )).toThrow('clone failed');
    expect(session.exportCommittedState()).toEqual(before);
  });

  it('round-trips the complete persona recommendation seed through V1 state', () => {
    session.setSessionScope('open');
    session.beginPersonaMessage('req-1', 'Help me reconsider this reaction.');
    const turn = session.completeRun(
      'req-1',
      'The smile is doing defensive work.',
      undefined,
      false,
      'host-conv',
      [],
      undefined,
      richRecommendation()
    )!;

    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(
      session.exportCommittedState(),
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    );

    expect(
      restored.getSnapshot().turns.find((candidate) => candidate.id === turn.id)
        ?.widgetRecommendation
    ).toEqual(richRecommendation());
  });

  it('round-trips an input-only Creative prefill through V1 state', () => {
    session.setSessionScope('open');
    session.beginPersonaMessage('req-1', 'Put unlike versions beside each other.');
    const turn = session.completeRun(
      'req-1',
      'I prepared the passage and the boundaries.',
      undefined,
      false,
      'host-conv',
      [],
      undefined,
      creativeRecommendation()
    )!;

    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(
      session.exportCommittedState(),
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    );

    const recommendation = restored.getSnapshot().turns.find(
      (candidate) => candidate.id === turn.id
    )?.widgetRecommendation;
    expect(recommendation).toEqual(creativeRecommendation());
    expect(creativeSeed(recommendation)).not.toHaveProperty('workup');
    expect(creativeSeed(recommendation)).not.toHaveProperty('selections');
  });

  it('rejects Creative corruption and locally normalizes non-persona ownership', () => {
    session.setSessionScope('open');
    session.beginPersonaMessage('req-1', 'Prepare the comparison.');
    session.completeRun(
      'req-1',
      'Prepared.',
      undefined,
      false,
      'host-conv',
      [],
      undefined,
      creativeRecommendation()
    );

    const overlong = session.exportCommittedState();
    const overlongRecommendation = overlong.turns.find(
      (turn) => turn.widgetRecommendation
    )!.widgetRecommendation;
    creativeSeed(overlongRecommendation).subjectText = 'x'.repeat(
      PROMPT_BUDGETS.workshopWidgets.creativeSubjectCharacters + 1
    );
    expect(() => parseWorkshopSessionStateV1(overlong))
      .toThrow(/seed\.subjectText.*at most/);

    const forgedOwner = session.exportCommittedState();
    const recommendationTurn = forgedOwner.turns.find((turn) => turn.widgetRecommendation)!;
    recommendationTurn.participant = 'tool';
    const checkpoint = parseWorkshopSessionStateV1(forgedOwner);
    expect(() => assertCurrentWorkshopSessionStateV1(checkpoint))
      .toThrow(/host or guest persona recommendation/);
    const normalized = normalizeWorkshopSessionCheckpointForHydration(checkpoint);
    expect(normalized.normalizations).toContain(
      'discarded-nonpersona-widget-recommendation'
    );
    expect(normalized.state.turns.find((turn) => turn.id === recommendationTurn.id))
      .not.toHaveProperty('widgetRecommendation');
    expect(() => assertCurrentWorkshopSessionStateV1(normalized.state)).not.toThrow();
  });

  it.each([
    ['targetPhrase', 'gestureTargetPhraseCharacters'],
    ['writerInstructions', 'gestureWriterInstructionsCharacters'],
    ['contextText', 'gestureContextCharacters'],
    ['characterNotes', 'gestureCharacterNotesCharacters']
  ] as const)(
    'rejects an over-budget persisted recommendation %s',
    (field, budgetKey) => {
      session.setSessionScope('open');
      session.beginPersonaMessage('req-1', 'Help me reconsider this reaction.');
      session.completeRun(
        'req-1',
        'The smile is doing defensive work.',
        undefined,
        false,
        'host-conv',
        [],
        undefined,
        richRecommendation()
      );
      const state = session.exportCommittedState();
      const assistantTurn = state.turns.find((turn) => turn.widgetRecommendation);
      gestureSeed(assistantTurn!.widgetRecommendation)[field] = 'x'.repeat(
        PROMPT_BUDGETS.workshopWidgets[budgetKey] + 1
      );

      expect(() => parseWorkshopSessionStateV1(state))
        .toThrow(new RegExp(`seed\\.${field}.*at most`));
    }
  );

  it('rejects blank or non-live recommendation state at persistence ingress', () => {
    session.setSessionScope('open');
    session.beginPersonaMessage('req-1', 'Help me reconsider this reaction.');
    session.completeRun(
      'req-1',
      'The smile is doing defensive work.',
      undefined,
      false,
      'host-conv',
      [],
      undefined,
      richRecommendation()
    );
    const blankState = session.exportCommittedState();
    const blankRecommendation = blankState.turns.find((turn) => turn.widgetRecommendation)!
      .widgetRecommendation!;
    gestureSeed(blankRecommendation).writerInstructions = '   ';
    expect(() => parseWorkshopSessionStateV1(blankState))
      .toThrow(/seed\.writerInstructions.*non-empty/);

    const unavailableState = session.exportCommittedState();
    const unavailableRecommendation = unavailableState.turns.find(
      (turn) => turn.widgetRecommendation
    )!.widgetRecommendation!;
    (unavailableRecommendation as { widgetId: string }).widgetId = 'topic-relationship';
    expect(() => parseWorkshopSessionStateV1(unavailableState))
      .toThrow(/live Conversation Widget id/);
  });

  it.each([
    {
      label: 'an invented path-bearing source reference',
      mutate: (state: ReturnType<WorkshopSessionService['exportCommittedState']>) => {
        (
          gestureConfig(state.widgetConfigs![0]).draft.sourceReferences as unknown as Array<
            Record<string, unknown>
          >
        ).push({
          kind: 'context-attachment',
          attachmentId: 'ctx-1',
          path: '/workspace/private.md'
        });
      },
      message: /contains unknown field path/
    },
    {
      label: 'a malformed context id',
      mutate: (state: ReturnType<WorkshopSessionService['exportCommittedState']>) => {
        gestureConfig(state.widgetConfigs![0]).draft.sourceReferences = [{
          kind: 'context-attachment',
          attachmentId: 'ctx-0'
        }];
      },
      message: /a ctx-<n> attachment id/
    }
  ])('rejects $label during checkpoint-shape parsing', ({ mutate, message }) => {
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const state = session.exportCommittedState();
    mutate(state);
    expect(() => parseWorkshopSessionStateV1(state)).toThrow(message);
  });

  it.each([
    {
      label: 'duplicate source references',
      mutate: (state: ReturnType<WorkshopSessionService['exportCommittedState']>) => {
        gestureConfig(state.widgetConfigs![0]).draft.sourceReferences = [
          { kind: 'active-excerpt' },
          { kind: 'active-excerpt' }
        ];
      },
      message: /source references without duplicates/
    },
    {
      label: 'serialized source references over budget',
      mutate: (state: ReturnType<WorkshopSessionService['exportCommittedState']>) => {
        gestureConfig(state.widgetConfigs![0]).draft.sourceReferences = [{
          kind: 'context-attachment',
          attachmentId: oversizedContextAttachmentId
        }];
      },
      message: /source references within 500 characters/
    }
  ])(
    'rejects $label during post-normalization integrity without mutating the live session',
    ({ mutate, message }) => {
      session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
      const before = session.exportCommittedState();
      const incoming = session.exportCommittedState();
      mutate(incoming);
      const decoded = parseWorkshopSessionStateV1(incoming);

      expect(() => session.hydrateCommittedState(
        decoded,
        {},
        DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
      )).toThrow(message);
      expect(session.exportCommittedState()).toEqual(before);
    }
  );

  it('rejects malformed recommendation source references at persistence ingress', () => {
    session.setSessionScope('open');
    session.beginPersonaMessage('req-1', 'Help me reconsider this reaction.');
    session.completeRun(
      'req-1',
      'The smile is doing defensive work.',
      undefined,
      false,
      'host-conv',
      [],
      undefined,
      richRecommendation()
    );
    const state = session.exportCommittedState();
    const recommendation = state.turns.find((turn) => turn.widgetRecommendation)!
      .widgetRecommendation!;
    gestureSeed(recommendation).sourceReferences = [
      { kind: 'context-attachment', attachmentId: 'ctx-2' },
      { kind: 'context-attachment', attachmentId: 'ctx-2' }
    ];

    expect(() => parseWorkshopSessionStateV1(state))
      .toThrow(/seed\.sourceReferences.*without duplicates/);
  });

  it('rejects an over-budget serialized recommendation source at persistence ingress', () => {
    session.setSessionScope('open');
    session.beginPersonaMessage('req-1', 'Help me reconsider this reaction.');
    session.completeRun(
      'req-1',
      'The smile is doing defensive work.',
      undefined,
      false,
      'host-conv',
      [],
      undefined,
      richRecommendation()
    );
    const state = session.exportCommittedState();
    const recommendation = state.turns.find((turn) => turn.widgetRecommendation)!
      .widgetRecommendation!;
    gestureSeed(recommendation).sourceReferences = [{
      kind: 'context-attachment',
      attachmentId: oversizedContextAttachmentId
    }];

    expect(() => parseWorkshopSessionStateV1(state))
      .toThrow(/seed\.sourceReferences.*within 500 characters/);
  });

  it('hydrates pre-widget checkpoints (absent collection) to empty', () => {
    session.setSessionScope('open');
    const state = session.exportCommittedState();
    delete (state as { widgetConfigs?: unknown }).widgetConfigs;
    delete (state.counters as { widgetConfig?: unknown }).widgetConfig;

    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(state, {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    expect(restored.getSnapshot().widgetConfigs).toEqual([]);
    expect(restored.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() }).id)
      .toBe('wc-1');
  });

  it('round-trips an alternatives-only config and rejects a missing dictionary field or blank inclusion', () => {
    const alternatives = draft({ dictionaryMarkdown: '', includeDictionaryInCommit: false });
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: alternatives });
    const wire = JSON.stringify(session.exportCommittedState());
    const restored = new WorkshopSessionService(() => 10_000);
    restored.hydrateCommittedState(parseWorkshopSessionStateV1(JSON.parse(wire)), {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
    expect(gestureConfig(restored.getWidgetConfig('wc-1')).draft).toEqual(alternatives);
    const missing = JSON.parse(wire);
    delete missing.widgetConfigs[0].draft.dictionaryMarkdown;
    expect(() => parseWorkshopSessionStateV1(missing)).toThrow(/dictionaryMarkdown/);
    const invalid = JSON.parse(wire);
    invalid.widgetConfigs[0].draft.includeDictionaryInCommit = true;
    expect(() => parseWorkshopSessionStateV1(invalid)).toThrow(/includeDictionaryInCommit/);
  });

  it('defaults dictionary sharing off for widget drafts saved before the option existed', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const state = session.exportCommittedState();
    delete (
      state.widgetConfigs![0].draft as unknown as {
        includeDictionaryInCommit?: boolean;
      }
    ).includeDictionaryInCommit;

    const restored = new WorkshopSessionService(() => 10_000);
    const result = restored.hydrateCommittedState(
      parseWorkshopSessionStateV1(state),
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    );

    expect(result.normalizations).toContain('defaulted-widget-dictionary-sharing');
    expect(gestureConfig(restored.getWidgetConfig('wc-1')).draft.includeDictionaryInCommit)
      .toBe(false);
  });

  it('defaults source references to none for drafts saved before source selection existed', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const state = session.exportCommittedState();
    delete (
      state.widgetConfigs![0].draft as unknown as { sourceReferences?: unknown }
    ).sourceReferences;

    const restored = new WorkshopSessionService(() => 10_000);
    const result = restored.hydrateCommittedState(
      parseWorkshopSessionStateV1(state),
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    );

    expect(result.normalizations).toContain('defaulted-widget-source-references');
    expect(gestureConfig(restored.getWidgetConfig('wc-1')).draft.sourceReferences).toEqual([]);
  });

  it('rejects a persisted counter that trails an existing wc id', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const state = session.exportCommittedState();
    state.counters.widgetConfig = 0;

    const restored = new WorkshopSessionService(() => 10_000);
    expect(() =>
      restored.hydrateCommittedState(state, {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR)
    ).toThrow(/widget-config counter trails/);
  });

  it('rejects an invalid widget counter before replacing live aggregate state', () => {
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const before = session.getSnapshot();
    const incoming = new WorkshopSessionService(() => 10_000).exportCommittedState();
    incoming.counters.widgetConfig = -1;

    expect(() => session.hydrateCommittedState(
      incoming,
      {},
      DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR
    )).toThrow(/widget-config counter must be a non-negative safe integer/);
    expect(session.getSnapshot()).toEqual(before);
  });

  it('rejects a persisted config referencing an unknown turn', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const state = session.exportCommittedState();
    state.widgetConfigs![0].committedTurnId = 'turn-99-user-1';

    const restored = new WorkshopSessionService(() => 10_000);
    expect(() =>
      restored.hydrateCommittedState(state, {}, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR)
    ).toThrow(/references an unknown turn/);
  });

  it('rejects a persisted Gesture Dictionary over the deterministic bound', () => {
    session.setSessionScope('open');
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    const state = session.exportCommittedState();
    gestureConfig(state.widgetConfigs![0]).draft.dictionaryMarkdown = 'x'.repeat(
      PROMPT_BUDGETS.workshopWidgets.gestureDictionaryCharacters + 1
    );

    expect(() => parseWorkshopSessionStateV1(state)).toThrow(
      new RegExp(
        `at most ${PROMPT_BUDGETS.workshopWidgets.gestureDictionaryCharacters} characters`
      )
    );
  });

  it('clears configs and the counter at the new-session boundary', () => {
    session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() });
    session.reset();
    expect(session.getSnapshot().widgetConfigs).toEqual([]);
    expect(session.createWidgetConfig({ widgetId: 'gesture-playground', draft: draft() }).id)
      .toBe('wc-1');
  });
});
