import {
  MessageType, type CadenceDrawingView, type CadenceExtensionToWebviewMessage,
  type CadenceSentenceView, type CadenceSourceView, type CadenceWebviewToExtensionMessage, type CadenceWordView,
  type ExtensionToWebviewMessage, type WebviewToExtensionMessage
} from '@messages';
import type {
  CadenceDrawing, CadenceDrawingSentence, CadenceDrawingWord, CadenceSourcePreview
} from '@/application/services/cadence/CadenceSnapshots';

/** Assert the keys as well as both directions of assignability, including formerly optional fields. */
type SameFields<A, B> = [A, B, keyof A, keyof B] extends [B, A, keyof B, keyof A] ? true : false;

describe('Cadence sidebar messages', () => {
  it('matches the frozen display projection at each level', () => {
    const projections: [
      SameFields<CadenceDrawingView, CadenceDrawing>,
      SameFields<CadenceSourceView, CadenceSourcePreview>,
      SameFields<CadenceSentenceView, CadenceDrawingSentence>,
      SameFields<CadenceWordView, CadenceDrawingWord>
    ] = [true, true, true, true];
    expect(projections.every(Boolean)).toBe(true);
  });

  it('registers five writer intents and three host replies in their respective unions', () => {
    const intents = {
      [MessageType.CADENCE_SOURCE_REQUEST]: { requestId: 'r1', source: 'file' },
      [MessageType.CADENCE_MEASURE]: { requestId: 'r2', source: 'selection' },
      [MessageType.CADENCE_COPY]: { requestId: 'r3', snapshotId: 'capture' },
      [MessageType.CADENCE_SHOW_SENTENCE]: { requestId: 'r4', snapshotId: 'capture', sentenceId: 'F1:S1' },
      [MessageType.CADENCE_EDIT_PRONUNCIATION]: { requestId: 'r5', snapshotId: 'capture', intent: 'save', editId: 'sheet', pattern: '1 0' }
    } satisfies { [T in CadenceWebviewToExtensionMessage['type']]: Extract<WebviewToExtensionMessage, { type: T }>['payload'] };
    const replies = {
      [MessageType.CADENCE_SOURCE]: { requestId: 'r1', source: 'file', status: 'refused', reason: 'noEditor', message: 'No file is open.' },
      [MessageType.CADENCE_MEASURE_RESULT]: { requestId: 'r2', status: 'superseded' },
      [MessageType.CADENCE_ACTION_RESULT]: { requestId: 'r3', status: 'copied' }
    } satisfies { [T in CadenceExtensionToWebviewMessage['type']]: Extract<ExtensionToWebviewMessage, { type: T }>['payload'] };
    expect(Object.keys(intents)).toEqual(['cadence_source_request', 'cadence_measure', 'cadence_copy', 'cadence_show_sentence', 'cadence_edit_pronunciation']);
    expect(Object.keys(replies)).toEqual(['cadence_source', 'cadence_measure_result', 'cadence_action_result']);

    const directions: [
      Extract<ExtensionToWebviewMessage, { type: CadenceWebviewToExtensionMessage['type'] }>,
      Extract<WebviewToExtensionMessage, { type: CadenceExtensionToWebviewMessage['type'] }>
    ][] = [];
    // This check fails to compile if any of these messages becomes sendable in both directions.
    const crossovers: [never, never][] = directions;
    expect(crossovers).toEqual([]);
  });
});
