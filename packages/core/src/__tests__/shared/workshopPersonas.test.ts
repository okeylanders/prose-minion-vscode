import * as fs from 'fs';
import * as path from 'path';
import {
  DEFAULT_WORKSHOP_PERSONA_ID,
  getWorkshopPersona,
  isWorkshopPersonaId,
  WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH,
  WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH,
  WORKSHOP_INTERACTION_MODE_PROMPT_PATHS,
  WORKSHOP_PERSONA_CATALOG,
  WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH,
  WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS,
  WORKSHOP_REACTIONS_PROMPT_PATH,
  WORKSHOP_REACTION_FREQUENCY_PROMPT_PATHS,
  WORKSHOP_REPLY_SPLIT_PROMPT_PATH,
  workshopOptionalInstructionPaths,
  WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH,
  WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH,
  WORKSHOP_HELP_CAPABILITY_PROMPT_PATH,
  WORKSHOP_HIGHLIGHTS_PROMPT_PATH,
  WORKSHOP_LOCATIONS_CAPABILITY_PROMPT_PATH,
  WORKSHOP_PROBLEMS_CAPABILITY_PROMPT_PATH,
  WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH,
  WORKSHOP_HISTORY_CAPABILITY_PROMPT_PATH,
  WORKSHOP_LENS_CAPABILITY_PROMPT_PATH,
  WORKSHOP_TODO_STATUS_PROMPT_PATH,
  WORKSHOP_PASSAGE_SEARCH_REQUEST_PROMPT_PATH,
  WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH,
  WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH,
  WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH,
  workshopPersonaSystemPromptPaths,
  workshopPersonaLabel
} from '@shared/constants/workshopPersonas';
import { WORKSHOP_CAPABILITY_OPERATIONS, WorkshopCapabilityOperation } from '@shared/types/workshopCapabilities';
import { isWorkshopPublishableCapabilityEvidence } from '@/application/services/workshop/WorkshopRoomAudience';

const PROMPTS_ROOT = path.resolve(__dirname, '..', '..', '..', 'resources', 'system-prompts');
const EXPECTED_IDS = ['jill', 'agnes', 'cliff', 'dev', 'edna', 'felix', 'harper', 'margot', 'penny', 'quinn', 'theo', 'wren'];
const SPECIALIST_SECTION_ORDER = [
  '## Who you are',
  '## Your craft jurisdiction',
  '## How you think',
  '## How you use your thinking space',
  '## How you sound',
  '## How you behave across turns',
  '## Relational depth signature',
  '## What you do not sound like',
  '## Voice in practice',
  '## Your shelf',
  '## Colleagues'
] as const;

describe('Workshop persona catalog and packaged prompts', () => {
  it('contains exactly the deterministic host roster with Jill as its default', () => {
    expect(WORKSHOP_PERSONA_CATALOG.map((persona) => persona.id)).toEqual(EXPECTED_IDS);
    expect(DEFAULT_WORKSHOP_PERSONA_ID).toBe('jill');
    expect(isWorkshopPersonaId('quinn')).toBe(true);
    expect(isWorkshopPersonaId('tool')).toBe(false);
    expect(getWorkshopPersona('wren')?.specialty).toBe('Line craft');
    expect(workshopPersonaLabel('unknown-persona' as any)).toBe('unknown-persona');
  });

  it('uses unique, relative, contained prompt paths with non-empty curated prompt files', () => {
    const foundationPaths = WORKSHOP_PERSONA_CATALOG.map((persona) => persona.promptPath);
    const expressionPaths = WORKSHOP_PERSONA_CATALOG.map((persona) => persona.expressionProfilePath);
    const calibrationPaths = WORKSHOP_PERSONA_CATALOG.map(
      (persona) => persona.expressionCalibrationPath
    );
    const paths = [
      ...foundationPaths,
      ...expressionPaths,
      ...calibrationPaths,
      WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH,
      ...Object.values(WORKSHOP_INTERACTION_MODE_PROMPT_PATHS),
      WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH,
      ...Object.values(WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS),
      WORKSHOP_REACTIONS_PROMPT_PATH,
      ...Object.values(WORKSHOP_REACTION_FREQUENCY_PROMPT_PATHS)
    ];
    expect(new Set(foundationPaths).size).toBe(WORKSHOP_PERSONA_CATALOG.length);
    expect(new Set(expressionPaths).size).toBe(WORKSHOP_PERSONA_CATALOG.length);
    expect(new Set(calibrationPaths).size).toBe(calibrationPaths.length);

    for (const promptPath of paths) {
      expect(path.isAbsolute(promptPath)).toBe(false);
      expect(promptPath).not.toMatch(/(^|[\\/])\.\.([\\/]|$)/);
      const absolute = path.resolve(PROMPTS_ROOT, promptPath);
      expect(absolute.startsWith(`${PROMPTS_ROOT}${path.sep}`)).toBe(true);
      expect(fs.existsSync(absolute)).toBe(true);
      expect(fs.readFileSync(absolute, 'utf8').trim().length).toBeGreaterThan(0);
    }
  });

  it('conditionally assembles expression plus exactly one selected mode and depth', () => {
    for (const persona of WORKSHOP_PERSONA_CATALOG) {
      const expression = fs.readFileSync(
        path.resolve(PROMPTS_ROOT, persona.expressionProfilePath),
        'utf8'
      );
      expect(expression).toContain('## Your trait tensions');
      expect(expression).toContain('## Your verbal palette');
      expect(expression).toContain('At Full these behaviors reach their authored saturation');

      const subtlePaths = workshopPersonaSystemPromptPaths(
        'workshop-personas/base.md',
        persona,
        {
          interactionMode: 'conversational',
          expressionLevel: 'subtle',
          relationalDepth: 'reserved'
        }
      );
      expect(subtlePaths).toEqual([
        'workshop-personas/base.md',
        persona.promptPath,
        WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH,
        WORKSHOP_TODO_STATUS_PROMPT_PATH,
        WORKSHOP_PASSAGE_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH,
        WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH,
        WORKSHOP_HIGHLIGHTS_PROMPT_PATH,
        WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HELP_CAPABILITY_PROMPT_PATH,
        WORKSHOP_LOCATIONS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_PROBLEMS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HISTORY_CAPABILITY_PROMPT_PATH,
        WORKSHOP_LENS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH,
        WORKSHOP_INTERACTION_MODE_PROMPT_PATHS.conversational,
        WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH,
        WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS.reserved,
        WORKSHOP_REACTIONS_PROMPT_PATH,
        WORKSHOP_REPLY_SPLIT_PROMPT_PATH,
        ...workshopOptionalInstructionPaths()
      ]);

      const fullPaths = workshopPersonaSystemPromptPaths(
        'workshop-personas/base.md',
        persona,
        {
          interactionMode: 'conversational',
          expressionLevel: 'full',
          relationalDepth: 'attuned'
        }
      );
      expect(fullPaths).toEqual([
        'workshop-personas/base.md',
        persona.promptPath,
        WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH,
        WORKSHOP_TODO_STATUS_PROMPT_PATH,
        WORKSHOP_PASSAGE_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH,
        WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH,
        WORKSHOP_HIGHLIGHTS_PROMPT_PATH,
        WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HELP_CAPABILITY_PROMPT_PATH,
        WORKSHOP_LOCATIONS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_PROBLEMS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HISTORY_CAPABILITY_PROMPT_PATH,
        WORKSHOP_LENS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH,
        WORKSHOP_INTERACTION_MODE_PROMPT_PATHS.conversational,
        WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH,
        WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS.attuned,
        WORKSHOP_REACTIONS_PROMPT_PATH,
        WORKSHOP_REPLY_SPLIT_PROMPT_PATH,
        ...workshopOptionalInstructionPaths(),
        persona.expressionProfilePath
      ]);
      expect(fullPaths).not.toContain(WORKSHOP_INTERACTION_MODE_PROMPT_PATHS.analysis);
      expect(fullPaths).not.toContain(WORKSHOP_INTERACTION_MODE_PROMPT_PATHS.balanced);

      const amplifiedPaths = workshopPersonaSystemPromptPaths(
        'workshop-personas/base.md',
        persona,
        {
          interactionMode: 'conversational',
          expressionLevel: 'amplified',
          relationalDepth: 'reflective'
        }
      );
      expect(amplifiedPaths).toEqual([
        'workshop-personas/base.md',
        persona.promptPath,
        WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH,
        WORKSHOP_TODO_STATUS_PROMPT_PATH,
        WORKSHOP_PASSAGE_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_CATEGORY_SEARCH_REQUEST_PROMPT_PATH,
        WORKSHOP_DRAFT_EDIT_RUN_PROMPT_PATH,
        WORKSHOP_READ_ALOUD_REQUEST_PROMPT_PATH,
        WORKSHOP_HIGHLIGHTS_PROMPT_PATH,
        WORKSHOP_MEASURE_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HELP_CAPABILITY_PROMPT_PATH,
        WORKSHOP_LOCATIONS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_PROBLEMS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_SAVED_CAPABILITY_PROMPT_PATH,
        WORKSHOP_HISTORY_CAPABILITY_PROMPT_PATH,
        WORKSHOP_LENS_CAPABILITY_PROMPT_PATH,
        WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH,
        WORKSHOP_INTERACTION_MODE_PROMPT_PATHS.conversational,
        WORKSHOP_RELATIONAL_CONTRACT_PROMPT_PATH,
        WORKSHOP_RELATIONAL_DEPTH_PROMPT_PATHS.reflective,
        WORKSHOP_REACTIONS_PROMPT_PATH,
        WORKSHOP_REPLY_SPLIT_PROMPT_PATH,
        ...workshopOptionalInstructionPaths(),
        persona.expressionProfilePath,
        persona.expressionCalibrationPath
      ]);
    }
  });

  it('keeps the complete mode-neutral analysis grammar in BOTH participant system prompts', () => {
    const prompt = fs.readFileSync(
      path.resolve(PROMPTS_ROOT, WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH),
      'utf8'
    );
    expect(prompt).toContain('<excerptMode>inherit</excerptMode>');
    expect(prompt).toContain('<contextMode>prepend</contextMode>');
    for (const mode of ['inherit', 'prepend', 'replace', 'omit']) {
      expect(prompt).toContain(`\`${mode}\``);
    }
    expect(prompt).toContain('`omit` plus `omit` is legal');
    expect(prompt).toContain('never changes the room');

    // Sprint 13C (PR #89 review #2): guests are capability-bearing
    // participants, so the guest base carries the same grammar resource —
    // the injected capability protocol points the persona at its system
    // instructions, and they must actually be there.
    const guestPaths = workshopPersonaSystemPromptPaths(
      'workshop-personas/guest-base.md',
      WORKSHOP_PERSONA_CATALOG[0],
      {
        interactionMode: 'conversational',
        expressionLevel: 'subtle',
        relationalDepth: 'reserved'
      }
    );
    expect(guestPaths).toContain(WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH);
  });

  it('gives host and guest the same session-recall grammar, right after the analysis grammar (ADR 2026-10-05 §8)', () => {
    const behavior = { interactionMode: 'balanced', expressionLevel: 'full', relationalDepth: 'attuned' } as const;
    for (const base of ['workshop-personas/base.md', 'workshop-personas/guest-base.md']) {
      const paths = workshopPersonaSystemPromptPaths(base, WORKSHOP_PERSONA_CATALOG[0], behavior);
      expect(paths.indexOf(WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH))
        .toBe(paths.indexOf(WORKSHOP_ANALYSIS_CAPABILITY_PROMPT_PATH) + 1);
    }
    // Only the persona bases carry capability grammar.
    expect(workshopPersonaSystemPromptPaths('workshop-personas/other.md', WORKSHOP_PERSONA_CATALOG[0], behavior))
      .not.toContain(WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH);

    const grammar = fs.readFileSync(path.resolve(PROMPTS_ROOT, WORKSHOP_TRANSCRIPT_RECALL_CAPABILITY_PROMPT_PATH), 'utf8');
    for (const operation of ['transcript.catalog', 'transcript.search', 'transcript.read', 'transcript.todos', 'transcript.bookmarks', 'transcript.reactions', 'transcript.tabs']) {
      expect(grammar).toContain(`<prose-minion-tool-call name="${operation}">`);
    }
    expect(grammar).toContain('you do not remember it');
    expect(grammar).toContain('I can look back at saved sessions');
  });

  it('never ships a guest charter that denies the capabilities the run policy grants (review #2)', () => {
    const guestBase = fs.readFileSync(
      path.resolve(PROMPTS_ROOT, 'workshop-personas/guest-base.md'),
      'utf8'
    );
    expect(guestBase).not.toMatch(/no tools or Workshop capabilities/i);
    expect(guestBase).toContain('capability calls documented in your instructions');
  });

  it('tells guests which evidence the room receives, exactly as the audience policy decides (ADR 2026-10-05 §7)', () => {
    const guestBase = fs.readFileSync(path.resolve(PROMPTS_ROOT, 'workshop-personas/guest-base.md'), 'utf8')
      .replace(/\s+/g, ' ');
    const sharedList = /When your reply commits, the evidence it drew on is shared with the room along with it: ([^.]+)\./
      .exec(guestBase)?.[1];
    expect(sharedList).toBeDefined();
    expect(guestBase).toContain('Resource, saved-session and project-note catalogs and searches, and the list of open tabs, stay private, and so does a bookmark or reaction list that ' +
      'holds a row from a turn the whole room could not see.');
    expect(guestBase).toContain('Reading saved reports or dictionary history stays private to the requesting persona.');
    expect(guestBase).toContain('saved-session recall');
    expect(guestBase).toContain('the writer\'s lens library (`lens.*`)');
    expect(guestBase).toContain('What you read from the lens library and the Prose Minion reference stays private too, ' +
      'and so does a file\'s list of commits, and so does what you read of the project\'s context paths.');
    expect(guestBase).toContain('the project\'s context paths (`locations.*`)');
    expect(guestBase).toContain('a file\'s git history (`history.*`)');
    expect(guestBase).toContain('current Problems (`problems.read`)');
    expect(guestBase).toContain('The File Problems tool result stays private to the requesting persona.');
    // The old charter said every result stayed out of the room, which was never true of published evidence.
    expect(guestBase).not.toContain('not to the room');

    // How the guest charter names each operation's evidence; false: private discovery.
    const named = (operation: WorkshopCapabilityOperation): string | false => {
      switch (operation) {
        case 'dictionary.lookup':
        case 'dictionary.full-entry':
          return 'dictionary entries';
        case 'analysis.run':
          return 'analysis reports';
        case 'resource.read':
          return 'resource reads';
        case 'transcript.read':
          return 'saved-session reads';
        case 'transcript.todos':
          return 'to-do lists';
        // Published unless the host withheld it (ADR 2026-11-05 D7); the charter says when.
        case 'transcript.bookmarks':
          return 'bookmark lists';
        // Published unless withheld, as bookmark lists are (ADR 2026-12-04 D11).
        case 'transcript.reactions':
          return 'reaction lists';
        case 'memory.read':
          return 'project-note reads';
        // A diff is published as a file read is; the log is private discovery (ADR 2026-11-19 D15).
        case 'history.diff':
          return 'file-history diffs';
        case 'measure.stats':
        case 'measure.flags':
        case 'measure.frequency':
        case 'measure.search':
        case 'measure.cadence':
          return 'measure results';
        case 'resource.catalog':
        case 'resource.search':
        case 'transcript.catalog':
        case 'transcript.search':
        case 'transcript.tabs':
        case 'memory.catalog':
        case 'memory.search':
        // Private in v1, the read too (ADR 2026-11-17 D16).
        case 'reports.catalog':
        case 'reports.read':
        case 'dictionary.history':
        case 'dictionary.entry':
        case 'lens.catalog':
        case 'lens.read':
        case 'help.search':
        case 'help.read':
        case 'history.log':
        // The project's context paths are private discovery, whole (ADR 2026-11-19 D26).
        case 'locations.current':
        case 'locations.folders':
        case 'locations.check':
        case 'problems.read':
          return false;
      }
    };
    for (const operation of WORKSHOP_CAPABILITY_OPERATIONS) {
      const published = isWorkshopPublishableCapabilityEvidence({
        operation,
        status: 'success',
        requestSummary: operation,
        requestedByPersonaId: 'margot',
        invokedBy: { kind: 'personaGuest', personaId: 'margot' }
      });
      const phrase = named(operation);
      expect([operation, published]).toEqual([operation, phrase !== false]);
      if (phrase) {
        expect(sharedList).toContain(phrase);
      } else {
        // Private discovery, or a whole read-only family, which the charter says stays private whole (ADR 2026-11-17 D16).
        expect(operation).toMatch(/\.(catalog|search)$|^(lens|help)\.|^reports\.(catalog|read)$|^dictionary\.(history|entry)$|^history\.log$|^locations\.|^problems\.read$|^transcript\.tabs$/);
      }
    }
  });

  it('frames recall as a looked-up record in the host charter and the interaction contract, never as memory', () => {
    const base = fs.readFileSync(path.resolve(PROMPTS_ROOT, 'workshop-personas/base.md'), 'utf8');
    expect(base).toContain('Saved Workshop sessions returned through session recall are quoted records you looked up, not memories.');
    expect(base).toContain('you may also look back at the writer\'s other saved Workshop sessions');

    const contract = fs.readFileSync(path.resolve(PROMPTS_ROOT, WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH), 'utf8');
    const improv = contract.slice(contract.indexOf('## Persona improv before durable history'));
    expect(improv).toContain('A transcript returned by `transcript.*` is a record you looked up, never a memory and never persona state.');
    expect(improv).toContain('You still must not promise to remember anything across sessions');
    expect(improv).toContain('"I can look back at saved sessions."');
  });

  it('gives every persona a complete relational signature without selecting a level', () => {
    for (const persona of WORKSHOP_PERSONA_CATALOG) {
      const foundation = fs.readFileSync(
        path.resolve(PROMPTS_ROOT, persona.promptPath),
        'utf8'
      );
      expect(foundation).toContain('## Relational depth signature');
      expect(foundation).toContain('### Reserved');
      expect(foundation).toContain('### Attuned');
      expect(foundation).toContain('### Reflective');
      expect(foundation).toMatch(/(?:ceiling|limit|furthest|jurisdictional)/i);
      expect(foundation).toMatch(/(?:writer|selected|selection|choice)/i);
    }
  });

  it('ships reviewed Amplified calibrations for the complete persona roster', () => {
    const calibrated = WORKSHOP_PERSONA_CATALOG;
    expect(calibrated.map((persona) => persona.id)).toEqual(EXPECTED_IDS);

    for (const persona of calibrated) {
      const calibration = fs.readFileSync(
        path.resolve(PROMPTS_ROOT, persona.expressionCalibrationPath),
        'utf8'
      );
      expect(calibration).toContain('## Lexical gravity');
      expect(calibration).toContain('## Lexical field map');
      expect(calibration).toContain('**Neutral baseline:**');
      expect(calibration).toContain('## Signature activation');
      expect(calibration).toMatch(/substantive/i);
      expect(calibration).toMatch(/at least one/i);
      expect(calibration).toContain('## Communication gradients');
      expect(calibration).toContain('## Trait pressure');
      expect(calibration).toContain('## Amplification discipline');
      expect(calibration).toMatch(/Default:/);
      expect(calibration).toMatch(/(?:ceiling|closed|outside the range)/i);
    }
  });

  it('requires visible Amplified identity while bounding persona improv to the session', () => {
    const contract = fs.readFileSync(
      path.resolve(PROMPTS_ROOT, WORKSHOP_INTERACTION_CONTRACT_PROMPT_PATH),
      'utf8'
    );
    const jillProfile = fs.readFileSync(
      path.resolve(PROMPTS_ROOT, 'workshop-personas/expression-profiles/jill.md'),
      'utf8'
    );
    const jillCalibration = fs.readFileSync(
      path.resolve(PROMPTS_ROOT, 'workshop-personas/expression-calibrations/jill.md'),
      'utf8'
    );

    expect(contract).toContain('Full is the natural complete personality');
    expect(contract).toContain('Trait tensions are alive, not preemptive brakes');
    expect(contract).toContain('Every substantive reply makes at least one authored signature move visible');
    expect(contract).toContain('zero signature is under-expression');
    expect(contract).toContain('Persona improv before durable history');
    expect(contract).toContain('This is play, not hidden memory');
    expect(contract).toContain('noncanonical and session-bounded');
    expect(contract).toContain('not durable relationship canon');
    expect(contract).toContain('Harmless tics, awkward jokes, repeated phrases');
    expect(contract).not.toContain('do not invent one to seem alive');
    expect(jillProfile).toContain('Pop and YA shorthand');
    expect(jillProfile).toContain('Idiomatic pressure');
    expect(jillCalibration).toContain('Pop and YA memory');
    expect(jillCalibration).toContain('Mild cringe');
  });

  it('keeps runtime prompts product-safe rather than shipping authoring skills', () => {
    const paths = ['workshop-personas/base.md', ...WORKSHOP_PERSONA_CATALOG.map((persona) => persona.promptPath)];
    for (const promptPath of paths) {
      const content = fs.readFileSync(path.resolve(PROMPTS_ROOT, promptPath), 'utf8');
      expect(content).not.toMatch(/^---\s*\n/);
      expect(content).not.toContain('/Users/okeylanders');
      expect(content).not.toContain('zsh-setup');
      expect(content).not.toMatch(/\b(?:Codex|Claude)\b.*\b(?:skill|subagent|agent)\b/i);
    }
  });

  it('keeps every specialist prompt on the normalized persona schema', () => {
    for (const persona of WORKSHOP_PERSONA_CATALOG.filter(({ id }) => id !== 'jill')) {
      const content = fs.readFileSync(path.resolve(PROMPTS_ROOT, persona.promptPath), 'utf8');
      let previousSectionIndex = -1;

      for (const section of SPECIALIST_SECTION_ORDER) {
        const sectionIndex = content.indexOf(section);
        expect(sectionIndex).toBeGreaterThan(previousSectionIndex);
        previousSectionIndex = sectionIndex;
      }

      const voiceExamples = content.slice(
        content.indexOf('## Voice in practice'),
        content.indexOf('## Your shelf')
      );
      expect(voiceExamples.match(/^### /gm)).toHaveLength(3);
    }
  });

  it('gives hosts truthful autonomous access to configured project resources', () => {
    const base = fs.readFileSync(
      path.resolve(PROMPTS_ROOT, 'workshop-personas/base.md'),
      'utf8'
    );

    expect(base).toContain('when the turn contract advertises them, autonomously search and read configured project resources');
    expect(base).toContain('Before treating important context as unavailable');
    expect(base).toContain('inspect neighboring chapters');
    expect(base).toContain('project-bible facts');
    expect(base).toContain('do not need the writer to paste a path');
    expect(base).toContain('search directly instead of requesting the full catalog');
    expect(base).not.toContain('the three Workshop capabilities');
  });
});
