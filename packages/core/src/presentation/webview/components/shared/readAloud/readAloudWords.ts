/** What every surface that reads a passage aloud says in the same words (ADR 2026-12-29 D13). */
import type { ReadAloudAudioView, ReadAloudFailure } from '@messages';
import { speechVoiceName } from '@shared/utils/speechVoiceName';

export const READ_ALOUD_FAILURES: Record<ReadAloudFailure, string> = {
  provider: 'The audio didn’t come back: the provider returned an error. Nothing was kept, and the call may still be charged.',
  notAudio: 'The reply held no audio that could be played. Nothing was kept. The provider may charge for this call.',
  noKey: 'OpenRouter didn’t accept the API key, so nothing was read. Check the key in Settings.',
  credit: 'Your OpenRouter account is out of credit, so nothing was read.',
  budget: 'OpenRouter refused the call: the key’s spending limit or a budget is used up. Nothing was read.',
  rateLimited: 'The voice model is busy. Try again in a moment.',
  keyChanged: 'The API key changed while the audio was being generated. Nothing was kept. The call may still be charged.',
  notSaved: 'The audio came back but couldn’t be saved. Nothing was kept. The provider may charge for this call.'
};
export const READ_ALOUD_STOPPED = 'Stopped. No audio was kept. The call may still be charged in full.';
export const READ_ALOUD_UNPLAYABLE = 'This audio couldn’t be played here.';
export const READ_ALOUD_NOT_DELETED = 'The audio couldn’t be deleted. Try again.';

const followed: Record<NonNullable<ReadAloudAudioView['rhythm']>, string> = { measured: 'measured rhythm', report: 'rhythm and report', pauses: 'pauses only' };

/** "It cost $0.0980." after a call that kept nothing. */
export const wasCharged = (cost: string): string => cost.startsWith('cost $') ? `It ${cost}.` : `${cost[0].toUpperCase()}${cost.slice(1)}.`;
export const stoppedWords = (cost: string | undefined): string => cost ? `Stopped. No audio was kept. ${wasCharged(cost)}` : READ_ALOUD_STOPPED;
export const keptOn = (remote: boolean | undefined): string => remote ? 'on the remote machine' : 'on this computer';

/** "about 18 seconds", "about 8 minutes". */
export function aboutLength(seconds: number): string {
  if (seconds < 90) { const whole = Math.max(1, Math.round(seconds)); return `about ${whole} ${whole === 1 ? 'second' : 'seconds'}`; }
  return `about ${Math.round(seconds / 60)} minutes`;
}

/** "George · Eleven v4 Turbo · measured rhythm · cost $0.0129". */
export function audioFacts({ voice, modelName, rhythm, cost }: Pick<ReadAloudAudioView, 'voice' | 'modelName' | 'rhythm' | 'cost'>): string {
  return [speechVoiceName(voice).name, modelName, rhythm && followed[rhythm], cost.status === 'known' ? cost.text : cost.status === 'unreported' && 'cost not reported']
    .filter(Boolean).join(' · ');
}
