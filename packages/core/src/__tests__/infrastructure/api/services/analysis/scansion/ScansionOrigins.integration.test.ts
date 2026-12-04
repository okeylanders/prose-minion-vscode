import { MessageType, type ExtensionToWebviewMessage, type WorkshopExcerptSource } from '@messages';
import { CadenceSnapshots } from '@/application/services/cadence/CadenceSnapshots';
import { WorkshopPersonaCapabilityFactory } from '@/application/services/workshop/WorkshopPersonaCapability';
import { WorkshopSessionService } from '@/application/services/workshop/WorkshopSessionService';
import { WorkshopAnalysisSidePass } from '@/application/services/workshop/WorkshopAnalysisSidePass';
import { unavailableHelpReference } from '@/__tests__/application/services/workshop/help/unavailableHelpReference';
import { unavailableFileHistory } from '@/__tests__/application/services/workshop/history/unavailableFileHistory';
import { unavailableProjectLocations } from '@/__tests__/application/services/workshop/locations/unavailableProjectLocations';
import { noProjectLenses } from '@/__tests__/application/services/workshop/lens/lensLibraryFixtures';
import { offProjectMemory } from '@/__tests__/application/services/workshop/memory/projectMemoryTestPorts';
import { projectWorkshopMeasureHost } from '@/__tests__/infrastructure/api/services/measurement/projectWorkshopMeasureHost';
import { assistantRequest, assistantRoutes, modelReply, passage, scansionFixture } from './scansionOriginFixture';

function checkLines(prompt: string, report: string, start?: number) {
  const rows = prompt.split('\n').filter(line => line.startsWith('{"id":')).map(line => JSON.parse(line));
  expect(rows.map(row => row.id)).toEqual(['S1', 'S2', 'S3']);
  const original = report.slice(report.indexOf('## 📏 Measured\n'));
  expect(report).toContain('## 📏 Measured\n');
  if (start !== undefined) {
    const expected = [start, start + 3, start + 4];
    expect(rows.map(row => row.line)).toEqual(expected);
    expect(original).toContain('| # | Line | Opens |');
    expected.forEach((line, index) => expect(original).toContain(`| S${index + 1} | ${line} |`));
  } else {
    expect(rows.every(row => !('line' in row))).toBe(true);
    expect(original).toContain('| # | Opens |');
    expect(original).not.toContain(' | Line | ');
  }
  const revisions = report.slice(report.indexOf('## 📏 Measured revisions'), report.indexOf('## 📏 Measured\n'));
  expect(revisions).toContain('| # | Opens |');
  expect(revisions).not.toContain(' | Line | ');
}

function checkStream(messages: ExtensionToWebviewMessage[]): string {
  const complete = messages.find(message => message.type === MessageType.STREAM_COMPLETE);
  const stored = messages.find(message => message.type === MessageType.ANALYSIS_RESULT);
  const chunks = messages.flatMap(message => message.type === MessageType.STREAM_CHUNK ? [message.payload.token] : []);
  expect(chunks[0]).toBe(modelReply);
  expect(complete?.payload.content).toBe(chunks.join(''));
  expect(stored?.payload.result).toBe(chunks.join(''));
  return chunks.join('');
}

describe('Scansion in the Assistant, Cadence and Workshop', () => {
  it.each([40, undefined])('carries typed Assistant origin %s through the request and measured report', async startLine => {
    const { service, runInitial } = scansionFixture();
    const { router, messages } = assistantRoutes(service);
    await router.route(assistantRequest(startLine ? { uri: 'file:///novel/alice.md', displayPath: 'alice.md', startLine, endLine: 44 } : undefined));
    checkLines(runInitial.mock.calls[0][0].userMessage, checkStream(messages), startLine);
  });

  it('reads the selected passage and its first line from the frozen Cadence measurement', async () => {
    const { service, cadence, runInitial } = scansionFixture();
    const captureCadenceSource = jest.fn().mockReturnValueOnce({ text: passage, startUtf16: 740, endUtf16: 740 + passage.length,
      startLine: 173, endLine: 177, fileName: 'chapter-999.md', uriString: 'file:///novel/chapter-999.md', fileRevision: 'r1',
      version: 6, dispose: jest.fn(), reveal: jest.fn() }).mockImplementation(() => { throw new Error('editor moved after Measure'); });
    const snapshots = new CadenceSnapshots({ cadenceFileMetadata: jest.fn(), captureCadenceSource }, cadence);
    try {
      const measurement = await snapshots.measure('selection');
      if (measurement.status !== 'measured') {throw new Error(measurement.status);}
      const { router, messages } = assistantRoutes(service, snapshots);
      await router.route({ type: MessageType.CADENCE_SCANSION_REPORT, source: 'webview.cadence', timestamp: 2,
        payload: { snapshotId: measurement.snapshot.id } });
      expect(captureCadenceSource).toHaveBeenCalledTimes(1);
      checkLines(runInitial.mock.calls[0][0].userMessage, checkStream(messages), 173);
    } finally {
      snapshots.dispose();
    }
  });

  const pin = { sourceUri: 'file:///novel/alice.md', relativePath: 'alice.md' };
  const inherit = '<excerptMode>inherit</excerptMode>';
  const origins: Array<[string, WorkshopExcerptSource | undefined, string, number | undefined]> = [
    ['configured path in an open room', undefined, '<path group="chapters">one.md</path>', 1],
    ['inherited file', { kind: 'file', ...pin }, inherit, 1],
    ['inherited selection', { kind: 'editor-selection', ...pin, startLine: 73, endLine: 77 }, inherit, 73],
    ['manual passage', { kind: 'manual' }, inherit, undefined],
    ['replaced selection', { kind: 'editor-selection', ...pin, startLine: 73, endLine: 77 },
      `<excerptMode>replace</excerptMode><excerptText>${passage}</excerptText>`, undefined]
  ];

  it.each(origins)('delivers and stores persona analysis.run from %s', async (_name, source, fields, startLine) => {
    const { service, runInitial, logs } = scansionFixture();
    await service.refreshConfiguration();
    const files = projectWorkshopMeasureHost();
    files.readFile.mockResolvedValue(Buffer.from(passage));
    const session = new WorkshopSessionService(() => 7);
    if (source) {session.setExcerpt({ text: passage, source });}
    else {session.setSessionScope('open');}
    session.beginPersonaMessage('scan', 'Scan the scene.');
    const capability = new WorkshopPersonaCapabilityFactory({} as never, new WorkshopAnalysisSidePass(service, session, logs),
      {} as never, session, logs, {} as never, offProjectMemory, noProjectLenses, unavailableHelpReference,
      unavailableFileHistory, unavailableProjectLocations, undefined, undefined, files.resolver).create({
      requestId: 'scan', excerptVersion: session.getExcerptVersion(), personaId: 'jill', owner: { kind: 'host' },
      excerpt: session.getExcerpt(), signal: new AbortController().signal,
      events: { status: jest.fn(), turnCompleted: jest.fn(), sessionChanged: jest.fn() }
    });
    const decoded = capability.inspectRequest(`<prose-minion-tool-call name="analysis.run"><toolId>scansion</toolId>${fields}<contextMode>omit</contextMode></prose-minion-tool-call>`);
    if (decoded.kind !== 'request') {throw new Error(JSON.stringify(decoded));}
    const fulfilled = await capability.fulfill(decoded.request);
    expect(fulfilled.deliveredItems).toEqual(['analysis.run:success']);
    expect(files.readFile).toHaveBeenCalledTimes(source ? 0 : 1);
    const report = session.readRoomLedger().find(turn => turn.artifact === 'tool_report')?.content ?? '';
    const sections = [modelReply, '### Context delivered to this run', '- Project resources: guide.md', '> **A note from Prose Minion:',
      '## 📏 Measured revisions', '## 📏 Measured\n'];
    let previous = -1;
    for (const section of sections) {
      const index = report.indexOf(section);
      expect(index).toBeGreaterThan(previous);
      previous = index;
    }
    checkLines(runInitial.mock.calls[0][0].userMessage, report, startLine);
  });
});
