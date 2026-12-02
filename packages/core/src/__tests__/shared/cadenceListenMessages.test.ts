import { MessageType } from '@messages';
import type { ExtensionToWebviewMessage, WebviewToExtensionMessage } from '@messages';
import type {
  CadenceListenWebviewToExtensionMessage, CadenceListenExtensionToWebviewMessage,
  CadenceListenPlanPayload, CadenceListenRunPayload, CadenceListenStopPayload
} from '@messages/cadenceListen';

type ExactKeys<T, K extends string> = [keyof T, K] extends [K, keyof T] ? true : false;

it('admits only host-issued measurement and plan references from the Listen controls', () => {
  const keys: [
    ExactKeys<CadenceListenPlanPayload, 'requestId' | 'snapshotId'>,
    ExactKeys<CadenceListenRunPayload, 'requestId' | 'snapshotId' | 'planKey' | 'runId'>,
    ExactKeys<CadenceListenStopPayload, 'requestId' | 'snapshotId' | 'runId'>
  ] = [true, true, true];
  expect(keys).toEqual([true, true, true]);
  const intent = {
    [MessageType.CADENCE_LISTEN_PLAN]: { requestId: 'price', snapshotId: 'snapshot' },
    [MessageType.CADENCE_LISTEN_RUN]: { requestId: 'press', snapshotId: 'snapshot', planKey: 'offer', runId: 'run' },
    [MessageType.CADENCE_LISTEN_STOP]: { requestId: 'stop', snapshotId: 'snapshot', runId: 'run' }
  } satisfies { [T in CadenceListenWebviewToExtensionMessage['type']]: Extract<WebviewToExtensionMessage, { type: T }>['payload'] };
  const ids = { requestId: 'press', snapshotId: 'snapshot', planKey: 'offer', runId: 'run' };
  const reply = {
    [MessageType.CADENCE_LISTEN_ESTIMATE]: { requestId: 'price', snapshotId: 'snapshot', status: 'ready', model: 'm', planKey: 'offer' },
    [MessageType.CADENCE_LISTEN_PROGRESS]: { ...ids, status: 'listening' },
    [MessageType.CADENCE_LISTEN_RESULT]: { ...ids, status: 'stopped' }
  } satisfies { [T in CadenceListenExtensionToWebviewMessage['type']]: Extract<ExtensionToWebviewMessage, { type: T }>['payload'] };
  const crossed: [
    Extract<ExtensionToWebviewMessage, { type: keyof typeof intent }>,
    Extract<WebviewToExtensionMessage, { type: keyof typeof reply }>
  ] extends [never, never] ? true : false = true;
  expect(crossed).toBe(true);
});
