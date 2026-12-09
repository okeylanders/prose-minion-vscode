/**
 * The install record (tabs follow-ups item 0): what an install's prompts hold
 * survives an apply that was still rebuilding the conversations it replaced,
 * and a rollback after an install leaves the restored prompts unknown.
 */

import { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopWriterProfileService } from '@/application/services/workshop/WorkshopWriterProfileService';
import type { AssistantToolService } from '@services/analysis/AssistantToolService';
import type { LogSink, SettingsStore } from '@/platform';
import { DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR, type WorkshopWriterProfile } from '@messages';

const aboutYouOn: WorkshopWriterProfile = { enabled: true, preferredAddress: 'Alice', bio: 'Alice writes about a late rabbit.' };
const aboutYouOff: WorkshopWriterProfile = { ...aboutYouOn, enabled: false };

function setup() {
  let profile = aboutYouOn;
  const settings = {
    get: jest.fn((_section: string, key: string) =>
      key === 'workshop.writerProfile' ? profile : key === 'workshop.conversationBehavior' ? DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR : undefined),
    update: jest.fn().mockResolvedValue(undefined)
  } as unknown as SettingsStore;
  const replace = jest.fn<Promise<void>, Parameters<AssistantToolService['replaceWorkshopConversationSettings']>>()
    .mockResolvedValue(undefined);
  const assistant = { replaceWorkshopConversationSettings: replace } as unknown as AssistantToolService;
  const log = { appendLine: jest.fn(), clear: jest.fn(), show: jest.fn() } as LogSink;
  const session = new WorkshopSessionService(() => 1, DEFAULT_WORKSHOP_CONVERSATION_BEHAVIOR);
  session.setExcerpt({ text: 'The rabbit ran.', source: { kind: 'manual' } });
  session.beginPersonaMessage('open', 'Start.');
  session.completeRun('open', 'Ready.', undefined, false, 'host-alice');
  const service = new WorkshopConversationSettingsService(
    session, assistant, settings, log, new WorkshopWriterProfileService(settings, log)
  );
  return { service, replace, turnAboutYouOff: () => { profile = aboutYouOff; } };
}

const rebuiltWith = (call: Parameters<AssistantToolService['replaceWorkshopConversationSettings']>): WorkshopWriterProfile => call[2];

describe('WorkshopConversationSettingsService install record (tabs follow-ups item 0)', () => {
  it('keeps the install record when an apply still rebuilding the replaced conversations settles after it', async () => {
    const { service, replace, turnAboutYouOff } = setup();
    let finishRebuild!: () => void;
    replace.mockImplementationOnce(() => new Promise<void>((resolve) => { finishRebuild = resolve; }));

    turnAboutYouOff();
    const applying = service.syncFromSettings();
    await new Promise((resolve) => setImmediate(resolve));
    expect(replace).toHaveBeenCalledTimes(1);
    // The install binds conversations built with the profile it read before About you turned off.
    const adopting = service.adoptInstalledPrompts(aboutYouOn);
    finishRebuild();
    await applying;
    await adopting;

    expect(replace).toHaveBeenCalledTimes(2);
    expect(rebuiltWith(replace.mock.calls[1]).enabled).toBe(false);
    expect(service.syncWriterProfile()).toBeUndefined();
  });

  it('records an install that matches the setting without rebuilding', () => {
    const { service, replace } = setup();
    expect(service.adoptInstalledPrompts(aboutYouOn)).toBeUndefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it('forgets nothing after a rollback with no install since its mark', () => {
    const { service, replace } = setup();
    const mark = service.installedPromptsMark();
    service.forgetInstalledPrompts(mark);
    expect(service.syncWriterProfile()).toBeUndefined();
    expect(replace).not.toHaveBeenCalled();
  });

  it('rebuilds the restored prompts on the next send after a rollback that followed an install', async () => {
    const { service, replace, turnAboutYouOff } = setup();
    const mark = service.installedPromptsMark();
    service.adoptInstalledPrompts(aboutYouOn);
    // About you turns off after the install bound: the apply rebuilds only the installed conversations.
    turnAboutYouOff();
    await service.syncFromSettings();
    expect(replace).toHaveBeenCalledTimes(1);

    service.forgetInstalledPrompts(mark);
    const sync = service.syncWriterProfile('host-alice');
    expect(sync).toBeDefined();
    await sync;
    expect(replace).toHaveBeenCalledTimes(2);
    expect(rebuiltWith(replace.mock.calls[1]).enabled).toBe(false);
    expect(service.syncWriterProfile('host-alice')).toBeUndefined();
  });
});
