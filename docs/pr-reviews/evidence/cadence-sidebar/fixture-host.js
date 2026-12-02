// The mounted sidebar talks to the actual router, scanner, pricing, one-shot
// agent and reply checker. Its only provider is this counted local function.
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { CadenceRoute } = require('@/application/handlers/domain/CadenceRoute');
const { MessageRouter } = require('@/application/handlers/MessageRouter');
const { CadenceSnapshots } = require('@/application/services/cadence/CadenceSnapshots');
const { CadencePronunciationWriter } = require('@/application/services/cadence/CadencePronunciationWriter');
const { CadenceService } = require('@services/measurement/CadenceService');
const { CadenceListenService } = require('@services/cadenceListen/CadenceListenService');
const { AgentRunEngine } = require('@orchestration/AgentRunEngine');
const { ConversationManager } = require('@orchestration/ConversationManager');
const { PromptLoader } = require('@/tools/shared/prompts');

const model = 'anthropic/claude-sonnet-5';
const label = 'Claude Sonnet 5';
const frame = claims => '===CADENCE_LISTEN_V1===\n' + JSON.stringify({ version: 1, claims }) + '\n===END_CADENCE_LISTEN_V1===';

function gate() {
  let unblock;
  let pending;
  return {
    hold() { pending ??= new Promise(resolve => { unblock = resolve; }); },
    release() { unblock?.(); pending = undefined; unblock = undefined; },
    wait() { return pending; }
  };
}

function repeatWords(passage, count) {
  const words = passage.trim().split(/\s+/u);
  return Array.from({ length: count }, (_, index) => words[index % words.length]).join(' ');
}

async function localResponse(mode, prompts, fixture) {
  if (mode === 'failure') { throw new Error('Fixture provider unavailable'); }
  if (mode === 'unreadable') { return { content: 'An unframed response.', finishReason: 'stop' }; }
  if (mode === 'empty') { return { content: frame([]), finishReason: 'stop' }; }
  if (mode === 'cutoffEmpty') {
    return { content: '===CADENCE_LISTEN_V1===\n{"version":1,"claims":[{"sentences":["F1:S5"', finishReason: 'length' };
  }
  const example = await prompts.loadPrompt('cadence-listen/10-example.md');
  const sample = example.match(/===CADENCE_LISTEN_V1===\s*([\s\S]*?)\s*===END_CADENCE_LISTEN_V1===/);
  if (!sample) { throw new Error('The shipped example has no response frame'); }
  const { claims } = JSON.parse(sample[1]);
  if (mode === 'four') { return { content: frame(claims), finishReason: 'stop' }; }
  if (mode === 'cutoff') {
    const prefix = claims.slice(0, 2).map(claim => JSON.stringify(claim)).join(',');
    return { content: '===CADENCE_LISTEN_V1===\n{"version":1,"claims":[' + prefix + ',{"sentences":["F1:S5"', finishReason: 'length' };
  }
  if (mode !== 'eight' || fixture?.mockClaims?.length !== 8) { throw new Error('Missing public eight-claim fixture'); }
  // Fable's four additional cards provide prose; the mock's HTML evidence and
  // figures are intentionally discarded. The production codec proves each ask.
  const measures = ['terminal', 'breaths', 'sags', 'sags'];
  const more = fixture.mockClaims.slice(4).map((entry, i) => ({
    sentences: entry.sentences.map(id => 'F1:' + id), measure: measures[i], stance: entry.stance,
    moment: entry.moment, who: entry.who, reading: entry.reading, suggestion: entry.suggestion ?? null, line: entry.line ?? null
  }));
  return { content: frame([...claims, ...more]), finishReason: 'stop' };
}

function createHost(passage, dictionaryPath, post, { scene, fixture, resourcesDir } = {}) {
  const requests = [];
  const replies = [];
  const listeners = new Set();
  const reveals = [];
  const dictionary = gate();
  const pricing = gate();
  const provider = gate();
  dictionary.hold();
  if (scene === 8) { provider.hold(); }

  let text = scene === 6 ? repeatWords(passage, 14200) : scene === 14 ? repeatWords(passage, 4300) : passage;
  let fileName = scene === 6 ? 'the-long-tale.md' : 'tea-party.md';
  let firstLine = 41;
  let version = 1;
  let workspaceOpen = true;
  let rawList;
  let copiedText;
  let dictionaryLoads = 0;
  let providerCalls = 0;
  let lastProviderPassageHash;
  let response = ({ 10: 'empty', 11: 'eight', 12: 'failure', 13: 'cutoff' })[scene] ?? 'four';
  let rates = { promptUsdPerToken: 0.000002, completionUsdPerToken: 0.000015 };
  const completion = { serviceTier: undefined, requestedServiceTier: undefined, reasoning: undefined };
  const settings = {
    getWorkspaceValue: () => rawList,
    updateWorkspace: async (_section, _key, value) => { rawList = value; }
  };
  const workspace = { workspaceFolders: () => workspaceOpen ? [{ path: '/fixtures' }] : [] };
  const writer = new CadencePronunciationWriter(settings, workspace);
  const scanner = new CadenceService(async () => {
    dictionaryLoads++;
    await dictionary.wait();
    return fs.readFile(dictionaryPath);
  }, () => writer.readRaw());

  const editor = {
    onDidChangeSelection(callback) {
      listeners.add(callback);
      return { dispose: () => listeners.delete(callback) };
    },
    cadenceFileMetadata() {
      return text === undefined ? undefined : { fileName, fileRevision: 'fixture-' + version };
    },
    captureCadenceSource(choice) {
      if (text === undefined) { return undefined; }
      const selection = choice === 'selection';
      const before = '\n'.repeat(firstLine - 1);
      const content = selection ? text : before + text;
      const startUtf16 = selection ? before.length : 0;
      const capturedVersion = version;
      return {
        text: content, uriString: 'file:///fixtures/' + fileName, version, fileName, fileRevision: 'fixture-' + version,
        startUtf16, endUtf16: startUtf16 + content.length,
        startLine: selection ? firstLine : 1, endLine: firstLine - 1 + text.split('\n').length,
        async reveal(start, end) {
          if (version !== capturedVersion || start < 0 || end > content.length || end <= start) { return false; }
          reveals.push({ start: start + startUtf16, end: end + startUtf16 });
          return true;
        },
        dispose() {}
      };
    }
  };
  const snapshots = new CadenceSnapshots(editor, scanner);
  const shell = { copyToClipboard: async value => { copiedText = value; } };
  const router = new MessageRouter();
  const resourceRoot = resourcesDir ?? path.dirname(path.dirname(dictionaryPath));
  const prompts = new PromptLoader(path.dirname(resourceRoot), { readFile: fs.readFile });
  const localProvider = {
    getModel: () => model,
    setModel() {},
    async createChatCompletion(messages) {
      providerCalls++;
      // Digest only the passage in the actual user message. The worked example in the
      // system prompt also quotes the fixture and cannot identify the dispatched source.
      const userMessages = messages.filter(message => message.role === 'user');
      if (userMessages.length !== 1) { throw new Error('Expected one Cadence user message'); }
      const { passage } = JSON.parse(userMessages[0].content);
      lastProviderPassageHash = createHash('sha256').update(passage, 'utf8').digest('hex');
      const mode = response;
      await provider.wait();
      return localResponse(mode, prompts, fixture);
    }
  };
  const agent = new AgentRunEngine(localProvider, new ConversationManager());
  const manager = { ensureInitialized: async () => {}, getEngine: () => agent, cachedRunPreferences: () => completion };
  const listen = new CadenceListenService(snapshots, manager, prompts, {
    facts: async () => { await pricing.wait(); return { completion, pricing: rates }; }
  }, () => rates);
  const reply = async message => { replies.push(message); await post(message); };
  const route = new CadenceRoute({ snapshots, writer, editor, shell, listen }, reply);
  route.registerRoutes(router);
  const editorChanged = () => { for (const notify of listeners) { notify(); } };
  const sendModelData = () => reply({
    type: 'model_data', source: 'extension.configuration', timestamp: Date.now(),
    payload: { options: [{ id: model, label }], selections: { assistant: model, cadence: model }, following: ['cadence'] }
  });

  return {
    requests, replies, reveals, sendModelData, editorChanged,
    get dictionaryLoads() { return dictionaryLoads; },
    get providerCalls() { return providerCalls; },
    get lastProviderPassageHash() { return lastProviderPassageHash; },
    get copiedText() { return copiedText; },
    get rawList() { return rawList; },
    releaseDictionary: dictionary.release, holdPlan: pricing.hold, releasePlan: pricing.release,
    holdRun: provider.hold, releaseRun: provider.release,
    setPassage(value, location) {
      if (location) { fileName = location.fileName; firstLine = location.startLine; }
      text = value;
      version++;
      editorChanged();
    },
    setWorkspace(open) { workspaceOpen = open; },
    setRawList(value) { rawList = value; },
    setResponse(value) { response = value; },
    setPrice(value) { rates = value; },
    setCredentials(available) {
      if (available && !agent.isProviderAvailable()) { agent.attachProvider(localProvider, model); }
      if (!available && agent.isProviderAvailable()) { agent.detachProvider(); }
    },
    async dispatch(message) {
      if (message.type === 'request_model_data') { await sendModelData(); return; }
      if (router.hasHandler(message.type)) {
        requests.push(message);
        await router.route(message);
      }
    },
    dispose() {
      dictionary.release();
      pricing.release();
      provider.release();
      route.dispose();
      snapshots.dispose();
      agent.dispose();
    }
  };
}

module.exports = { createHost };
