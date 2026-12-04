import { AgentRunEngine } from '@orchestration/AgentRunEngine';
import { AGENT_RUN_POLICIES } from '@orchestration/AgentRunPolicies';
import { ConversationManager } from '@orchestration/ConversationManager';
import { measurePersona } from './workshopMeasurePersonaFixture';

describe('Workshop measurements through the participant capability', () => {
  it('runs typed and native requests under one shared allowance and logs only counts and operations', async () => {
    const path = 'Drafts/secret-hare.md';
    const term = 'hidden-search-term';
    const selected = 'The Hare watched the <clock>.';
    const example = '<writer-example>secret & quick</writer-example>';
    const { capability, run, session, log } = measurePersona({ selectedTexts: [{ content: selected }] });
    run.mockResolvedValue({ kind: 'rows', sources: 2, omitted: 0, rows: [example] });
    const call = `<prose-minion-tool-call name="measure.search"><selectedText/><path group="chapters">${path}</path><target>${term}</target></prose-minion-tool-call>`;
    const native = { name: 'measure_flags', arguments: JSON.stringify({ selectedText: '' }) };
    const client = { createChatCompletion: jest.fn()
      .mockResolvedValueOnce({ content: call })
      .mockResolvedValueOnce({ content: '', toolCalls: [native], finishReason: 'tool_calls' })
      .mockResolvedValueOnce({ content: call })
      .mockResolvedValueOnce({ content: 'I counted both passages.' })
    };
    const conversations = new ConversationManager();
    const engine = new AgentRunEngine(client as never, conversations, undefined, log);
    try {
      const result = await engine.runInitial({
        toolName: 'host', systemMessage: 'System', userMessage: 'Check these.',
        policy: { ...AGENT_RUN_POLICIES.workshopHost, maxCapabilityRounds: 2 }, capability
      });
      expect(result.content).toBe('I counted both passages.');
      expect(result.inferenceCalls?.map(row => row.purpose)).toEqual(['reply', 'capability-follow-up', 'capability-follow-up', 'correction']);
      expect(run).toHaveBeenCalledTimes(2);
      expect(run.mock.calls.map(([request]) => request.capability)).toEqual(['measure.search', 'measure.flags']);
      expect(run.mock.calls[0]).toEqual([
        { capability: 'measure.search', scopes: [{ kind: 'selectedText' }, { kind: 'file', file: { group: 'chapters', path } }], targets: [term] },
        { excerpt: undefined, selectedTexts: [selected], signal: expect.anything() }
      ]);
      const evidence = client.createChatCompletion.mock.calls[1][0].at(-1).content;
      expect(evidence).toContain('&lt;writer-example&gt;secret &amp; quick&lt;/writer-example&gt;');
      expect(evidence).toContain('quoted project text');
      expect(session.readRoomLedger().filter(turn => turn.capability).map(turn => turn.capability?.status)).toEqual(['success', 'success', 'rejected']);
      expect(conversations.getContextSources(result.conversationId)).toEqual([]);
      const logs = log.appendLine.mock.calls.flat().join('\n');
      expect(logs).toContain('operation=measure.search scopes=2 targets=1');
      expect(logs).toContain('outcome=success');
      for (const privateValue of [path, term, selected, example, 'writer-example']) {
        expect(logs).not.toContain(privateValue);
      }
    } finally {
      engine.dispose();
    }
  });

  it('rejects missing message and excerpt sources before running a measure', async () => {
    const { capability, run } = measurePersona();
    for (const kind of ['excerpt', 'selectedText'] as const) {
      const result = await capability.fulfill({ capability: 'measure.stats', scopes: [{ kind }] });
      expect(result.evidence).toContain('status="rejected"');
    }
    expect(run).not.toHaveBeenCalled();
  });

  it('keeps thrown errors and malformed field names out of status, corrections, receipts and logs', async () => {
    const { capability, run, session, log } = measurePersona({ excerpt: 'Alice paused.' });
    const secret = 'WriterPrivateField';
    const rejected = capability.inspectRequest(`<prose-minion-tool-call name="measure.stats"><excerpt/><${secret}>secret</${secret}></prose-minion-tool-call>`);
    if (rejected.kind !== 'invalid') {
      throw new Error('Expected the codec to reject the unknown field');
    }
    capability.handleInvalidRequest(rejected);
    const request = { capability: 'measure.stats', scopes: [{ kind: 'excerpt' }] } as const;
    run.mockRejectedValueOnce(new Error(`/external/${secret}.md`));
    const measure = { ...request, scopes: [...request.scopes] };
    const result = await capability.fulfill(measure);
    expect(result.evidence).toContain('status="failed"');
    expect(result.evidence).toContain('The host could not complete this measurement.');
    expect(result.inferenceCalls).toBeUndefined();
    expect(result.usage).toBeUndefined();
    expect(result.deliveredSources).toEqual([]);
    expect(JSON.stringify([await capability.invalidRequestInstruction(rejected), capability.statusMessage(measure),
      capability.statusTicker(measure), session.readRoomLedger(), result.evidence, log.appendLine.mock.calls])).not.toContain(secret);
  });
});
