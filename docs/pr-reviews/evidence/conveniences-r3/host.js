/* Load the production TypeScript host modules used to supply evidence to the compiled webview. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
function loadHost(root = process.cwd()) {
  require('tsconfig-paths').register({ baseUrl: root, paths: require(path.join(root, 'tsconfig.base.json')).compilerOptions.paths });
  require.extensions['.ts'] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
    });
    module._compile(outputText, filename);
  };
}
async function readHelp(root, sectionId) {
  const { WorkshopHelpReference } = require('@/application/services/workshop/help/WorkshopHelpReference');
  const { workshopHelpHeader } = require('@/application/services/workshop/help/WorkshopHelpCopy');
  const { renderWorkshopHelpRead } = require('@/application/services/workshop/help/WorkshopHelpRenderer');
  const help = new WorkshopHelpReference(fs.promises, path.join(root, 'packages/core/resources/help'), '2.18.0', { appendLine() {} });
  const index = await help.load();
  return renderWorkshopHelpRead({ capability: 'help.read', sections: [sectionId] }, workshopHelpHeader(index.referenceVersion, help.version), index, 1);
}
function capabilityTurn(result) {
  return { id: result.capability, role: 'assistant', kind: 'tool_run', participant: 'tool', artifact: result.capability.replace('.', '_'),
    toolLabel: result.capability === 'help.read' ? 'Prose Minion Help' : 'Session Recall', content: result.content,
    timestamp: Date.UTC(2026, 11, 3, 12), excerptVersion: 0, capability: {
      operation: result.capability, status: result.status, requestSummary: result.requestSummary, requestedByPersonaId: 'jill',
      invokedBy: { kind: 'host' }, metadata: result.metadata
    } };
}
module.exports = { loadHost, readHelp, capabilityTurn };
