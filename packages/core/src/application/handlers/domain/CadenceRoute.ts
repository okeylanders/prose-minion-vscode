import { randomUUID } from 'node:crypto';
import type { EditorContext, PlatformDisposable, ShellService } from '@/platform';
import type { ReadAloudChoices } from '@/application/services/readAloud/ReadAloudChoices';
import type { CadenceDrawing, CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import type { CadencePronunciationEdit, CadencePronunciationWrite, CadencePronunciationWriter } from '@/application/services/cadence/CadencePronunciationWriter';
import { normalizeCadenceWord } from '@/tools/measure/cadence/cadencePronunciations';
import { workshopCadenceRows } from '@services/measurement/WorkshopMeasureCadenceRows';
import type { MessageTransport } from '../MessageHandlerContracts';
import type { MessageRouter } from '../MessageRouter';
import { CadenceListenRoute, type CadenceListenPort } from './CadenceListenRoute';
import { ReadAloudRoute, type ReadAloudHost, type ReadAloudReports, type ReadAloudPort } from './ReadAloudRoute';
import {
  MessageType, type CadenceSourceRequestMessage, type CadenceSourceMessage, type CadenceMeasureMessage,
  type CadenceMeasureResultMessage, type CadenceActionResultMessage, type CadenceEditPronunciationMessage,
  type CadenceCopyMessage, type CadenceShowSentenceMessage, type CadenceProjectView
} from '@messages';

export interface CadenceRouteDeps {
  readonly snapshots: CadenceSnapshots;
  readonly writer: CadencePronunciationWriter;
  readonly listen: CadenceListenPort;
  /** Absent on a surface with no player. */
  readonly readAloud?: { readonly service: ReadAloudPort; readonly choices: ReadAloudChoices; readonly reports: ReadAloudReports; readonly host: ReadAloudHost };
  readonly shell: Pick<ShellService, 'copyToClipboard'>;
  readonly editor: Pick<EditorContext, 'onDidChangeSelection'>;
}

type Open = Extract<CadenceEditPronunciationMessage['payload'], { intent: 'open' }>;
type Target = Open['target'];
type Action = CadenceActionResultMessage['payload'];
type SourceRequest = CadenceSourceRequestMessage['payload'];
type Reply = CadenceSourceMessage | CadenceMeasureResultMessage | CadenceActionResultMessage;
const writeFailed = { kind: 'refused', reason: 'writeFailed',
  message: 'The project pronunciation list could not be updated. Check Workspace Settings and try again.' } as const;
const expired = { status: 'refused', reason: 'expired', message: 'This measurement is unavailable. Measure again.' } as const;
// Move and edit events can both fire on every keystroke. While the view is visible,
// a held drag or typing burst needs only the latest description in each interval.
const previewIntervalMs = 150;
const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 128;

interface HeldProject {
  readonly view: CadenceProjectView;
  readonly revisions: ReadonlyMap<string, string>;
}

interface Sheet {
  readonly snapshotId: string;
  readonly editId: string;
  readonly target: Target;
  readonly edit: CadencePronunciationEdit;
  readonly canRemove: boolean;
}

/** Each surface holds the project entry references and open sheet it actually displayed.
 * The window snapshot service alone holds editor locations and measured text. */
export class CadenceRoute {
  private readonly listen: CadenceListenRoute;
  private readonly readAloud?: ReadAloudRoute;
  private readonly projects = new Map<string, HeldProject>();
  private source?: SourceRequest;
  private lastFileRevision?: string;
  private pendingMeasure?: { source: SourceRequest['source']; previous?: string };
  private subscription?: PlatformDisposable;
  private refresh?: ReturnType<typeof setTimeout>;
  private sheet?: Sheet;
  private pendingWrites = 0;
  private generation = 0;
  private disposed = false;

  constructor(private readonly deps: CadenceRouteDeps, private readonly postMessage: MessageTransport) {
    this.listen = new CadenceListenRoute(deps.listen, postMessage, () => this.pendingWrites === 0 && !this.readAloud?.running);
    this.readAloud = deps.readAloud && new ReadAloudRoute(deps.readAloud.service, deps.readAloud.choices, deps.snapshots, deps.readAloud.reports, deps.readAloud.host, postMessage,
      () => this.pendingWrites === 0 && !this.listen.running);
  }

  registerRoutes(router: MessageRouter): void {
    this.listen.registerRoutes(router);
    this.readAloud?.registerRoutes(router);
    router.register(MessageType.CADENCE_SOURCE_REQUEST, this.sourceRequested.bind(this));
    router.register(MessageType.CADENCE_MEASURE, this.measure.bind(this));
    router.register(MessageType.CADENCE_COPY, this.copy.bind(this));
    router.register(MessageType.CADENCE_SHOW_SENTENCE, this.reveal.bind(this));
    router.register(MessageType.CADENCE_EDIT_PRONUNCIATION, this.edit.bind(this));
  }

  /** A setting this tool reads changed, here or in Settings. */
  settingsChanged(): void {
    this.readAloud?.settingsChanged();
  }

  dispose(): void {
    this.disposed = true;
    this.listen.dispose();
    this.readAloud?.dispose();
    this.generation++;
    this.sheet = undefined;
    this.projects.clear();
    this.releaseSource();
  }

  /** What the writer is paying for now. The measures it was priced from stay put until it settles. */
  private paidRun(): 'reading' | 'audio' | undefined {
    return this.listen.running ? 'reading' : this.readAloud?.running ? 'audio' : undefined;
  }

  private setSnapshot(id: string | undefined): void {
    this.listen.setSnapshot(id);
    this.readAloud?.setSnapshot(id);
  }

  private releaseSource(): void {
    this.source = undefined;
    this.subscription?.dispose();
    this.subscription = undefined;
    this.cancelPreview();
  }

  private cancelPreview(): void {
    if (this.refresh !== undefined) {
      clearTimeout(this.refresh);
      this.refresh = undefined;
    }
  }

  private send(message: Reply): void {
    if (!this.disposed) { void this.postMessage(message); }
  }

  private action(payload: Action): void {
    this.send({ type: MessageType.CADENCE_ACTION_RESULT, source: 'extension.metrics', timestamp: Date.now(), payload });
  }

  private async sourceRequested({ payload }: CadenceSourceRequestMessage): Promise<void> {
    if (this.disposed || !isId(payload?.requestId) || !['selection', 'file'].includes(payload.source)) { return; }
    if (payload.watch === false) {
      if (this.source?.requestId === payload.requestId && this.source.source === payload.source) { this.releaseSource(); }
      return;
    }
    this.cancelPreview();
    if (this.pendingMeasure && payload.source !== this.pendingMeasure.source) {
      // The view discards the pending Measure when the writer changes its source tab.
      this.generation++;
      this.listen.setSnapshot(this.pendingMeasure.previous);
      this.readAloud?.restoreSnapshot(this.pendingMeasure.previous);
      this.pendingMeasure = undefined;
    }
    this.source = { requestId: payload.requestId, source: payload.source };
    this.subscription ??= this.deps.editor.onDidChangeSelection(() => {
      // Selection and document change events often arrive together. Read the latest choice once.
      if (this.refresh === undefined) {
        this.refresh = setTimeout(() => {
          this.refresh = undefined;
          this.preview(true);
        }, previewIntervalMs);
      }
    });
    this.preview();
  }

  private preview(onlyIfChanged = false): void {
    if (!this.source || this.disposed) { return; }
    const { source, requestId } = this.source;
    let preview;
    try {
      preview = this.deps.snapshots.sourcePreview(source === 'file' ? 'activeFile' : 'selection');
    } catch {
      this.lastFileRevision = undefined;
      this.send({ type: MessageType.CADENCE_SOURCE, source: 'extension.metrics', timestamp: Date.now(),
        payload: { requestId, source, status: 'refused', reason: 'unavailable', message: 'The editor source could not be read. Try again.' } });
      return;
    }
    if (onlyIfChanged && preview?.fileRevision && preview.fileRevision === this.lastFileRevision) { return; }
    this.lastFileRevision = preview?.fileRevision;
    let payload: CadenceSourceMessage['payload'];
    if (!preview) {
      payload = { source, requestId, status: 'refused', reason: 'noEditor', message: 'No file is open. Open a file, then Measure.' };
    } else if (source === 'selection' && 'bytes' in preview && preview.bytes === 0) {
      payload = { source, requestId, preview, status: 'refused', reason: 'emptySelection', message: 'Nothing is selected. Select a passage in the editor, then Measure.' };
    } else {
      payload = { source, requestId, status: 'ready', preview };
    }
    this.send({ type: MessageType.CADENCE_SOURCE, source: 'extension.metrics', timestamp: Date.now(), payload });
  }

  private async measure({ payload }: CadenceMeasureMessage): Promise<void> {
    if (this.disposed || !isId(payload?.requestId) || !['selection', 'file'].includes(payload.source)) { return; }
    const { requestId, source } = payload;
    if (this.paidRun()) {
      this.send({ type: MessageType.CADENCE_MEASURE_RESULT, source: 'extension.metrics', timestamp: Date.now(),
        payload: { requestId, status: 'superseded' } });
      return;
    }
    const pending = { source, previous: this.pendingMeasure?.previous ?? this.listen.measurement };
    this.pendingMeasure = pending;
    this.setSnapshot(undefined);
    const generation = ++this.generation;
    this.sheet = undefined;
    let reply: CadenceMeasureResultMessage['payload'];
    try {
      const result = await this.deps.snapshots.measure(source === 'file' ? 'activeFile' : 'selection');
      if (generation !== this.generation) {
        reply = { requestId, status: 'superseded' };
      } else if (result.status === 'measured') {
        reply = { requestId, ...result, project: this.project(result.snapshot) };
      } else {
        reply = { requestId, ...result };
      }
    } catch {
      reply = generation === this.generation
        ? { requestId, status: 'refused', reason: 'unavailable', message: "Cadence couldn't load its pronunciation table. Try Measure again." }
        : { requestId, status: 'superseded' };
    }
    if (this.pendingMeasure === pending) { this.pendingMeasure = undefined; }
    if (reply.status === 'refused') { this.setSnapshot(undefined); }
    this.send({ type: MessageType.CADENCE_MEASURE_RESULT, source: 'extension.metrics', timestamp: Date.now(), payload: reply });
  }

  private project(snapshot: CadenceDrawing, previous?: HeldProject): CadenceProjectView {
    for (const id of this.projects.keys()) {
      if (!this.deps.snapshots.lookup(id)) { this.projects.delete(id); }
    }
    const { available, storedCount, entries, revisions } = this.deps.writer.listForEdit();
    const previousIds = new Map(previous?.view.entries.map(entry => [normalizeCadenceWord(entry.word), entry.entryId]));
    const project = { available, storedCount, entries: entries.map(entry => ({
      ...entry, entryId: previousIds.get(normalizeCadenceWord(entry.word)) ?? randomUUID()
    })) };
    this.setSnapshot(snapshot.id);
    this.projects.set(snapshot.id, { view: project, revisions });
    return project;
  }

  private async copy({ payload }: CadenceCopyMessage): Promise<void> {
    if (this.disposed || !isId(payload?.requestId)) { return; }
    const { requestId, snapshotId } = payload;
    const record = this.projects.has(snapshotId) && this.deps.snapshots.lookup(snapshotId);
    if (!record) { this.action({ requestId, ...expired }); return; }
    try {
      await this.deps.shell.copyToClipboard(workshopCadenceRows(record.text, record.sentences).join('\n'));
      this.action({ requestId, status: 'copied' });
    } catch {
      this.action({ requestId, status: 'refused', reason: 'copyFailed', message: 'The cadence table could not be copied. Try again.' });
    }
  }

  private async reveal({ payload }: CadenceShowSentenceMessage): Promise<void> {
    if (this.disposed || !isId(payload?.requestId)) { return; }
    const { requestId, snapshotId, sentenceId } = payload;
    const result = this.projects.has(snapshotId) && isId(sentenceId)
      ? await this.deps.snapshots.reveal(snapshotId, sentenceId) : expired;
    this.action({ requestId, ...result });
  }

  private async edit({ payload }: CadenceEditPronunciationMessage): Promise<void> {
    if (this.disposed || !isId(payload?.requestId)) { return; }
    const { requestId, snapshotId } = payload;
    const project = this.projects.get(snapshotId);
    if (!project || !this.deps.snapshots.lookup(snapshotId)) { this.action({ requestId, ...expired }); return; }
    const writing = payload.intent === 'save' || payload.intent === 'remove';
    const paid = writing ? this.paidRun() : undefined;
    if (paid) {
      this.action({ requestId, status: 'refused', reason: 'listenRunning', message: `Wait for the ${paid}, or Stop.` });
      return;
    }
    if (writing) { this.pendingWrites++; }
    try {
      if (payload.intent === 'open') {
        this.open(payload, project);
        return;
      }
      const sheet = this.sheet;
      if (!sheet || sheet.snapshotId !== snapshotId || sheet.editId !== payload.editId ||
          (payload.intent !== 'save' && payload.intent !== 'remove') ||
          (payload.intent === 'remove' && !sheet.canRemove)) {
        this.action({ requestId, ...expired });
        return;
      }
      if (payload.intent === 'save' && typeof payload.pattern !== 'string') {
        this.action({ requestId, status: 'refused', reason: 'invalidPattern', message: 'Set a stress of 0, 1 or 2 for each syllable, up to 32 syllables.' });
        return;
      }
      // One write per open handle. A failed write may be retried unless another sheet replaced it.
      const generation = ++this.generation;
      this.sheet = undefined;
      let outcome: CadencePronunciationWrite;
      try {
        outcome = payload.intent === 'remove' ? await this.deps.writer.remove(sheet.edit) :
          await this.deps.writer.save(sheet.edit, payload.pattern);
      } catch {
        outcome = writeFailed;
      }
      if (outcome.kind === 'refused') {
        if (generation !== this.generation || this.sheet) { this.action({ requestId, status: 'superseded' }); return; }
        if (this.projects.get(snapshotId) !== project || !this.deps.snapshots.lookup(snapshotId)) {
          this.action({ requestId, ...expired }); return;
        }
        this.sheet = sheet;
        this.action({ requestId, status: 'refused', reason: outcome.reason, message: outcome.message });
        return;
      }
      await this.refreshAfterWrite(requestId, sheet, project, generation, outcome.kind);
    } catch {
      this.action({ requestId, status: 'refused', reason: writeFailed.reason, message: writeFailed.message });
    } finally {
      if (writing) { this.pendingWrites--; }
    }
  }

  /** The workspace write is already durable. A failure reading the passage or
   * refreshing the project list must neither revive its handle nor invite another write. */
  private async refreshAfterWrite(requestId: string, sheet: Sheet, project: HeldProject, generation: number,
    outcome: 'saved' | 'removed'): Promise<void> {
    const { snapshotId, target } = sheet;
    if (generation === this.generation) {
      try {
        const result = await this.deps.snapshots.remeasure(snapshotId);
        if (generation === this.generation && result.status === 'measured') {
          const list = this.project(result.snapshot, project);
          this.action({ requestId, status: outcome, target, snapshot: result.snapshot, project: list });
          return;
        }
      } catch {
        // The scanner or projection may fail after the writer has returned success.
      }
    }
    this.projects.delete(snapshotId);
    if (this.sheet?.snapshotId === snapshotId) { this.sheet = undefined; }
    if (this.pendingMeasure?.previous === snapshotId) { this.pendingMeasure.previous = undefined; }
    if (this.listen.measurement === snapshotId) { this.setSnapshot(undefined); }
    this.action({ requestId, status: 'refreshRequired', outcome, snapshotId });
  }

  private open({ requestId, snapshotId, target: requested }: Open, project: HeldProject): void {
    this.generation++;
    this.sheet = undefined;
    const target: Target | undefined = requested?.kind === 'word' && isId(requested.sentenceId) && Number.isSafeInteger(requested.wordOrdinal)
      ? { kind: 'word', sentenceId: requested.sentenceId, wordOrdinal: requested.wordOrdinal }
      : requested?.kind === 'entry' && isId(requested.entryId) ? { kind: 'entry', entryId: requested.entryId } : undefined;
    if (!target) { this.action({ requestId, ...expired }); return; }
    const word = target.kind === 'word'
      ? this.deps.snapshots.word(snapshotId, target.sentenceId, target.wordOrdinal) : undefined;
    const entry = target.kind === 'entry' ? project.view.entries.find(item => item.entryId === target.entryId) : undefined;
    const name = word?.editWord ?? entry?.word;
    if (!name) { this.action({ requestId, ...expired }); return; }
    const edit = this.deps.writer.inspect(name);
    if (entry && (edit.stress === undefined || edit.revision !== project.revisions.get(normalizeCadenceWord(entry.word)))) {
      this.action({ requestId, status: 'refused', reason: 'conflict', message: 'This pronunciation changed. Measure again to refresh the project list.' });
      return;
    }
    const canRemove = edit.stress !== undefined;
    const editId = randomUUID();
    this.sheet = { editId, snapshotId, edit, target, canRemove };
    this.action({ requestId, status: 'editing', sheet: {
      editId, target, word: edit.word, spelling: word?.spelling, stress: edit.stress ?? word?.editStress ?? '',
      available: edit.available, canRemove, hasPhonemes: edit.hasPhonemes
    } });
  }
}
