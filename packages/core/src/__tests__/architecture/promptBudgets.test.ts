/** Guard the prompt-budget table against new module-local limit constants. */

import * as fs from 'fs';
import { LIGHTBOX_NUMBERS_READ_STATS } from '@shared/constants/lightboxSteering';
import { WORKSHOP_LIGHTBOX_TILE_LIMITS } from '@messages';
import * as path from 'path';
import * as ts from 'typescript';
import { PROJECT_MEMORY_LIST_ENTRIES } from '@shared/types/projectMemory';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';
import { WORKSHOP_RECALL_MINIMUM_READ_CHARACTERS } from '@/application/services/workshop/recall/WorkshopRecallReadSection';
import {
  WORKSHOP_WIDGET_RECOMMENDATION_FRAME_CHARACTERS,
  WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION
} from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';

const SRC_ROOT = path.resolve(__dirname, '..', '..');
const BUDGET_MODULE = path.join(SRC_ROOT, 'shared', 'constants', 'promptBudgets.ts');
const TEST_ROOT = path.join(SRC_ROOT, '__tests__');
const LOOKS_LIKE_LIMIT = /(?:^MAX(?:_|$)|_(?:MAX|LIMIT|CAP|CEILING|THRESHOLD)(?:_|$))/;

// Existing bounds that are explicitly not prompt truncation: provider
// concurrency, protocol tolerance, and bounded webview layout.
const NON_PROMPT_LIMITS = new Set([
  // The report codec rejects oversized on-disk records before reading. Persona evidence has its own prompt budget.
  'infrastructure/storage/SavedReportCodec.ts:MAX_REPORT_BYTES',
  // Named-session titles are file and browser labels; no prompt sees them.
  'application/services/workshop/WorkshopSessionTitles.ts:WORKSHOP_SESSION_TITLE_MAX_LENGTH',
  // OpenRouter's serving-provider name is a stored label for whose key billed a call (#88); no prompt sees it.
  'shared/utils/servedProviderName.ts:SERVED_PROVIDER_MAX_CHARACTERS',
  // A Build lens seed's delivery id is a host-minted correlation id; no prompt sees it.
  'application/handlers/domain/workshop/widgets/lexicalGravity/WorkshopLexicalGravityHandler.ts:MAX_DELIVERY_ID',
  // So is a Lightbox tile's (Slice 4).
  'application/handlers/domain/workshop/WorkshopLightboxTileHandler.ts:MAX_DELIVERY_ID',
  // And a Selected Text offer's (Everyday Conveniences Slice B).
  'application/handlers/domain/workshop/WorkshopSelectedTextHandler.ts:MAX_DELIVERY_ID',
  // A Lightbox project picker request's id is a webview-minted correlation id the host echoes (PR #154 F-01).
  'application/handlers/domain/LightboxProjectFiles.ts:MAX_REQUEST_ID_LENGTH',
  // A Read in reader request's id is a webview-minted correlation id the host echoes (PR #186 F-01).
  'application/handlers/domain/workshop/WorkshopReadInRoutes.ts:MAX_REQUEST_ID_LENGTH',
  'infrastructure/api/orchestration/ResourceReadXmlCodec.ts:MAX_TOLERATED_PREAMBLE_CHARS',
  'infrastructure/api/services/dictionary/DictionaryService.ts:CONCURRENCY_LIMIT',
  'infrastructure/api/services/search/CategorySearchService.ts:MAX_WORDS_PER_BATCH',
  'infrastructure/api/services/search/CategorySearchService.ts:MAX_BIGRAMS_PER_BATCH',
  'infrastructure/api/services/search/CategorySearchService.ts:MAX_TRIGRAMS_PER_BATCH',
  'presentation/webview/components/tabs/AnalysisTab.tsx:MAX_EXCERPT_LENGTH',
  'presentation/webview/components/workshop/widgets/lexicalGravity/WorkshopLexicalGravityModal.tsx:PREVIEW_SOURCE_HEIGHT_CAP',
  // A file-edit card's word diff bounds its own table; no prompt sees it (Persona File Edits Slice 4b).
  'presentation/webview/utils/workshop/workshopFileEditWordDiff.ts:WORD_DIFF_CELL_LIMIT',
  // The Dictionary history caps stored lookups; no prompt sees it.
  'shared/constants/dictionaryHistory.ts:DICTIONARY_HISTORY_LIMIT',
  // Transcript export names files and documents; no prompt sees them.
  'shared/constants/workshopTranscriptExport.ts:MAX_STEM_LENGTH',
  'shared/types/messages/workshop/session.ts:WORKSHOP_TRANSCRIPT_EXPORT_TITLE_MAX_LENGTH',
  'shared/types/messages/ui.ts:WEBVIEW_ERROR_TEXT_MAX',
  // How deeply Draft Edit's Markdown scanner lets containers nest before it protects a document whole; no prompt sees them (PR #171 F-02).
  'utils/draftEdit/markdownBlockRegions.ts:MAX_CONTAINER_DEPTH',
  'utils/draftEdit/markdownBlockRegions.ts:MAX_LIST_INDENT',
  // How deeply a link destination's parentheses may nest before the inline scanner stops reading it; no prompt sees it.
  'utils/draftEdit/markdownInlineRegions.ts:MAX_LINK_PAREN_DEPTH',
  // How long a block Draft Edit's structure check lexes before it refuses the block's fixes (PR #172 F-03); no prompt sees it.
  'utils/draftEdit/markdownStructure.ts:MAX_VERIFIED_BLOCK_LENGTH',
  // How many readings of one cluster of changes reconciliation keeps before it calls the cluster unknown (PR #172 F-04); no prompt sees it.
  'utils/draftEdit/reconcileEdits.ts:MAX_READINGS'
]);

function collectTypeScriptFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full !== TEST_ROOT) {
        collectTypeScriptFiles(full, acc);
      }
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name) && full !== BUDGET_MODULE) {
      acc.push(full);
    }
  }
  return acc;
}

function collectLimitDeclarationNames(source: string, fileName = 'prompt-budget-scan.ts'): string[] {
  const sourceFile = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const declarations: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node))
      && ts.isIdentifier(node.name)
      && /^[A-Z][A-Z0-9_]*$/.test(node.name.text)
      && LOOKS_LIKE_LIMIT.test(node.name.text)) {
      declarations.push(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return declarations;
}

describe('prompt budgets', () => {
  it('keeps the Lightbox ceiling, book-size threshold, ribbon width and reading ceilings (ADR 2026-10-19 D4, D7, D8)', () => {
    expect(PROMPT_BUDGETS.lightbox).toEqual({
      sourceWords: 50_000,
      chapterWords: 12_000,
      ribbonColumns: 96,
      groupOutputTokens: 12_000,
      groupResponseCharacters: 48_000,
      quoteCharacters: 300,
      claimCharacters: 400,
      frictionCharacters: 360,
      labelCharacters: 80,
      noteCharacters: 160,
      quotesPerClaim: 3,
      termsPerClaim: 5,
      motifs: 4,
      characters: 6,
      genreNeighbors: 5,
      tensionPeaks: 3,
      gravityFields: 5,
      gravityTerms: 8,
      gravityCollisions: 3,
      gravityLiterals: 4,
      paletteClusters: 4,
      clusterWords: 6,
      swatches: 6,
      swatchWords: 3,
      lineageStories: 4,
      lineageStances: 3,
      lineageSetAsides: 3,
      subtextPairs: 4,
      subtextContextQuotes: 2,
      sparks: 4,
      sparkCharacters: 300,
      stockBeats: 40,
      signaturePhrases: 4,
      familiarPhrases: 6,
      airLocks: 3,
      echoes: 3,
      handoffs: 3,
      numberReadings: 3,
      templateBeats: 6,
      pressureThreads: 6,
      threadEscalations: 3,
      artifacts: 8,
      artifactSteps: 5,
      movements: 8,
      synopsisQuotes: 3,
      synopsisSentences: 5,
      // Slice 4D: the Opinion's digest bound (priced "up to" it); Slice 4H: its asks, which Bring clips to a Workshop tile.
      opinionDigestTokens: 9_000,
      opinionQuotesPerItem: 3,
      opinionParagraphsPerLine: 12,
      opinionSections: 24,
      opinionObservations: 6,
      opinionCitesPerObservation: 3,
      opinionObservationCharacters: 260,
      opinionHeadlineCharacters: 160,
      opinionBodyCharacters: 400,
      opinionWhyPoints: 4,
      opinionWhyCharacters: 160,
      steeringNotes: 4,
      steeringWhyCharacters: 200,
      steeringNudgeCharacters: 160,
      steeringExampleBeforeWords: 8,
      steeringExampleAfterWords: 6,
      steeringExampleCharacters: 72,
      // Slice 4H: the one safety ceiling, never stated in a prompt.
      safetyMultiple: 8
    });
    // One usage reading per figure the numbers lens reads at most (Slice 4B; three since Slice 4F gave craft steering the others).
    expect(PROMPT_BUDGETS.lightbox.numberReadings).toBe(LIGHTBOX_NUMBERS_READ_STATS.length);
    // Slice 4H: asks rose past the Workshop's own bounds, which stay as they are: Bring clips at that surface
    // (`clipLightboxText`), so a nudge or an example (both sides and the arrow) can run past one Workshop point.
    expect(PROMPT_BUDGETS.lightbox.steeringNudgeCharacters).toBeGreaterThan(WORKSHOP_LIGHTBOX_TILE_LIMITS.pointCharacters);
    expect(2 * PROMPT_BUDGETS.lightbox.steeringExampleCharacters + ' → '.length).toBeGreaterThan(WORKSHOP_LIGHTBOX_TILE_LIMITS.pointCharacters);
    // The output ceiling and the whole response it asks for keep their ratio: four characters a token.
    expect(PROMPT_BUDGETS.lightbox.groupResponseCharacters).toBe(4 * PROMPT_BUDGETS.lightbox.groupOutputTokens);
    // A synopsis's quotes stay within a claim's quotes, and engagement gives one entry per movement (Slice 4C).
    expect(PROMPT_BUDGETS.lightbox.synopsisQuotes).toBeLessThanOrEqual(PROMPT_BUDGETS.lightbox.quotesPerClaim);
    // A said/meant pair's quotes (its said line and its context) stay within a claim's quotes.
    expect(1 + PROMPT_BUDGETS.lightbox.subtextContextQuotes).toBeLessThanOrEqual(PROMPT_BUDGETS.lightbox.quotesPerClaim);
    // One story carries each of the three stances at most once.
    expect(PROMPT_BUDGETS.lightbox.lineageStances).toBe(3);
    // The writer's ceiling matches the other whole-document inputs.
    expect(PROMPT_BUDGETS.lightbox.sourceWords).toBe(PROMPT_BUDGETS.sourceDocument.words);
    expect(PROMPT_BUDGETS.lightbox.sourceWords).toBe(PROMPT_BUDGETS.contextFiles.words);
    expect(PROMPT_BUDGETS.lightbox.chapterWords).toBeLessThan(PROMPT_BUDGETS.lightbox.sourceWords);
  });

  it('keeps the writer-selected Workshop room and standing-context bounds', () => {
    expect(PROMPT_BUDGETS.guestJoinSnapshot).toEqual({
      turns: 100,
      characters: 100_000,
      headerAllowanceCharacters: 1_200
    });
    expect(PROMPT_BUDGETS.contextAttachments.words).toBe(100_000);
  });

  it('keeps the locked Workshop capability ceilings in the shared table', () => {
    expect(PROMPT_BUDGETS.workshopCapability).toEqual({
      wordCharacters: 100,
      contextCharacters: 4_000,
      purposeCharacters: 500,
      callsPerTurn: 15,
      fullEntriesPerTurn: 3,
      analysisRunsPerTurn: 2
    });
    expect(PROMPT_BUDGETS.workshopResource).toEqual({
      queryCharacters: 200,
      pathCharacters: 500,
      catalogItems: 100,
      searchFiles: 100,
      searchMatches: 20,
      searchContextLines: 1,
      searchFileBytes: 256 * 1024,
      searchTotalBytes: 2 * 1024 * 1024,
      readDefaultLines: 400,
      readSourceBytes: 2 * 1024 * 1024,
      readBytes: 64 * 1024,
      // A read of several files (ADR 2026-11-14 D5).
      readPaths: 10,
      readBytesMulti: 256 * 1024,
      readMinimumBytes: 2_048
    });
  });

  it('pins the Session Recall budgets (ADR 2026-10-05 §5; to-dos and reads, D11; bookmarks, ADR 2026-11-05 D3)', () => {
    expect(PROMPT_BUDGETS.workshopTranscriptRecall).toEqual({
      queryCharacters: 200,
      sessionIdCharacters: 100,
      turnSelectionCharacters: 200,
      turnRanges: 10,
      sessionWindow: 200,
      searchSourceBytes: 256 * 1024 * 1024,
      readSourceBytes: 64 * 1024 * 1024,
      searchHits: 20,
      searchHitsPerSession: 5,
      snippetCharacters: 280,
      summarySnippetCharacters: 240,
      readCharacters: 150_000,
      readSessions: 10,
      readCharactersPerTurn: 300_000,
      readsPerTurn: 10,
      todoItems: 60,
      todoCharacters: 16_000,
      todoMatchCharacters: 200,
      bookmarkSessions: 50,
      bookmarkSessionsNamed: 10,
      bookmarkItems: 60,
      bookmarkCharacters: 24_000,
      bookmarkMessageCharacters: 4_000,
      bookmarkQueryCharacters: 200,
      bookmarkFromMax: 999_999,
      // transcript.reactions (ADR 2026-12-04 D11, D12).
      reactionSessions: 50,
      reactionRows: 25,
      reactionFilters: 5,
      reactionCharacters: 16_000,
      reactionSnippetCharacters: 280,
      // transcript.tabs and `<last>` (ADR 2026-10-05, amendment 2026-12-29).
      openTabs: 40,
      lastMessages: 100
    });
    // A bookmarked message is read in windows no larger than the list it came from.
    expect(PROMPT_BUDGETS.workshopTranscriptRecall.bookmarkMessageCharacters)
      .toBeLessThan(PROMPT_BUDGETS.workshopTranscriptRecall.bookmarkCharacters);
    // Recall shares the per-turn call ceiling; its reads stay inside it.
    expect(PROMPT_BUDGETS.workshopTranscriptRecall.readsPerTurn)
      .toBeLessThan(PROMPT_BUDGETS.workshopCapability.callsPerTurn);
  });

  it('pins the Project Memory starting budgets (ADR 2026-11-04 D11)', () => {
    expect(PROMPT_BUDGETS.workshopProjectMemory).toEqual({ titleCharacters: 120, summaryCharacters: 280, bodyCharacters: 8_000,
      catalogEntries: 40, catalogTokens: 2_000, pinnedTokens: 5_000, queryCharacters: 200, memoryIdCharacters: 16, searchHits: 20,
      snippetCharacters: 280, readMemories: 5, readCharacters: 40_000, readsPerTurn: 5, autoSavesPerRoom: 5, proposalsPerReply: 10, editReplaces: 5, citedTurns: 30,
      // The list sizes (ADR 2026-11-17 D9): Standard is the list as it has always been.
      listSizes: {
        standard: { catalogTokens: 2_000, catalogEntries: 40, titleTokens: 2_000 },
        larger: { catalogTokens: 5_000, catalogEntries: 100, titleTokens: 3_000 },
        largest: { catalogTokens: 10_000, catalogEntries: 200, titleTokens: 4_000 }
      } });
    expect(PROMPT_BUDGETS.workshopProjectMemory.listSizes.standard).toMatchObject({
      catalogTokens: PROMPT_BUDGETS.workshopProjectMemory.catalogTokens,
      catalogEntries: PROMPT_BUDGETS.workshopProjectMemory.catalogEntries
    });
    // A `<page>` has at most nine digits, and no highest value (ADR 2026-11-17 D10).
    expect(PROMPT_BUDGETS.workshopCapabilityPaging).toEqual({ pageDigits: 9 });
    // A suggestion's cited turns leave room for its reply and the writer's message in a memory's sources (Bookmark Recall D10).
    expect(PROMPT_BUDGETS.workshopProjectMemory.citedTurns + 2).toBeLessThanOrEqual(PROJECT_MEMORY_LIST_ENTRIES.sourceTurns);
    expect(PROMPT_BUDGETS.workshopProjectMemory.readsPerTurn).toBeLessThan(PROMPT_BUDGETS.workshopCapability.callsPerTurn);
  });

  it('pins the Selected Text bound, half of what a file attached to a message may carry (ADR 2026-11-14 D15)', () => {
    expect(PROMPT_BUDGETS.workshopSelectedText).toEqual({ words: 5_000, characters: 40_000, previewCharacters: 120, snapshots: 8, pushIntervalMs: 150 });
    expect(PROMPT_BUDGETS.workshopSelectedText.words * 2).toBe(PROMPT_BUDGETS.workshopThreadArtifacts.words);
  });

  it('pins the Pinned Context list bound (ADR 2026-11-04 D6)', () => {
    expect(PROMPT_BUDGETS.workshopPinnedContext).toEqual({ files: 50, fileBytes: 256 * 1024, pathCharacters: 4096 });
  });

  it('gives every session of the largest read a share that clears the per-session minimum (D9)', () => {
    const { readCharacters, readSessions, readCharactersPerTurn, readsPerTurn } = PROMPT_BUDGETS.workshopTranscriptRecall;

    expect(readSessions * WORKSHOP_RECALL_MINIMUM_READ_CHARACTERS).toBeLessThanOrEqual(readCharacters);
    // The turn's total holds two full reads. When it equalled one read, a large
    // first read left the second nothing (D11, amended in Slice 4). More reads
    // share it, so many short reads fit too (Bookmark Recall D11).
    expect(readCharactersPerTurn).toBe(2 * readCharacters);
    expect(readsPerTurn).toBeGreaterThanOrEqual(2);
  });

  it('pins the model-facing Conversation Widget budgets and aggregate frame ceiling', () => {
    expect(PROMPT_BUDGETS.workshopWidgets).toEqual({
      gestureTargetPhraseCharacters: 300,
      gestureWriterInstructionsCharacters: 1_000,
      gestureContextCharacters: 10_000,
      gestureCharacterNotesCharacters: 1_500,
      gestureSourceReferences: 8,
      gestureSourceReferenceCharacters: 500,
      gestureReferencedSourceCharacters: PROMPT_BUDGETS.contextAttachments.characters + PROMPT_BUDGETS.personaExcerpt.characters,
      gestureOutputTokens: 50_000,
      gestureMenuOnlyOutputTokens: 8_000,
      gestureMoreOutputTokens: 8_000,
      gestureRecommendationFrameAllowanceCharacters: 2_000,
      gestureDictionaryCharacters: 64_000,
      gestureNoteCharacters: 300,
      gestureMenuGroupsMinimum: 4,
      gestureMenuGroups: 6,
      gestureOptionsPerGroupMinimum: 3,
      gestureGeneratedOptionsPerGroup: 5,
      gestureOptionsPerGroup: 10,
      gestureOptionCharacters: 220,
      gestureSelectionsPerCommit: 8,
      creativeSubjectCharacters: 20_000,
      creativeSubjectPreviewCharacters: 160,
      creativeProvenancePathCharacters: 500,
      creativeContextCharacters: 250_000,
      creativeRecommendationContextCharacters: 20_000,
      creativeSourceReferences: 8,
      creativeSourceReferenceCharacters: 500,
      creativeMustSurviveCharacters: 2_000,
      creativeMustNotChangeCharacters: 2_000,
      creativeAimCharacters: 1_000,
      creativeNoteCharacters: 500,
      creativeWorkupIdCharacters: 64,
      creativeApproachCharacters: 160,
      creativeDirectionCharacters: 600,
      creativeProseCharacters: 20_000,
      creativeTradeoffCharacters: 400,
      creativeFlagsPerCard: 8,
      creativeFlagNoteCharacters: 400,
      creativeOutputTokens: 45_000,
      creativeResponseCharacters: 140_000,
      creativeArtifactCharacters: 20_000,
      creativeRecommendationFrameAllowanceCharacters: 2_500,
      showVsTellBeatCharacters: 160,
      showVsTellContextCharacters: 250_000,
      showVsTellRecommendationContextCharacters: 20_000,
      showVsTellSourceReferences: 8,
      showVsTellSourceReferenceCharacters: 500,
      showVsTellProvenancePathCharacters: 500,
      showVsTellPovFocalCharacterCharacters: 80,
      showVsTellMustSurviveCharacters: 120,
      showVsTellMustNotChangeCharacters: 80,
      showVsTellNoteCharacters: 160,
      showVsTellWorkupIdCharacters: 64,
      showVsTellVariantsPerGroupMinimum: 1,
      showVsTellVariantsPerGroup: 2,
      showVsTellVariantsMinimum: 4,
      showVsTellVariants: 8,
      showVsTellChannelsPerVariant: 2,
      showVsTellProseCharacters: 1_200,
      showVsTellDirectionCharacters: 120,
      showVsTellGainsCharacters: 160,
      showVsTellCostsCharacters: 160,
      showVsTellFlagsPerVariant: 4,
      showVsTellFlagNoteCharacters: 160,
      showVsTellOutputTokens: 16_000,
      showVsTellResponseCharacters: 48_000,
      showVsTellArtifactCharacters: 600,
      showVsTellRecommendationSubjectCharacters: 60,
      showVsTellRecommendationFrameAllowanceCharacters: 1_200,
      lexicalRecommendationFrameCharacters: 1_000,
      lexicalLensNameCharacters: 80,
      lexicalLensSlugCharacters: 64,
      lexicalLensVariantCharacters: 120,
      lexicalLensDescriptionCharacters: 320,
      lexicalLogicPremiseCharacters: 400,
      lexicalAttentionItemsMinimum: 2,
      lexicalAttentionItems: 4,
      lexicalAttentionItemCharacters: 180,
      lexicalLogicAxesMinimum: 2,
      lexicalLogicAxes: 4,
      lexicalLogicIdCharacters: 64,
      lexicalLogicNameCharacters: 80,
      lexicalAxisPoleCharacters: 100,
      lexicalLogicRolesMinimum: 2,
      lexicalLogicRoles: 4,
      lexicalRoleDescriptionCharacters: 240,
      lexicalLogicDynamicsMinimum: 2,
      lexicalLogicDynamics: 4,
      lexicalDynamicMovementCharacters: 200,
      lexicalDynamicEntailmentCharacters: 360,
      lexicalDynamicAffordanceCharacters: 360,
      lexicalLogicGuardrailsMinimum: 2,
      lexicalLogicGuardrails: 4,
      lexicalGuardrailCharacters: 240,
      lexicalTermCharacters: 80,
      lexicalTermsPerBucket: 12,
      lexicalGradientTerms: 12,
      lexicalCliches: 8,
      lexicalPhraseCharacters: 240,
      lexicalSampleCharacters: 800,
      lexicalBuildQueryCharacters: 100,
      lexicalBuildCandidates: 3,
      lexicalBuildOutputTokens: 24_000,
      lexicalBuildResponseCharacters: 200_000,
      lexicalPreviewCharacters: 1_200,
      lexicalPreviewResponseCharacters: 12_000,
      lexicalPreviewPositions: 6,
      lexicalPreviewElementCharacters: 160,
      lexicalPreviewAxisPositionCharacters: 160,
      lexicalPreviewSignificanceCharacters: 320,
      lexicalPreviewEntailmentCharacters: 500,
      lexicalPreviewOutputTokens: 5_000,
      lexicalDirectiveCharacters: 16_000
    });
    // The aggregate is the largest single frame (Creative Variations). Show vs.
    // Tell's own frame grew to 25,700 at Slice 7 (D2) and stays under it.
    expect(WORKSHOP_WIDGET_RECOMMENDATION_FRAME_CHARACTERS).toBe(51_500);
  });

  it('pins the assembled recommendation instruction so prompt growth is reviewed explicitly', () => {
    // 12,523 → 13,098 at Slice 7 (surrounding context, multi-reference, must-survive);
    // 13,098 → 13,173 at Project Memory Slice 3 (a memory proposal may follow the frame).
    expect(WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION.length).toBe(13_173);
  });

  it('keeps Lexical Gravity Preview as two explicit application gears', () => {
    const buildPrompt = fs.readFileSync(
      path.resolve(
        SRC_ROOT,
        '..',
        'resources',
        'system-prompts',
        'lexical-gravity',
        '00-build-lens.md'
      ),
      'utf8'
    );
    const previewPrompt = fs.readFileSync(
      path.resolve(SRC_ROOT, '..', 'resources', 'system-prompts', 'lexical-gravity', '01-preview.md'),
      'utf8'
    );

    expect(previewPrompt).toContain('`interpret`: keep the source\'s beat order');
    expect(previewPrompt).toContain('`recompose`: use the semantic positions');
    expect(previewPrompt).toContain('do not preserve the source sentence-by-sentence');
    expect(previewPrompt).not.toContain('and sentence count');

    const budget = PROMPT_BUDGETS.workshopWidgets;
    for (const fragment of [
      `premise ≤ ${budget.lexicalLogicPremiseCharacters} characters`,
      `role description ≤ ${budget.lexicalRoleDescriptionCharacters} characters`,
      `sample ≤ ${budget.lexicalSampleCharacters} characters`
    ]) {
      expect(buildPrompt).toContain(fragment);
    }
    for (const fragment of [
      `0–${budget.lexicalPreviewPositions} semantic positions`,
      `element ≤ ${budget.lexicalPreviewElementCharacters} characters`,
      `text ≤ ${budget.lexicalPreviewCharacters} characters`
    ]) {
      expect(previewPrompt).toContain(fragment);
    }
  });

  it('declares every Creative Variations response ceiling to the model', () => {
    const prompt = fs.readFileSync(
      path.resolve(
        SRC_ROOT,
        '..',
        'resources',
        'system-prompts',
        'creative-variations',
        '00-creative-variations.md'
      ),
      'utf8'
    );
    const budget = PROMPT_BUDGETS.workshopWidgets;
    for (const fragment of [
      `\`approach\` ≤ ${budget.creativeApproachCharacters} characters`,
      `\`direction\` ≤ ${budget.creativeDirectionCharacters} characters`,
      `\`prose\` ≤ ${budget.creativeProseCharacters.toLocaleString('en-US')} characters`,
      `\`tradeoff.gain\` and \`tradeoff.cost\` ≤ ${budget.creativeTradeoffCharacters} characters each`,
      `At most ${budget.creativeFlagsPerCard} \`invariantFlags\` per card`,
      `flag \`note\` ≤ ${budget.creativeFlagNoteCharacters} characters`
    ]) {
      expect(prompt).toContain(fragment);
    }
    expect(prompt).toContain("Target 60–100% of the subject's length");
  });

  it('declares every Show vs. Tell response ceiling to the model', () => {
    const prompt = fs.readFileSync(
      path.resolve(SRC_ROOT, '..', 'resources', 'system-prompts', 'show-vs-tell', '00-show-vs-tell.md'),
      'utf8'
    );
    const budget = PROMPT_BUDGETS.workshopWidgets;
    for (const fragment of [
      `\`prose\` ≤ ${budget.showVsTellProseCharacters.toLocaleString('en-US')} characters`,
      `\`direction\` ≤ ${budget.showVsTellDirectionCharacters} characters.`,
      `\`gains\` and \`costs\` ≤ ${budget.showVsTellGainsCharacters} characters each`,
      `\`channels\` holds 1–${budget.showVsTellChannelsPerVariant} channel ids, without repeats`,
      `At most ${budget.showVsTellFlagsPerVariant} \`invariantFlags\` per variant`,
      `flag \`note\` ≤ ${budget.showVsTellFlagNoteCharacters} characters`,
      `${budget.showVsTellVariantsPerGroupMinimum}–${budget.showVsTellVariantsPerGroup} variants per group`,
      `${budget.showVsTellVariantsMinimum}–${budget.showVsTellVariants} variants in total`,
      `The whole response ≤ ${budget.showVsTellResponseCharacters.toLocaleString('en-US')} characters`
    ]) {
      expect(prompt).toContain(fragment);
    }
    // Gains and costs share one stated ceiling, so the two budgets must agree.
    expect(budget.showVsTellCostsCharacters).toBe(budget.showVsTellGainsCharacters);
  });

  it('recognizes mutable, field, and suffix-style budget declarations', () => {
    const source = [
      'let MAX_WORDS = 10;',
      'const PERSONA_BRIEF_MAX = 500;',
      'const CONTEXT_CAP = 100;',
      'class Limits {',
      '  private static MAX_ITEMS = 5;',
      '  readonly TOKEN_CEILING = 20;',
      '  public BATCH_THRESHOLD = 3;',
      '}'
    ].join('\n');
    const declarations = collectLimitDeclarationNames(source);

    expect(declarations).toEqual([
      'MAX_WORDS',
      'PERSONA_BRIEF_MAX',
      'CONTEXT_CAP',
      'MAX_ITEMS',
      'TOKEN_CEILING',
      'BATCH_THRESHOLD'
    ]);
  });

  it('keeps prompt-side max and limit constants in the central budget table', () => {
    const offenders = collectTypeScriptFiles(SRC_ROOT).flatMap((file) => {
      const source = fs.readFileSync(file, 'utf8');
      const declarations = collectLimitDeclarationNames(source, file);
      return declarations
        .map(name => `${path.relative(SRC_ROOT, file)}:${name}`)
        .filter(witness => !NON_PROMPT_LIMITS.has(witness));
    });

    expect(offenders).toEqual([]);
  });
});
