/**
 * A pressed edit offer's answer never keeps a suggested next message (ADR
 * 2026-12-04, addendum 2026-12-09, N2; PR #435 review P3-1), over the
 * scripted room: the real press, its staging and its own completion. The
 * frame is stripped, counted as `wrong-run`, and never warns the writer (a
 * fixed-format answer has nothing to ask for again).
 */

import { editOfferFrame, fakeFileEditStaging } from '@/__tests__/application/services/workshop/fileEdits/fileEditFixtures';
import { workshopTrailerWarningView } from '@/application/services/workshop/trailerOutcomes/WorkshopTrailerWarningView';
import { ScriptedWorkshopRoom } from './ScriptedWorkshopRoom';

const SAID = "The Rabbit's line would land harder cut short.";
const NONE = '<prose-minion-no-file-edit><why>The chapter already reads well.</why></prose-minion-no-file-edit>';
const SUGGESTION = '<prose-minion-next-prompt>Can you look at the ending next?</prose-minion-next-prompt>';

describe('an edit offer\'s answer and a suggested next message (N2)', () => {
  it('drops the suggestion as wrong-run, keeps the answer, and raises no warning', async () => {
    const staging = fakeFileEditStaging();
    const room = new ScriptedWorkshopRoom().start();
    const source = await room.withStagedReply(`${SAID}\n\n${editOfferFrame({ kind: 'rewrites' })}`, staging,
      (reply) => room.hostMessage('Read the first page.', { reply }));
    const answer = (await room.editOfferPress(source, 'rewrites', `${NONE}\n${SUGGESTION}`, staging))!;
    expect(answer.editOfferAnswer).toMatchObject({ outcome: 'none' });
    expect(answer.nextPrompt).toBeUndefined();
    expect(answer.content).not.toContain('ending next');
    expect(answer.trailerOutcomes?.nextPrompt).toEqual({ kept: 0, dropped: [{ reason: 'wrong-run', count: 1 }] });
    expect(workshopTrailerWarningView(answer)).toBeUndefined();
  });
});
