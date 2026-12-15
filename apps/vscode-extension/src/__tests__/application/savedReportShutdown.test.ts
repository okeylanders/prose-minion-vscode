import { shutDownExtension } from '@app/application/extensionShutdown';

it('waits for accepted report writes even when Workshop flush rejects', async () => {
  const order: string[] = [];
  let finish!: () => void;
  const held = new Promise<void>(resolve => { finish = resolve; });
  const done = shutDownExtension({
    workshopPanel: { dispose: () => order.push('stop') },
    lightboxPanel: undefined, lightboxBoards: undefined, projectMemory: undefined, pinnedContext: undefined,
    workshopSessions: { flush: async () => { throw new Error('disk full'); } },
    savedReports: { shutDown: async () => { order.push('drain'); await held; order.push('saved'); } }
  }).catch(error => { order.push('failed'); return error; });
  await new Promise<void>(resolve => setImmediate(resolve));
  expect(order).toEqual(['stop', 'drain']);
  finish();
  expect(await done).toEqual(new Error('disk full'));
  expect(order).toEqual(['stop', 'drain', 'saved', 'failed']);
});
