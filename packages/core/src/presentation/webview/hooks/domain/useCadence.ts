import * as React from 'react';
import {
  MessageType, type CadenceActionResultMessage, type CadenceDrawingView, type CadenceMeasureResultMessage,
  type CadenceMeasureResultPayload, type CadenceProjectView, type CadencePronunciationSheetView,
  type CadencePronunciationTarget, type CadenceSourceMessage, type CadenceSourceMode, type CadenceSourcePayload,
  type CadenceWebviewToExtensionMessage
} from '@messages';
import type { AppMessagePort } from '../../ports/AppMessagePort';
import { useCadenceListen, type CadenceListenActions, type CadenceListenState } from './useCadenceListen';
import { useReadAloud, type UseReadAloudReturn } from './useReadAloud';

export type CadenceOverlay = 'twins' | 'sags' | 'breaths' | 'pileups';
export type CadenceOverlays = Record<CadenceOverlay, boolean>;
export type CadenceActionNotice = { status: 'success' | 'refused' | 'refreshRequired'; message: string };

export interface CadenceState extends CadenceListenState {
  choice: CadenceSourceMode;
  overlays: CadenceOverlays;
  preview: CadenceSourcePayload | undefined;
  measurement: CadenceDrawingView | undefined;
  project: CadenceProjectView | undefined;
  refusal: MeasureRefusal | undefined;
  measuring: boolean;
  actionNotice: CadenceActionNotice | undefined;
  editing: boolean;
  writingPronunciation: boolean;
  sheet: CadencePronunciationSheetView | undefined;
  readAloud: UseReadAloudReturn;
  focusRequest: { target: CadencePronunciationTarget | { kind: 'measure' }; sequence: number } | undefined;
}

export interface CadenceActions extends Omit<CadenceListenActions, 'isListenRunning'> {
  setChoice(source: CadenceSourceMode): void;
  toggleOverlay(name: CadenceOverlay): void;
  requestSource(): void;
  releaseSource(): void;
  handleSource(message: CadenceSourceMessage): void;
  measure(): void;
  handleMeasureResult(message: CadenceMeasureResultMessage): void;
  copy(): void;
  showSentence(id: string): void;
  openSheet(target: CadencePronunciationTarget): void;
  closeSheet(): void;
  savePronunciation(pattern: string): void;
  removePronunciation(target?: CadencePronunciationTarget): void;
  handleActionResult(message: CadenceActionResultMessage): void;
}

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

function isWriting(intent?: EditRequest['intent']) {
  return intent === 'save' || intent === 'remove' || intent === 'openForRemove';
}

type MeasureRefusal = Extract<CadenceMeasureResultPayload, { status: 'refused' }>;

function matchesPreview(refusal: MeasureRefusal, preview: CadenceSourcePayload): boolean {
  if (preview.status === 'refused') { return refusal.reason === preview.reason; }
  const a = refusal.source;
  const b = preview.preview;
  if (b.choice === 'activeFile' && b.fileRevision) { return a?.fileRevision === b.fileRevision; }
  return !!a && 'bytes' in b && a.choice === b.choice && a.fileName === b.fileName && a.startLine === b.startLine
    && a.endLine === b.endLine && a.words === b.words && a.bytes === b.bytes;
}

type EditCommand =
  | { intent: 'open'; target: CadencePronunciationTarget }
  | { intent: 'save'; editId: string; pattern: string }
  | { intent: 'remove'; editId: string };

export type UseCadenceReturn = CadenceState & CadenceActions & {
  persistedState: CadencePersistence;
};

/** A preview follows the editor. A measurement and its actions belong to one explicit press. */
export function useCadence(vscode: Pick<AppMessagePort, 'getState' | 'postMessage'>, model?: string,
  credentialRevision?: string | number | boolean, confirmedModel?: string): UseCadenceReturn {
  const [initial] = React.useState(() => preferences(vscode.getState()));
  const [choice, setChoiceState] = React.useState(initial.cadenceSource);
  const choiceNow = React.useRef(choice);
  const [overlays, setOverlays] = React.useState(initial.cadenceOverlays);
  const [preview, setPreview] = React.useState<CadenceSourcePayload>();
  const [measurement, setMeasurement] = React.useState<CadenceDrawingView>();
  const [project, setProject] = React.useState<CadenceProjectView>();
  const [refusal, setRefusal] = React.useState<MeasureRefusal>();
  const [measuring, setMeasuring] = React.useState(false);
  const [sheet, setSheet] = React.useState<CadencePronunciationSheetView>();
  const [editIntent, setEditIntent] = React.useState<EditRequest['intent']>();
  const [actionNotice, setActionNotice] = React.useState<CadenceActionNotice>();
  const [focusRequest, setFocusRequest] = React.useState<CadenceState['focusRequest']>();

  const [prefix] = React.useState(() => 'cadence-' + Math.random().toString(36).slice(2));
  const sequence = React.useRef(0);
  const live = React.useRef(true);
  const sourceWatch = React.useRef<{ requestId: string; source: CadenceSourceMode }>();
  const currentPreview = React.useRef<CadenceSourcePayload>();
  const previewAtMeasure = React.useRef<CadenceSourcePayload>();
  const measureId = React.useRef<string>();
  const edit = React.useRef<EditRequest>();
  const utility = React.useRef<{ requestId: string; success: 'copied' | 'revealed' }>();
  const heldId = React.useRef<string>();
  const nextId = React.useCallback(() => prefix + '-' + ++sequence.current, [prefix]);
  const canStart = React.useCallback((id: string) => live.current && id === heldId.current
    && !measureId.current && !isWriting(edit.current?.intent), []);
  const audioRunning = React.useRef<() => boolean>(() => false);
  const canListen = React.useCallback((id: string) => canStart(id) && !audioRunning.current(), [canStart]);
  const { isListenRunning, ...listen } = useCadenceListen({ vscode, nextId, canStart: canListen, measurement, model, confirmedModel, credentialRevision });
  const canReadAloud = React.useCallback((id: string) => canStart(id) && !isListenRunning(), [canStart, isListenRunning]);
  const readAloud = useReadAloud({ vscode, nextId, canStart: canReadAloud, measurement, credentialRevision });
  audioRunning.current = readAloud.isRunning;
  /** One of the two paid calls is out. The measures it was priced from stay put. */
  const isPaying = React.useCallback(() => isListenRunning() || audioRunning.current(), [isListenRunning]);
  const post = React.useCallback(<T extends CadenceWebviewToExtensionMessage['type']>(
    type: T, payload: Extract<CadenceWebviewToExtensionMessage, { type: T }>['payload']
  ) => {
    vscode.postMessage({ type, payload, source: 'webview.metrics.cadence', timestamp: Date.now() });
  }, [vscode]);

  const requestSource = React.useCallback(() => {
    if (!live.current) { return; }
    const request = { requestId: nextId(), source: choiceNow.current };
    sourceWatch.current = request;
    post(MessageType.CADENCE_SOURCE_REQUEST, request);
  }, [nextId, post]);

  const releaseSource = React.useCallback(() => {
    const watch = sourceWatch.current;
    if (!watch) { return; }
    sourceWatch.current = undefined;
    post(MessageType.CADENCE_SOURCE_REQUEST, { ...watch, watch: false });
  }, [post]);

  React.useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      releaseSource();
    };
  }, [releaseSource]);

  const setChoice = React.useCallback((source: CadenceSourceMode) => {
    if (!live.current || source === choiceNow.current) { return; }
    choiceNow.current = source;
    setChoiceState(source);
    currentPreview.current = undefined;
    setPreview(undefined);
    measureId.current = undefined;
    setMeasuring(false);
    setRefusal(undefined);
    requestSource();
  }, [requestSource]);

  const handleSource = React.useCallback(({ payload }: CadenceSourceMessage) => {
    if (live.current && payload.requestId === sourceWatch.current?.requestId && payload.source === choiceNow.current) {
      currentPreview.current = payload;
      setPreview(payload);
      setRefusal(previous => previous && matchesPreview(previous, payload) ? previous : undefined);
    }
  }, []);

  const measure = React.useCallback(() => {
    if (!live.current || isWriting(edit.current?.intent) || isPaying()) { return; }
    edit.current = undefined;
    utility.current = undefined;
    setEditIntent(undefined);
    setSheet(undefined);
    setActionNotice(undefined);
    setFocusRequest(undefined);
    setRefusal(undefined);
    setMeasuring(true);
    previewAtMeasure.current = currentPreview.current;
    measureId.current = nextId();
    post(MessageType.CADENCE_MEASURE, { requestId: measureId.current, source: choiceNow.current });
  }, [nextId, post, isPaying]);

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
      const latest = currentPreview.current;
      const moved = latest && latest !== previewAtMeasure.current && !matchesPreview(payload, latest);
      setRefusal(moved ? undefined : payload);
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
    if ((removeAfterOpen || command.intent !== 'open') && isPaying()) { return; }
    const requestId = nextId();
    const snapshotId = heldId.current;
    edit.current = { requestId, target, intent: removeAfterOpen ? 'openForRemove' : command.intent };
    utility.current = undefined;
    setEditIntent(edit.current.intent);
    setActionNotice(undefined);
    setFocusRequest(undefined);
    if (command.intent === 'open') { setSheet(undefined); }
    post(MessageType.CADENCE_EDIT_PRONUNCIATION, { requestId, snapshotId, ...command });
  }, [nextId, post, isPaying]);

  const openSheet = React.useCallback((target: CadencePronunciationTarget) => {
    if (!isWriting(edit.current?.intent)) { requestEdit(target, { intent: 'open', target }); }
  }, [requestEdit]);

  const restoreFocus = React.useCallback((target: CadencePronunciationTarget) => {
    setFocusRequest({ target, sequence: ++sequence.current });
  }, []);

  const closeSheet = React.useCallback(() => {
    if (!live.current || isWriting(edit.current?.intent)) { return; }
    const target = edit.current?.target ?? sheet?.target;
    edit.current = undefined;
    setSheet(undefined);
    setEditIntent(undefined);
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
    setEditIntent(undefined);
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
    } else if (payload.status === 'refreshRequired' &&
        ((payload.outcome === 'saved' && pending.intent === 'save') || (payload.outcome === 'removed' && pending.intent === 'remove'))) {
      setSheet(undefined);
      if (heldId.current === payload.snapshotId) {
        heldId.current = undefined;
        utility.current = undefined;
        setMeasurement(undefined);
        setProject(undefined);
        setFocusRequest({ target: { kind: 'measure' }, sequence: ++sequence.current });
      }
      setActionNotice({ status: 'refreshRequired', message: `Pronunciation ${payload.outcome}. Measure again to refresh the passage.` });
    } else if (payload.status === 'refused') {
      setActionNotice({ status: 'refused', message: payload.message });
    }
  }, [install, requestEdit, restoreFocus]);

  const toggleOverlay = React.useCallback((name: CadenceOverlay) => {
    setOverlays(current => ({ ...current, [name]: !current[name] }));
  }, []);
  const persistedState = React.useMemo(() => ({ cadenceSource: choice, cadenceOverlays: overlays }), [choice, overlays]);
  return {
    choice, setChoice, overlays, toggleOverlay, preview, requestSource, releaseSource, handleSource,
    measurement, project, refusal, measuring, measure, handleMeasureResult, actionNotice,
    copy: () => requestUtility(), showSentence: (id: string) => requestUtility(id),
    editing: editIntent !== undefined, writingPronunciation: isWriting(editIntent),
    sheet, openSheet, closeSheet, savePronunciation, removePronunciation, focusRequest,
    handleActionResult, ...listen, readAloud, persistedState
  };
}
