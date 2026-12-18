'use strict'
const path = require('node:path')
const fs = require('node:fs')
const webpack = require('webpack')

module.exports = async function bundle(root) {
  const probe = path.join(root, 'probe')
  fs.mkdirSync(probe, { mode: 0o700 })
  const config = require('../../apps/vscode-extension/webpack.config.js')()[0]
  const output = { path: probe, filename: '[name].cjs', libraryTarget: 'commonjs2' }
  // Only the isolated publication workers lack a VS Code API. The extension
  // host loads the real provider, service, workspace, epoch and resolver.
  const host = { ...config, entry: { production: path.join(__dirname, 'entry.cjs') }, output }
  const worker = {
    ...config, output, externals: {}, resolve: { ...config.resolve, alias: { vscode: false } },
    entry: { publisher: path.resolve(__dirname, '../../apps/vscode-extension/src/platform/vscode/VsCodeFileSystem.ts') }
  }
  await new Promise((resolve, reject) => webpack([host, worker], (error, result) => {
    if (error || result.hasErrors()) { reject(new Error('Build failed')) } else { resolve() }
  }))
  for (const source of ['runtime.cjs', 'race.cjs']) {
    fs.copyFileSync(path.join(__dirname, source), path.join(probe, source), fs.constants.COPYFILE_EXCL)
  }
  fs.writeFileSync(path.join(probe, 'probe.cjs'), 'exports.activate = context => ({memory:context.workspaceState})', { flag: 'wx' })
  fs.writeFileSync(path.join(probe, 'package.json'), JSON.stringify({
    publisher: 'temporary-local', name: 'workshop-native-check', version: '0.0.1',
    engines: { vscode: '^1.82.0' }, main: './probe.cjs', activationEvents: []
  }), { flag: 'wx' })
  return probe
}
