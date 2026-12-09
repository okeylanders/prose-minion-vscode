/**
 * The export's diagram round trip (ADR 2026-12-09 D7): the handler asks this
 * panel's webview by request id, takes only its own answer, reads each item
 * strictly, and gives up after `exportWaitMs` with nothing drawn.
 */

import { MessageRouter } from '@handlers/MessageRouter';
import { WorkshopSessionExportHandler } from '@handlers/domain/workshop/WorkshopSessionExportHandler';
import { MessageType, type WorkshopExportDiagramsRequestMessage } from '@messages';
import { PROMPT_BUDGETS } from '@shared/constants/promptBudgets';

const setup = (post?: () => Promise<boolean | void>) => {
  const posted: unknown[] = [];
  const log: string[] = [];
  const handler = new WorkshopSessionExportHandler(
    { export: jest.fn() }, { isSessionOperationPending: () => false },
    { openFileInDefaultApp: jest.fn(), openFileInEditor: jest.fn() } as never,
    async (message) => { posted.push(message); return post?.(); },
    { appendLine: (line: string) => log.push(line) } as never
  );
  const router = new MessageRouter();
  handler.registerRoutes(router);
  const request = () => posted.find((item) => (item as { type: string }).type === MessageType.WORKSHOP_EXPORT_DIAGRAMS_REQUEST) as WorkshopExportDiagramsRequestMessage;
  return { handler, router, request, log };
};

const answer = (requestId: string, diagrams: unknown[]) => ({
  type: MessageType.WORKSHOP_EXPORT_DIAGRAMS_RESULT, source: 'webview', timestamp: 1, payload: { requestId, diagrams }
});

describe('the export diagrams route', () => {
  it('asks the webview and resolves with its strict answers', async () => {
    const { handler, router, request, log } = setup();
    const pending = handler.renderDiagrams(['flowchart LR\n A', 'pie', 'gantt', 'x']);
    expect(request().payload.sources).toEqual(['flowchart LR\n A', 'pie', 'gantt', 'x']);
    await router.route(answer('someone-else', [{ svg: '<svg/>' }]) as never);
    await router.route(answer(request().payload.requestId, [
      { svg: '<svg/>' }, { reason: 'unsupported-diagram' }, { reason: 'made-up' }, 42
    ]) as never);
    const diagrams = await pending;
    expect([...diagrams]).toEqual([
      ['flowchart LR\n A', { svg: '<svg/>' }],
      ['pie', { reason: 'unsupported-diagram' }]
    ]);
    expect(log.join('\n')).not.toContain('flowchart');
  });

  it('gives up after the wait with nothing drawn', async () => {
    jest.useFakeTimers();
    try {
      const { handler } = setup();
      const pending = handler.renderDiagrams(['flowchart LR\n A']);
      jest.advanceTimersByTime(PROMPT_BUDGETS.workshopDrawings.exportWaitMs);
      expect((await pending).size).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ['not delivered', async () => false],
    ['post failed', async () => { throw new Error('webview disposed'); }]
  ])('answers at once with nothing drawn when the request is %s (release review P3-5)', async (why, post) => {
    jest.useFakeTimers();
    try {
      const { handler, log } = setup(post as () => Promise<boolean | void>);
      const settled = jest.fn();
      void handler.renderDiagrams(['flowchart LR\n A']).then(settled);
      await jest.advanceTimersByTimeAsync(0);
      expect(settled).toHaveBeenCalledWith(new Map());
      expect(log.join('\n')).toContain(`Diagrams not rendered (${why}) count=1`);
      expect(log.join('\n')).not.toContain('flowchart');
    } finally {
      jest.useRealTimers();
    }
  });
});
