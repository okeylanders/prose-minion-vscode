import { gzipSync } from 'node:zlib';
import { MessageType, type AnalyzeWritingToolsMessage, type AssistantExcerptSource, type ExtensionToWebviewMessage } from '@messages';
import { AnalysisHandler } from '@handlers/domain/AnalysisHandler';
import { MessageRouter } from '@handlers/MessageRouter';
import type { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION } from '@/application/services/workshop/widgets/WorkshopWidgetRecommendationOperations';
import type { AIResourceManager } from '@orchestration/AIResourceManager';
import type { AgentRunEngine } from '@orchestration/AgentRunEngine';
import type { ResourceLoaderService } from '@orchestration/ResourceLoaderService';
import { AssistantToolService } from '@services/analysis/AssistantToolService';
import { ScansionReports } from '@services/analysis/scansion/ScansionReports';
import { CadenceService } from '@services/measurement/CadenceService';
import type { ToolOptionsProvider } from '@services/shared/ToolOptionsProvider';
import { createFakeSettings } from '@/__tests__/mocks/platform';

export const passage = 'Alice leaned\non the rail.\r\n\r\nThe Hare nodded.\nTea cooled.';
export const modelReply = '### Quick Diagnostic\n\nS2 follows S1. It has 6 syllables.\n\n```markdown\nAlice nodded.\n```';
export const assistantRequest = (excerptSource?: AssistantExcerptSource): AnalyzeWritingToolsMessage => ({
  type: MessageType.ANALYZE_WRITING_TOOLS, source: 'webview.analysis', timestamp: 1,
  payload: { text: passage, focus: 'scansion', excerptSource }
});

export function scansionFixture() {
  const runInitial = jest.fn<ReturnType<AgentRunEngine['runInitial']>, Parameters<AgentRunEngine['runInitial']>>()
    .mockImplementation(async request => {
      request.options?.onToken?.(modelReply);
      return { content: modelReply, usedGuides: ['dialogue'], requestedResources: ['guide.md'],
        artifacts: [], finishReason: 'stop' } as never;
    });
  const manager = { ensureInitialized: async () => undefined, getEngine: () => ({ runInitial }),
    createGuideCapability: () => ({ catalog: 'guides' }), createWorkshopToolContextCapability: () => ({ catalog: 'resources' }),
    setStatusCallback: jest.fn() };
  const logs = { appendLine: jest.fn(), show: jest.fn(), clear: jest.fn() };
  const service = new AssistantToolService(manager as unknown as AIResourceManager,
    { getPromptLoader: () => ({ loadSharedPrompts: async () => 'shared', loadPrompts: async () => 'scansion' }) } as unknown as ResourceLoaderService,
    { getOptions: () => ({ includeCraftGuides: true, maxTokens: 1000, temperature: 0.7 }) } as unknown as ToolOptionsProvider,
    WORKSHOP_WIDGET_RECOMMENDATION_INSTRUCTION, logs);
  const cadence = new CadenceService(async () => gzipSync('PM-CADENCE\t2\t1\ntea\t1:1:0:IY1\n'), () => ({}));
  service.setScansionReports(new ScansionReports(cadence));
  return { service, cadence, runInitial, logs };
}

export function assistantRoutes(service: AssistantToolService, snapshots?: CadenceSnapshots,
  receive?: (message: ExtensionToWebviewMessage) => void) {
  const messages: ExtensionToWebviewMessage[] = [];
  const router = new MessageRouter();
  const handler = new AnalysisHandler(service, async message => {
    messages.push(message);
    receive?.(message);
  }, createFakeSettings(), snapshots);
  handler.registerRoutes(router);
  return { messages, router, handler };
}
