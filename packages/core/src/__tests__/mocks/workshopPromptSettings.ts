/**
 * The conversation-settings seam a persistence coordinator reads, for tests
 * that never rebuild a prompt: the writer profile an install builds with, and
 * the install record (tabs follow-ups item 0) taken as a no-op.
 */

import type { WorkshopConversationSettingsService } from '@/application/services/workshop/WorkshopConversationSettingsService';
import { DEFAULT_WORKSHOP_WRITER_PROFILE, type WorkshopWriterProfile } from '@messages';

export function workshopPromptSettingsFake(
  writerProfile: () => WorkshopWriterProfile = () => DEFAULT_WORKSHOP_WRITER_PROFILE
): WorkshopConversationSettingsService {
  return {
    getWriterProfile: writerProfile,
    adoptInstalledPrompts: () => undefined,
    installedPromptsMark: () => 0,
    forgetInstalledPrompts: () => undefined
  } as unknown as WorkshopConversationSettingsService;
}
