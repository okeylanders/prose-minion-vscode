/* From the repository root: node docs/pr-reviews/evidence/conveniences-r3/07-highlights.js [built webview.js]
 * A scripted reply enters the production highlight resolver and approval broker. The fixture supplies the
 * catalog/listing and a closed editor. Playwright performs Apply in the real compiled Workshop webview. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { launch, openWorkshop, post, room } = require('./workshop');

require('tsconfig-paths').register({ baseUrl: process.cwd(), paths: require(path.resolve('tsconfig.base.json')).compilerOptions.paths });
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
  });
  module._compile(outputText, filename);
};
const { WorkshopSessionService } = require('@/application/services/workshop/WorkshopSessionService');
const { WorkshopHighlightProposal } = require('@/application/handlers/domain/workshop/WorkshopHighlightProposal');
const { settleWorkshopReplyHighlights } = require('@/application/services/workshop/highlights/WorkshopReplyHighlights');
const { completeWorkshopRun, workshopMessageCompletionCopy } = require('@/application/services/workshop/WorkshopRunCompletion');
const { workshopTurnForWebview } = require('@/application/services/workshop/fileEdits/WorkshopFileEditWebviewView');
const { WorkshopHelpReference } = require('@/application/services/workshop/help/WorkshopHelpReference');
const { workshopHelpHeader } = require('@/application/services/workshop/help/WorkshopHelpCopy');
const { renderWorkshopHelpRead } = require('@/application/services/workshop/help/WorkshopHelpRenderer');

const output = path.join(__dirname, '07-highlights');
const draft = { file: { group: 'chapters', path: 'Chapters/Garden.md' }, title: 'Alice’s hesitation', places: [
  { start: { quote: 'Alice paused at the gate.' }, note: 'Her first hesitation.' },
  { start: { quote: 'Her hand stayed on the latch.' }, note: 'A second pause before she enters.' }
] };
const reply = 'I found two pauses before Alice enters the garden.\n\n' +
  '<prose-minion-highlights>' + JSON.stringify(draft) + '</prose-minion-highlights>';
const resource = { group: draft.file.group, path: draft.file.path, absolutePath: '/garden-project/' + draft.file.path };
const help = new WorkshopHelpReference(fs.promises, path.resolve('packages/core/resources/help'), '2.18.0', { appendLine() {} });

async function capture(browser, width, theme) {
  const { page, errors } = await openWorkshop(browser, { width, theme, height: 1120 });
  const shot = (element, state) => element.screenshot({ path: path.join(output, state + '-' + theme + '-' + width + '.png'), animations: 'disabled' });
  try {
    const session = new WorkshopSessionService();
    session.setSessionScope('open');
    const requestId = 'highlight-request';
    session.beginPersonaMessage(requestId, 'In Chapters/Garden.md, highlight the two places where Alice hesitates.');
    const state = () => {
      const snapshot = session.getSnapshot();
      return room({ ...snapshot, turns: snapshot.turns.map(turn => workshopTurnForWebview(turn)) });
    };
    await post(page, 'workshop_session_state', state());
    await post(page, 'startup_notice_data', { shouldShow: true, noticeVersion: 'highlights' });
    await page.getByRole('button', { name: 'Notice 4', exact: true }).click();
    const notice = page.getByRole('dialog', { name: 'New: Highlight passages from the Workshop' });
    const heading = notice.getByRole('heading');
    await heading.evaluate(el => {
      const dialog = el.closest('[role=dialog]');
      dialog.scrollTop += el.getBoundingClientRect().top - dialog.getBoundingClientRect().top - 12;
    });
    const dialogBox = await notice.boundingBox();
    const footer = await notice.locator('.pm-ws-notice-foot').boundingBox();
    await page.screenshot({ path: path.join(output, 'notice-' + theme + '-' + width + '.png'), clip: {
      x: dialogBox.x, y: dialogBox.y, width: dialogBox.width, height: Math.floor(footer.y - dialogBox.y)
    } });
    await notice.getByRole('button', { name: 'Dismiss', exact: true }).click();

    let notifyPrompt;
    const offered = new Promise(resolve => { notifyPrompt = resolve; });
    const broker = new WorkshopHighlightProposal(() => { if (broker.current()) notifyPrompt(broker.current()); });
    const editor = { showOpen: () => undefined };
    let listings = 0;
    const pending = settleWorkshopReplyHighlights({
      reply, requestId, roomRevision: session.readRoomRevision(), session, persona: 'Jill',
      editor, signal: new AbortController().signal, ask: (details, signal) => broker.ask(details, signal),
      refuseApply: assert.fail,
      intake: {
        openCatalog: async () => ({ entries: () => [resource] }),
        configuredGroupFiles: { listGroupFiles: async groups => {
          assert.deepEqual(groups, [resource.group]);
          listings++;
          return [{ group: resource.group, relativePath: resource.path, absolutePath: resource.absolutePath }];
        } },
        toDisplayPath: () => resource.path, authorizeExcerptReread: assert.fail
      }
    });
    const prompt = await Promise.race([offered, pending.then(() => { throw Error('No configured-file proposal'); })]);
    assert.equal(state().session.excerpt, undefined);
    assert.equal(prompt.displayPath, resource.path);
    await post(page, 'workshop_session_state', { ...state(), highlightPrompt: prompt });
    const proposal = page.getByRole('dialog', { name: 'Apply Jill’s highlights?' });
    await proposal.getByText(resource.path, { exact: true }).waitFor();
    await shot(proposal, 'proposal');
    await page.screenshot({ path: path.join(output, 'no-excerpt-room-' + theme + '-' + width + '.png') });
    await proposal.getByRole('button', { name: 'Apply highlights' }).click();
    const answer = await page.evaluate(() => window.posted.find(m => m.type === 'workshop_answer_highlight_prompt').payload);
    broker.answer(answer);
    const highlights = await pending;
    assert.equal(highlights.kind, 'approved');
    assert.equal(listings, 2);
    const noop = () => {};
    completeWorkshopRun({ session, requestId, label: 'Jill', highlights,
      result: { toolName: 'workshop_persona_jill', content: reply, conversationId: 'workshop-room', timestamp: new Date(0) },
      aborted: false, createsRetainedConversation: true, copy: workshopMessageCompletionCopy('Jill'), log: noop,
      discardConversation: noop, readRetainedHistory: () => ({ messageCount: 2, contextSourceCount: 0 }),
      events: { streamCompleted: noop, turnCompleted: noop, status: noop, error: assert.fail, widgetRecommendationRejected: assert.fail }
    });
    assert.equal(session.readRoomLedger().at(-1).highlights.source.relativePath, resource.path);
    await post(page, 'workshop_session_state', state());
    const actions = page.getByRole('group', { name: 'Highlights · ' + draft.title });
    await shot(actions, 'kept');
    await actions.getByRole('button', { name: 'Show' }).click();
    await actions.getByRole('button', { name: 'Clear' }).click();
    assert.deepEqual(await page.evaluate(() => window.posted.filter(m => /workshop_(show|clear)_highlights/.test(m.type)).map(m => m.type)),
      ['workshop_show_highlights', 'workshop_clear_highlights']);

    const index = await help.load();
    const section = index.sections.get('workshop#highlight-passages-in-a-configured-file');
    assert.ok(section);
    const result = renderWorkshopHelpRead({ capability: 'help.read', sections: [section.id] }, workshopHelpHeader(index.referenceVersion, help.version), index, 1);
    const helpTurn = { id: 'help', role: 'assistant', kind: 'tool_run', participant: 'tool', artifact: 'help_read',
      toolLabel: 'Prose Minion Help', content: result.content, timestamp: Date.now(), excerptVersion: 0,
      capability: { operation: result.capability, status: result.status, requestSummary: result.requestSummary, requestedByPersonaId: 'jill',
        invokedBy: { kind: 'host' }, metadata: result.metadata } };
    await post(page, 'workshop_session_state', room({ turns: [helpTurn], totalTurns: 1 }));
    await page.locator('details summary').filter({ hasText: 'Prose Minion Help' }).click();
    const helpHeading = page.getByRole('heading', { name: section.heading, exact: true });
    await helpHeading.waitFor();
    const helpLead = helpHeading.locator('xpath=following-sibling::p[1]');
    await page.setViewportSize({ width, height: 2600 });
    await helpLead.scrollIntoViewIfNeeded();
    const title = await helpHeading.boundingBox();
    const lead = await helpLead.boundingBox();
    await page.screenshot({ path: path.join(output, 'help-' + theme + '-' + width + '.png'),
      clip: { x: lead.x - 4, y: title.y, width: lead.width + 8, height: lead.y + lead.height - title.y + 4 } });
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await launch();
  try { for (const theme of ['dark', 'light']) for (const width of [300, 440]) await capture(browser, width, theme); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
