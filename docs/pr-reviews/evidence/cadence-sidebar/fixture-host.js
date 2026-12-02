// The evidence driver substitutes the editor, settings and shell ports. All
// cadence requests, scanning, projections and replies use production code.
const fs = require('node:fs/promises');
const { CadenceRoute } = require('@/application/handlers/domain/CadenceRoute');
const { MessageRouter } = require('@/application/handlers/MessageRouter');
const { CadenceSnapshots } = require('@/application/services/cadence/CadenceSnapshots');
const { CadencePronunciationWriter } = require('@/application/services/cadence/CadencePronunciationWriter');
const { CadenceService } = require('@services/measurement/CadenceService');

function createHost(passage, dictionaryPath, post) {
  const requests = [];
  const replies = [];
  const listeners = new Set();
  let rawList;
  let dictionaryLoads = 0;
  let releaseDictionary;
  const dictionaryReady = new Promise(resolve => { releaseDictionary = resolve; });
  const settings = {
    getWorkspaceValue: () => rawList,
    updateWorkspace: async (_section, _key, value) => { rawList = value; }
  };
  const workspace = { workspaceFolders: () => [{ path: '/fixtures' }] };
  const writer = new CadencePronunciationWriter(settings, workspace);
  const engine = new CadenceService(async () => {
    dictionaryLoads++;
    await dictionaryReady;
    return fs.readFile(dictionaryPath);
  }, () => writer.readRaw());

  const editor = {
    onDidChangeSelection(callback) {
      listeners.add(callback);
      return { dispose: () => listeners.delete(callback) };
    },
    captureCadenceSource(choice) {
      // The selected passage is seven real lines at the end of the mock file.
      const selection = choice === 'selection';
      const before = '\n'.repeat(40);
      const text = selection ? passage : before + passage;
      const startUtf16 = selection ? before.length : 0;
      return {
        text, uriString: 'file:///fixtures/tea-party.md', version: 1, fileName: 'tea-party.md',
        startUtf16, endUtf16: startUtf16 + text.length,
        startLine: selection ? 41 : 1, endLine: 40 + passage.split('\n').length,
        reveal: async () => true, dispose() {}
      };
    }
  };
  const snapshots = new CadenceSnapshots(editor, engine);
  const shell = { copyToClipboard: async () => {} };
  const router = new MessageRouter();
  const listen = {
    plan: async () => ({ status: 'refused', reason: 'noKey' }),
    run: async () => { throw new Error('A measured-layout fixture cannot start a model call.'); }
  };
  const route = new CadenceRoute({ snapshots, writer, editor, shell, listen }, async message => {
    replies.push(message);
    await post(message);
  });
  route.registerRoutes(router);
  return {
    requests, replies,
    get dictionaryLoads() { return dictionaryLoads; },
    releaseDictionary,
    editorChanged() { for (const notify of listeners) { notify(); } },
    async dispatch(message) {
      if (router.hasHandler(message.type)) {
        requests.push(message);
        await router.route(message);
      }
    },
    dispose() {
      releaseDictionary();
      route.dispose();
      snapshots.dispose();
    }
  };
}

module.exports = { createHost };
