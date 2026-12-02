import * as React from 'react';
import {
  MessageType, type CadenceActionResultMessage, type CadenceDrawingView, type CadenceMeasureResultMessage,
  type CadenceMeasureResultPayload, type CadenceProjectView, type CadencePronunciationSheetView,
  type CadencePronunciationTarget, type CadenceSourceMessage, type CadenceSourceMode, type CadenceSourcePayload,
  type CadenceWebviewToExtensionMessage
} from '@messages';
import type { AppMessagePort } from '../../ports/AppMessagePort';

export type CadenceOverlay = 'twins' | 'sags' | 'breaths' | 'pileups';
export type CadenceOverlays = Record<CadenceOverlay, boolean>;
export type CadenceActionNotice = { status: 'success' | 'refused'; message: string };

export interface CadencePersistence {
  cadenceSource: CadenceSourceMode;
  cadenceOverlays: CadenceOverlays;
}

function preferences(raw: unknown): CadencePersistence {
  const saved = raw as Partial<CadencePersistence> | null;
  const flags = saved?.cadenceOverlays;
  return {
    cadenceSource: saved?.cadenceSource === 'file' ? 'file' : 'selection',
    cadenceOverlays: {
      twins: flags?.twins !== false, sags: flags?.sags !== false,
      breaths: flags?.breaths !== false, pileups: flags?.pileups !== false
    }
  };
}

type EditRequest = {
  requestId: string;
  target: CadencePronunciationTarget;
  intent: 'open' | 'openForRemove' | 'save' | 'remove';
};

type EditCommand =
  | { intent: 'open'; target: CadencePronunciationTarget }
  | { intent: 'save'; editId: string; pattern: string }
  | { intent: 'remove'; editId: string };

export type UseCadenceReturn = ReturnType<typeof useCadence>;

/** A preview follows the editor. A measurement and its actions belong to one explicit press. */
export function useCadence(vscode: Pick<AppMessagePort, 'getState' | 'postMessage'>) {
  const [initial] = React.useState(() => preferences(vscode.getState()));
  const [choice, setChoiceState] = React.useState(initial.cadenceSource);
  const choiceNow = React.useRef(choice);
  const [overlays, setOverlays] = React.useState(initial.cadenceOverlays);
  const [preview, setPreview] = React.useState<CadenceSourcePayload>();
  const [measurement, setMeasurement] = React.useState<CadenceDrawingView>();
  const [project, setProject] = React.useState<CadenceProjectView>();
  const [refusal, setRefusal] = React.useState<Extract<CadenceMeasureResultPayload, { status: 'refused' }>>();
  const [measuring, setMeasuring] = React.useState(false);
  const [sheet, setSheet] = React.useState<CadencePronunciationSheetView>();
  const [editing, setEditing] = React.useState(false);
  const [actionNotice, setActionNotice] = React.useState<CadenceActionNotice>();
  const [focusRequest, setFocusRequest] = React.useState<{ target: CadencePronunciationTarget; sequence: number }>();

  const [prefix] = React.useState(() => 'cadence-' + Math.random().toString(36).slice(2));
  const sequence = React.useRef(0);
  const live = React.useRef(true);
  const sourceId = React.useRef<string>();
  const measureId = React.useRef<string>();
  const edit = React.useRef<EditRequest>();
  const utility = React.useRef<{ requestId: string; success: 'copied' | 'revealed' }>();
  const heldId = React.useRef<string>();
  React.useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const nextId = React.useCallback(() => prefix + '-' + ++sequence.current, [prefix]);
  const post = React.useCallback(<T extends CadenceWebviewToExtensionMessage['type']>(
    type: T, payload: Extract<CadenceWebviewToExtensionMessage, { type: T }>['payload']
  ) => {
    vscode.postMessage({ type, payload, source: 'webview.metrics.cadence', timestamp: Date.now() });
  }, [vscode]);

  const requestSource = React.useCallback(() => {
    if (!live.current) { return; }
    sourceId.current = nextId();
    post(MessageType.CADENCE_SOURCE_REQUEST, { requestId: sourceId.current, source: choiceNow.current });
  }, [nextId, post]);

  const setChoice = React.useCallback((source: CadenceSourceMode) => {
    if (!live.current || source === choiceNow.current) { return; }
    choiceNow.current = source;
    setChoiceState(source);
    setPreview(undefined);
    measureId.current = undefined;
    setMeasuring(false);
    setRefusal(undefined);
    requestSource();
  }, [requestSource]);

  const handleSource = React.useCallback(({ payload }: CadenceSourceMessage) => {
    if (live.current && payload.requestId === sourceId.current && payload.source === choiceNow.current) {
      setPreview(payload);
    }
  }, []);

  const measure = React.useCallback(() => {
    if (!live.current) { return; }
    edit.current = undefined;
    utility.current = undefined;
    setEditing(false);
    setSheet(undefined);
    setActionNotice(undefined);
    setFocusRequest(undefined);
    setRefusal(undefined);
    setMeasuring(true);
    measureId.current = nextId();
    post(MessageType.CADENCE_MEASURE, { requestId: measureId.current, source: choiceNow.current });
  }, [nextId, post]);

  const install = React.useCallback((drawing: CadenceDrawingView, list: CadenceProjectView) => {
    heldId.current = drawing.id;
    utility.current = undefined;
    setMeasurement(drawing);
    setProject(list);
    setRefusal(undefined);
  }, []);

  const handleMeasureResult = React.useCallback(({ payload }: CadenceMeasureResultMessage) => {
    if (!live.current || payload.requestId !== measureId.current) { return; }
    measureId.current = undefined;
    setMeasuring(false);
    if (payload.status === 'measured') {
      install(payload.snapshot, payload.project);
    } else if (payload.status === 'refused') {
      heldId.current = undefined;
      setMeasurement(undefined);
      setProject(undefined);
      setRefusal(payload);
    }
  }, [install]);

  const requestUtility = React.useCallback((sentenceId?: string) => {
    if (!live.current || !heldId.current || measureId.current) { return; }
    const requestId = nextId();
    const snapshotId = heldId.current;
    setActionNotice(undefined);
    if (sentenceId === undefined) {
      utility.current = { requestId, success: 'copied' };
      post(MessageType.CADENCE_COPY, { requestId, snapshotId });
    } else {
      utility.current = { requestId, success: 'revealed' };
      post(MessageType.CADENCE_SHOW_SENTENCE, { requestId, snapshotId, sentenceId });
    }
  }, [nextId, post]);

  const requestEdit = React.useCallback((target: CadencePronunciationTarget, command: EditCommand, removeAfterOpen = false) => {
    if (!live.current || !heldId.current || measureId.current) { return; }
    const requestId = nextId();
    const snapshotId = heldId.current;
    edit.current = { requestId, target, intent: removeAfterOpen ? 'openForRemove' : command.intent };
    utility.current = undefined;
    setEditing(true);
    setActionNotice(undefined);
    setFocusRequest(undefined);
    if (command.intent === 'open') { setSheet(undefined); }
    post(MessageType.CADENCE_EDIT_PRONUNCIATION, { requestId, snapshotId, ...command });
  }, [nextId, post]);

  const openSheet = React.useCallback((target: CadencePronunciationTarget) => {
    if (edit.current?.intent !== 'save' && edit.current?.intent !== 'remove') { requestEdit(target, { intent: 'open', target }); }
  }, [requestEdit]);

  const restoreFocus = React.useCallback((target: CadencePronunciationTarget) => {
    setFocusRequest({ target, sequence: ++sequence.current });
  }, []);

  const closeSheet = React.useCallback(() => {
    if (!live.current || edit.current?.intent === 'save' || edit.current?.intent === 'remove') { return; }
    const target = edit.current?.target ?? sheet?.target;
    edit.current = undefined;
    setSheet(undefined);
    setEditing(false);
    setActionNotice(undefined);
    if (target) { restoreFocus(target); }
  }, [sheet, restoreFocus]);

  const savePronunciation = React.useCallback((pattern: string) => {
    if (sheet?.available && !edit.current) { requestEdit(sheet.target, { intent: 'save', editId: sheet.editId, pattern }); }
  }, [requestEdit, sheet]);

  const removePronunciation = React.useCallback((target?: CadencePronunciationTarget) => {
    if (edit.current) { return; }
    if (target) { requestEdit(target, { intent: 'open', target }, true); }
    else if (sheet?.available && sheet.canRemove) { requestEdit(sheet.target, { intent: 'remove', editId: sheet.editId }); }
  }, [requestEdit, sheet]);

  const handleActionResult = React.useCallback(({ payload }: CadenceActionResultMessage) => {
    if (!live.current) { return; }
    if (utility.current?.requestId === payload.requestId) {
      const success = utility.current.success;
      utility.current = undefined;
      if (payload.status === 'refused') { setActionNotice({ status: 'refused', message: payload.message }); }
      else if (payload.status === success) {
        setActionNotice({ status: 'success', message: success === 'copied' ? 'Measures copied.' : 'Sentence selected.' });
      }
      return;
    }
    const pending = edit.current;
    if (!pending || pending.requestId !== payload.requestId) { return; }
    edit.current = undefined;
    setEditing(false);
    if (payload.status === 'editing') {
      if (pending.intent === 'openForRemove' && payload.sheet.available && payload.sheet.canRemove) {
        requestEdit(pending.target, { intent: 'remove', editId: payload.sheet.editId });
      } else if (pending.intent === 'open' || pending.intent === 'openForRemove') {
        setSheet(payload.sheet);
      }
    } else if ((payload.status === 'saved' && pending.intent === 'save') || (payload.status === 'removed' && pending.intent === 'remove')) {
      install(payload.snapshot, payload.project);
      setSheet(undefined);
      restoreFocus(pending.target);
      setActionNotice({ status: 'success', message: payload.status === 'saved' ? 'Pronunciation saved.' : 'Pronunciation removed.' });
    } else if (payload.status === 'refused') {
      setActionNotice({ status: 'refused', message: payload.message });
    }
  }, [install, requestEdit, restoreFocus]);

  const toggleOverlay = React.useCallback((name: CadenceOverlay) => {
    setOverlays(current => ({ ...current, [name]: !current[name] }));
  }, []);
  const persistedState = React.useMemo(() => ({ cadenceSource: choice, cadenceOverlays: overlays }), [choice, overlays]);
  return {
    choice, setChoice, overlays, toggleOverlay, preview, requestSource, handleSource,
    measurement, project, refusal, measuring, measure, handleMeasureResult, actionNotice,
    copy: () => requestUtility(), showSentence: (id: string) => requestUtility(id),
    editing, sheet, openSheet, closeSheet, savePronunciation, removePronunciation, focusRequest,
    handleActionResult, persistedState
  };
}
