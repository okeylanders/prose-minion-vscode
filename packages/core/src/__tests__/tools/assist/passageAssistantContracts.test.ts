import { DialogueMicrobeatAssistant } from '@/tools/assist/dialogueMicrobeatAssistant';
import { ProseAssistant } from '@/tools/assist/proseAssistant';
import { WritingToolsAssistant, WritingToolsFocus } from '@/tools/assist/writingToolsAssistant';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { resolvePassageRunPolicy } from '@/tools/assist/promptedPassageAssistant';

const passage = {
  text: 'Mara set the cup down.',
  contextText: 'She has not slept.',
  excerptSource: { uri: 'file:///private/drafts/chapter-1.md', displayPath: 'drafts/chapter-1.md' }
};

const makeHarness = () => {
  const promptLoader = {
    loadSharedPrompts: jest.fn().mockResolvedValue('SHARED PROMPTS'),
    loadPrompts: jest.fn().mockImplementation(async (paths: string[]) => `PROMPTS: ${paths.join(' | ')}`)
  };
  const engine = {
    runInitial: jest.fn().mockResolvedValue({
      content: 'analysis', usedGuides: [], requestedResources: [], artifacts: []
    })
  };
  const guideCapability = { catalog: 'guides' as const };
  const output = { appendLine: jest.fn() };
  return { promptLoader, engine, guideCapability, output };
};

describe('passage assistant contracts', () => {
  it.each([
    [undefined, undefined, false, AGENT_RUN_POLICIES.assistant],
    [false, undefined, false, AGENT_RUN_POLICIES.assistantWithoutResources],
    [true, true, true, AGENT_RUN_POLICIES.workshopTool],
    [true, true, false, AGENT_RUN_POLICIES.workshopToolWithoutResources],
    [false, true, false, AGENT_RUN_POLICIES.workshopToolWithoutResources]
  ] as const)('resolves guide, retention, and workshop-capability policy dimensions independently', (includeCraftGuides, retainConversation, hasWorkshopCapability, expected) => {
    expect(resolvePassageRunPolicy(includeCraftGuides, retainConversation, hasWorkshopCapability)).toBe(expected);
  });

  it.each([
    ['dialogue', 'dialogue'],
    ['microbeats', 'microbeats'],
    ['both', 'both']
  ] as const)('keeps the Dialogue %s prompt profile and default run contract', async (focus, promptFocus) => {
    const { promptLoader, engine, guideCapability, output } = makeHarness();
    const assistant = new DialogueMicrobeatAssistant(engine as never, promptLoader as never, (() => guideCapability) as never, output as never);

    await assistant.analyze(passage, { focus });

    const request = engine.runInitial.mock.calls[0][0];
    expect(promptLoader.loadPrompts).toHaveBeenCalledWith([
      'dialog-microbeat-assistant/00-dialog-microbeat-assistant.md',
      'dialog-microbeat-assistant/01-dialogue-tags-and-microbeats.md',
      `dialog-microbeat-assistant/focus/${promptFocus}.md`
    ]);
    expect(request).toEqual(expect.objectContaining({
      toolName: 'dialogue-microbeat-assistant',
      policy: AGENT_RUN_POLICIES.assistant,
      capability: guideCapability,
      options: expect.objectContaining({ temperature: 0.7, maxTokens: 10000, maxTokensIsSetting: true })
    }));
    expect(request.systemMessage).toBe([
      'You are a creative writing assistant specializing in dialogue analysis.',
      'PROMPTS: dialog-microbeat-assistant/00-dialog-microbeat-assistant.md | dialog-microbeat-assistant/01-dialogue-tags-and-microbeats.md | dialog-microbeat-assistant/focus/' + promptFocus + '.md',
      'SHARED PROMPTS'
    ].join('\n\n---\n\n'));
    expect(request.userMessage).toContain('### Dialogue Passage');
    expect(request.userMessage).toContain(passage.text);
    expect(request.userMessage).toContain('Source File: drafts/chapter-1.md');
    expect(request.userMessage).not.toContain('file://');
    expect(request.userMessage).toContain('### Additional Context');
  });

  it('keeps the Prose prompt profile, message framing, and defaults', async () => {
    const { promptLoader, engine, guideCapability } = makeHarness();
    const assistant = new ProseAssistant(engine as never, promptLoader as never, (() => guideCapability) as never);

    await assistant.analyze(passage);

    const request = engine.runInitial.mock.calls[0][0];
    expect(promptLoader.loadPrompts).toHaveBeenCalledWith(['prose-assistant/00-prose-assistant.md']);
    expect(request).toEqual(expect.objectContaining({
      toolName: 'prose-assistant',
      policy: AGENT_RUN_POLICIES.assistant,
      capability: guideCapability,
      options: expect.objectContaining({ temperature: 0.7, maxTokens: 10000, maxTokensIsSetting: true })
    }));
    expect(request.systemMessage).toBe([
      'You are a creative writing assistant specializing in prose analysis and improvement.',
      'PROMPTS: prose-assistant/00-prose-assistant.md',
      'SHARED PROMPTS'
    ].join('\n\n---\n\n'));
    expect(request.userMessage).toContain('### Prose Passage');
    expect(request.userMessage).toContain('### Supplemental Context');
    expect(request.userMessage).toContain('Focus on voice, clarity, pacing, sensory detail');
  });

  const writingToolProfiles: ReadonlyArray<readonly [WritingToolsFocus, string, string]> = [
    ['cliche', 'identifying cliches, dead metaphors, and overused expressions', 'cliches, dead metaphors, stock phrases'],
    ['continuity', 'detecting scene continuity errors, choreography issues', 'continuity errors, choreography issues'],
    ['style', 'detecting stylistic drift, tense shifts, POV breaks', 'stylistic drift, tense shifts, POV breaks'],
    ['editor', 'copyeditor specializing in grammar, spelling, punctuation', 'grammar, spelling, punctuation, and mechanical errors'],
    ['fresh', 'reader engagement analysis', 'reader engagement: character depth, pacing, stakes'],
    ['repetition', 'detecting repetitive patterns', 'repetitive patterns: echo words, recycled metaphors'],
    ['decision-points', 'semantic gradient commitment', 'gradient commitment issues'],
    ['show-and-tell', 'dramatization balance', 'dramatization balance'],
    ['gestures', 'choreographic event generation', 'convert static descriptions into live choreographic events'],
    ['choreography', 'scene-wide choreography analysis', 'scene-wide choreography patterns'],
    ['stock-and-signature', 'cognitive economy analysis', 'cognitive economy: categorize each beat'],
    ['craft-steering', 'sound, rhythm, sentence-to-sentence movement', 'perform a Craft Steering Analysis'],
    ['placeholders', 'bidirectional precision analysis', 'two directions: (1) SHARPEN'],
    ['scansion', 'never count syllables or stresses yourself', 'write a Scansion Report'],
    ['restraint-and-resonance', 'judging what a passage needs and what competes inside it', 'write a Restraint & Resonance report'],
    ['verbs-and-vitality', 'where a sentence\'s energy sits', 'write a Verbs & Vitality report']
  ];

  it.each([
    'file:///private/novel.md', 'data:text/plain,private', 'C:\\private\\novel.md', 'C:novel.md',
    '/private/novel.md', '../novel.md', 'notes/../private.md', 'notes/http://host/file.md',
    'chapter.md\nprivate instruction'
  ])(
    'omits an unsafe source label from the actual analysis prompt', async displayPath => {
      const { engine, promptLoader, guideCapability } = makeHarness();
      const assistant = new ProseAssistant(engine as never, promptLoader as never, (() => guideCapability) as never);
      await assistant.analyze({ ...passage, excerptSource: { displayPath } });
      expect(engine.runInitial.mock.calls[0][0].userMessage).not.toContain('Source File:');
    }
  );

  it.each(writingToolProfiles)('keeps the Writing Tools %s profile contract', async (focus, role, task) => {
    const { promptLoader, engine, guideCapability, output } = makeHarness();
    const assistant = new WritingToolsAssistant(engine as never, promptLoader as never, (() => guideCapability) as never, output as never);

    await assistant.analyze(passage, { focus });

    const request = engine.runInitial.mock.calls[0][0];
    expect(promptLoader.loadPrompts).toHaveBeenCalledWith([
      'writing-tools-assistant/00-writing-tools-base.md',
      `writing-tools-assistant/focus/${focus}.md`
    ]);
    expect(request).toEqual(expect.objectContaining({
      toolName: `writing-tools-${focus}`,
      policy: AGENT_RUN_POLICIES.assistant,
      capability: guideCapability,
      options: expect.objectContaining({ temperature: 0.7, maxTokens: 10000, maxTokensIsSetting: true })
    }));
    expect(request.systemMessage).toContain(role);
    expect(request.systemMessage).toContain('PROMPTS: writing-tools-assistant/00-writing-tools-base.md | writing-tools-assistant/focus/' + focus + '.md');
    expect(request.systemMessage).toContain('SHARED PROMPTS');
    expect(request.userMessage).toContain(task);
    expect(request.userMessage).toContain('### Passage to Analyze');
    expect(request.userMessage).toContain('### Supplemental Context');
  });

  it('resolves guides and retained policies independently without changing the Dialogue profile', async () => {
    const { promptLoader, engine, guideCapability, output } = makeHarness();
    const assistant = new DialogueMicrobeatAssistant(engine as never, promptLoader as never, (() => guideCapability) as never, output as never);
    const controller = new AbortController();
    const onToken = jest.fn();

    await assistant.analyze(passage, {
      focus: 'both', includeCraftGuides: false, retainConversation: true,
      temperature: 0.25, maxTokens: 321, signal: controller.signal, onToken
    });

    const request = engine.runInitial.mock.calls[0][0];
    expect(promptLoader.loadPrompts).toHaveBeenCalledWith([
      'dialog-microbeat-assistant/00-dialog-microbeat-assistant.md',
      'dialog-microbeat-assistant/01-dialogue-tags-and-microbeats.md',
      'dialog-microbeat-assistant/focus/both.md'
    ]);
    expect(request).toEqual(expect.objectContaining({
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      capability: undefined,
      options: { temperature: 0.25, maxTokens: 321, maxTokensIsSetting: true, signal: controller.signal, onToken }
    }));
  });

  it('uses the composite workshop policy when a retained run carries a minted workshop capability', async () => {
    const { engine, promptLoader, guideCapability, output } = makeHarness();
    const assistant = new WritingToolsAssistant(engine as never, promptLoader as never, (() => guideCapability) as never, output as never);
    const workshopCapability = { catalog: 'workshopToolContext' as const };

    await assistant.analyze(passage, {
      focus: 'editor',
      retainConversation: true,
      workshopCapability: workshopCapability as never
    });

    expect(engine.runInitial).toHaveBeenCalledWith(expect.objectContaining({
      policy: AGENT_RUN_POLICIES.workshopTool,
      capability: workshopCapability
    }));
  });

  it('never mints the sidebar guide capability for a retained run without a workshop capability', async () => {
    const { engine, promptLoader, guideCapability, output } = makeHarness();
    const createGuideCapability = jest.fn(() => guideCapability);
    const assistant = new WritingToolsAssistant(engine as never, promptLoader as never, createGuideCapability as never, output as never);

    await assistant.analyze(passage, { focus: 'editor', retainConversation: true });

    expect(createGuideCapability).not.toHaveBeenCalled();
    expect(engine.runInitial).toHaveBeenCalledWith(expect.objectContaining({
      policy: AGENT_RUN_POLICIES.workshopToolWithoutResources,
      capability: undefined
    }));
  });
});
