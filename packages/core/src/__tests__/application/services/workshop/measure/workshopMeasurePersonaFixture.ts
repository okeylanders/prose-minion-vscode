import type { WorkshopAnalysisSidePass } from '@/application/services/workshop/WorkshopAnalysisSidePass';
import type { WorkshopResourceSources } from '@/application/services/workshop/WorkshopResourceCapability';
import type { WorkshopTranscriptRecallPort } from '@/application/services/workshop/recall/WorkshopTranscriptRecallCapability';
import { WorkshopPersonaCapabilityFactory, type WorkshopPersonaCapabilityTurn } from '@/application/services/workshop/WorkshopPersonaCapability';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import type { WorkshopExcerptInput } from '@/application/services/workshop/WorkshopSessionRecords';
import type { WorkshopMeasurePort } from '@/application/services/workshop/measure/WorkshopMeasurePort';
import { offProjectMemory } from '../memory/projectMemoryTestPorts';
import { noProjectLenses } from '../lens/lensLibraryFixtures';
import { unavailableHelpReference } from '../help/unavailableHelpReference';
import { unavailableFileHistory } from '../history/unavailableFileHistory';
import { unavailableProjectLocations } from '../locations/unavailableProjectLocations';
import { WorkshopContextTallyRecorder } from '@services/analysis/WorkshopContextTally';
import type { DictionaryService } from '@services/dictionary/DictionaryService';

/** A real participant and ledger; the port is the boundary to the deterministic services. */
export function measurePersona(options: { excerpt?: string | WorkshopExcerptInput; selectedTexts?: WorkshopPersonaCapabilityTurn['selectedTexts'] } = {}) {
  const session = new WorkshopSessionService(() => 7);
  if (options.excerpt) {
    session.setExcerpt(typeof options.excerpt === 'string'
      ? { text: options.excerpt, source: { kind: 'manual' } }
      : options.excerpt);
  } else {
    session.setSessionScope('open');
  }
  session.beginPersonaMessage('measure-turn', 'What does the text show?');
  const log = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const tally = new WorkshopContextTallyRecorder();
  const controller = new AbortController();
  const run: jest.MockedFunction<WorkshopMeasurePort['run']> = jest.fn();
  const capability = new WorkshopPersonaCapabilityFactory(
    {} as DictionaryService, {} as WorkshopAnalysisSidePass,
    { createProvider: jest.fn() } as unknown as WorkshopResourceSources,
    session, log, {} as WorkshopTranscriptRecallPort, offProjectMemory,
    noProjectLenses, unavailableHelpReference, unavailableFileHistory, unavailableProjectLocations,
    undefined, { run }
  ).create({
    requestId: 'measure-turn', personaId: 'jill', owner: { kind: 'host' },
    excerpt: session.getExcerpt(), excerptVersion: session.getExcerptVersion(),
    selectedTexts: options.selectedTexts, signal: controller.signal, contextTally: tally,
    events: { status: jest.fn(), turnCompleted: jest.fn(), sessionChanged: jest.fn() }
  });
  return { session, log, tally, controller, run, capability };
}
