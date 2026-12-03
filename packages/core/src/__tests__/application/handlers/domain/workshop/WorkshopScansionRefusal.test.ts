import { MessageType } from '@messages';
import { SCANSION_REFUSALS } from '@services/analysis/scansion/ScansionReports';
import { createWorkshopRouteTestHarness, message } from './WorkshopRouteTestHarness';

/**
 * A Scansion run the host refuses (PR #360 F-02): the Workshop's Tools
 * picker says why in the host's words. It is never reported as a failure
 * to retain a conversation, and nothing is sent to a model.
 */
describe('a refused Scansion run from the Workshop Tools picker', () => {
  it('shows the host\'s refusal, lands no report, and starts no persona synthesis', async () => {
    const { router, service, session, postMessage, pin } = createWorkshopRouteTestHarness();
    await pin();
    const refusal = SCANSION_REFUSALS.tooLong(3000);
    service.analyzeWritingTools.mockResolvedValueOnce({
      toolName: 'writing_tools_scansion', content: refusal, timestamp: new Date(), hostRefusal: true
    } as never);

    await router.route(message(MessageType.WORKSHOP_RUN_TOOL, { toolId: 'scansion' }) as never);

    const errors = postMessage.mock.calls.map(([posted]) => posted).filter(posted => posted.type === MessageType.ERROR);
    expect(errors).toHaveLength(1);
    expect(errors[0].payload.message).toBe('Scansion didn’t run.');
    expect(errors[0].payload.details).toBe(
      'This passage is about 3,000 words, and a Scansion report reads up to 2,000 at a time. ' +
      'Select one scene or a shorter passage and run it again. Nothing was sent to a model.'
    );
    expect(JSON.stringify(errors)).not.toContain('retain');
    // The run is given up as any failed tool run is: no report turn lands, and the host persona is never asked to synthesize.
    expect(session.readRoomLedger().filter(turn => turn.role !== 'user')).toEqual([]);
    expect(service.startWorkshopPersonaConversation).not.toHaveBeenCalled();
    expect(service.continueConversation).not.toHaveBeenCalled();
  });
});
