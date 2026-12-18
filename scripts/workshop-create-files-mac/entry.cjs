module.exports = {
  Host: require('@app/platform/vscode/fileCreation/VsCodeProjectFileHost').VsCodeProjectFileHost,
  Service: require('@/application/services/fileCreation/ProjectFileCreateService').ProjectFileCreateService,
  Resolver: require('@/infrastructure/context/ContextResourceResolver').ContextResourceResolver,
  Workspace: require('@app/platform/vscode/VsCodeWorkspace').VsCodeWorkspace,
  Files: require('@app/platform/vscode/VsCodeFileSystem').VsCodeFileSystem,
  Epoch: require('@app/platform/vscode/VsCodeFileEditAuthorityEpoch').VsCodeFileEditAuthorityEpoch
}
