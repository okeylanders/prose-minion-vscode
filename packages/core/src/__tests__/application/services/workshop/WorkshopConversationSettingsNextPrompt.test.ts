/**
 * The next-prompt setting in the live room (ADR 2026-12-04, addendum
 * 2026-12-09, N3; N13: the optional instructions' `nextPrompt` entry, ADR
 * 2026-12-09 D9): read live, on unless explicitly false, and a change
 * rebuilds every retained persona prompt, so the section arrives or leaves
 * with the writer's next message. No change rebuilds nothing.
 */
import { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { LogSink, SettingsStore } from '@/platform';
import {
  DEFAULT_WORKSHOP_WRITER_PROFILE,
  DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS,
  type WorkshopConversationBehavior
} from '@messages';

const behavior: WorkshopConversationBehavior = {
  interactionMode: 'balanced',
  expressionLevel: 'full',
  relationalDepth: 'attuned',
  carryCuesThroughSession: true,
  proactiveAssistance: true
};

function room(initial: unknown) {
  const state: { suggestions: unknown } = { suggestions: initial };
  const session = new WorkshopSessionService(() => 1, behavior);
  session.setExcerpt({ text: 'Alice falls.', source: { kind: 'manual' } });
  session.beginPersonaMessage('host-open', 'Start.');
  session.completeRun('host-open', 'Ready.', undefined, false, 'host-conv');
  const settings = {
    get: jest.fn((_section: string, key: string) => {
      switch (key) {
        case 'workshop.writerProfile': return DEFAULT_WORKSHOP_WRITER_PROFILE;
        case 'workshop.webResearch': return DEFAULT_WORKSHOP_WEB_RESEARCH_SETTINGS;
        case 'workshop.projectMemory': return 'off';
        case 'workshop.fileEdits': return 'ask';
        case 'workshop.reactions.personas': return true;
        case 'workshop.instructions.nextPrompt': return state.suggestions;
        default: return behavior;
      }
    }),
    update: jest.fn().mockResolvedValue(undefined)
  } as unknown as SettingsStore;
  const assistant = {
    replaceWorkshopConversationSettings: jest.fn().mockResolvedValue(undefined)
  } as unknown as jest.Mocked<AssistantToolService>;
  const log = { appendLine: jest.fn() } as unknown as jest.Mocked<LogSink>;
  const service = new WorkshopConversationSettingsService(session, assistant, settings, log, new WorkshopWriterProfileService(settings, log));
  return { state, service, assistant, log };
}

describe('the next-prompt setting in the live room', () => {
  it('is read live: unset and anything but false are on', () => {
    const { state, service } = room(undefined);
    expect(service.optionalInstructions().nextPrompt).toBe(true);
    state.suggestions = false;
    expect(service.optionalInstructions().nextPrompt).toBe(false);
    state.suggestions = 'no';
    expect(service.optionalInstructions().nextPrompt).toBe(true);
  });

  it('rebuilds the persona prompts when it turns off, and again when it turns on', async () => {
    const { state, service, assistant, log } = room(true);
    state.suggestions = false;
    await expect(service.syncFromSettings()).resolves.toEqual({ changed: true, deferred: false });
    expect(assistant.replaceWorkshopConversationSettings).toHaveBeenCalledTimes(1);
    expect(log.appendLine).toHaveBeenCalledWith('[WorkshopConversationSettingsService] Next prompt suggestions off; persona prompts rebuilt');
    state.suggestions = true;
    await service.syncFromSettings();
    expect(assistant.replaceWorkshopConversationSettings).toHaveBeenCalledTimes(2);
    expect(log.appendLine).toHaveBeenCalledWith('[WorkshopConversationSettingsService] Next prompt suggestions on; persona prompts rebuilt');
  });

  it('rebuilds nothing when it did not change (unset and true are one)', async () => {
    const { state, service, assistant } = room(undefined);
    state.suggestions = true;
    await expect(service.syncFromSettings()).resolves.toEqual({ changed: false, deferred: false });
    expect(assistant.replaceWorkshopConversationSettings).not.toHaveBeenCalled();
  });
});
