'use strict'
// Okey runs this on his Mac from a disposable, clean review checkout.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')

const repo = path.resolve(__dirname, '../..')
const app = '/Applications/Visual Studio Code.app'
const summary = []
let root
let step = 'local Mac preflight'

function read(executable, args) {
  return execFileSync(executable, args, {
    cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000
  }).trim()
}

function desktop() {
  read('/usr/bin/codesign', ['--verify', '--strict', '-R=anchor apple generic and identifier "com.microsoft.VSCode" and certificate leaf[subject.OU] = "UBF8T346G9"', app])
  const name = read('/usr/bin/plutil', ['-extract', 'CFBundleExecutable', 'raw', '-o', '-', path.join(app, 'Contents/Info.plist')])
  assert.equal(path.basename(name), name)
  const executable = path.join(app, 'Contents/MacOS', name)
  assert.equal(fs.realpathSync.native(executable), executable)
  fs.accessSync(executable, fs.constants.X_OK)
  return executable
}

function exercise(code, probe, action) {
  step = action === 'restricted' ? 'Restricted Mode' : 'provider and manual Finder checks'
  console.log('Running ' + step + ' in an isolated VS Code window.')
  const base = path.join(root, action)
  const local = child => path.join(base, child)
  fs.mkdirSync(base, { mode: 0o700 })
  for (const name of ['fixture', 'profile', 'profile/User', 'extensions', 'home']) {
    fs.mkdirSync(local(name), { mode: 0o700 })
  }
  fs.writeFileSync(local('profile/User/settings.json'), JSON.stringify({
    'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'extensions.autoUpdate': false,
    'extensions.autoCheckUpdates': false, 'workbench.startupEditor': 'none', 'git.enabled': false,
    'workbench.enableExperiments': false, 'security.workspace.trust.startupPrompt': 'never',
    'files.autoSave': 'off', 'window.restoreWindows': 'none'
  }), { flag: 'wx' })
  const args = [
    '--user-data-dir=' + local('profile'), '--extensions-dir=' + local('extensions'),
    '--extensionDevelopmentPath=' + probe, '--extensionTestsPath=' + path.join(probe, 'runtime.cjs'),
    '--disable-telemetry', '--disable-extensions', '--use-mock-keychain', '--disable-updates', '--disable-crash-reporter',
    '--skip-welcome', '--skip-release-notes', '--new-window'
  ]
  // The positive check concerns the desktop provider. Trust is tested in the other profile.
  if (action === 'provider') { args.push('--disable-workspace-trust') }
  const env = {
    HOME: local('home'), PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'en_US.UTF-8',
    TMPDIR: root + '/', VSCODE_DISABLE_CRASH_REPORTER: '1', D20_ACTION: action
  }
  const log = fs.openSync(local('host.log'), 'wx')
  let result
  try {
    result = spawnSync(code, [...args, local('fixture')], {
      cwd: base, env, stdio: ['ignore', log, log], timeout: action === 'provider' ? 1200000 : 120000
    })
  } finally { fs.closeSync(log) }
  const facts = fs.readFileSync(local('facts'), 'utf8').trim().split('\n')
  assert(facts.every(line => /^[a-zA-Z0-9 .-]{1,150}$/.test(line)))
  summary.push(...facts.map(line => action + '  ' + line))
  assert.equal(result.status, 0)
  assert.equal(facts.at(-1), action === 'restricted'
    ? 'Restricted Mode refused before any fixture write'
    : 'all provider and Finder checks complete')
}

async function main() {
  assert.equal(process.platform, 'darwin')
  assert(process.getuid() !== 0 && !process.env.CI && !process.env.GITHUB_ACTIONS)
  assert.equal(process.argv.length, 2)
  assert.equal(read('/usr/bin/git', ['status', '--porcelain']), '')
  const head = read('/usr/bin/git', ['rev-parse', 'HEAD'])
  assert.match(head, /^[a-f0-9]{40}$/)
  const system = read('/usr/bin/sw_vers', ['-productVersion'])
  assert.match(system, /^[0-9.]+$/)
  summary.push('Commit  ' + head, 'macOS  ' + system + ' ' + process.arch)
  step = 'installed, signed VS Code in Applications'
  const code = desktop()

  step = 'local APFS volume and new private folder'
  process.umask(0o077)
  root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-d20-')))
  console.log('Local scratch folder for this run only\n' + root)
  // Leave room for the extension host IPC socket on Darwin. Both profiles are private and run sequentially.
  assert(Buffer.byteLength(path.join(root, 'vscode-ipc-' + '0'.repeat(36) + '.sock')) <= 103)
  const device = read('/bin/df', ['-P', root]).split('\n').at(-1).split(/\s+/)[0]
  assert.match(device, /^\/dev\/disk[0-9s]+$/)
  const info = read('/usr/sbin/diskutil', ['info', '-plist', device])
  assert.match(info, /<key>FilesystemType<\/key>\s*<string>apfs<\/string>/i)
  summary.push('Volume  APFS')
  step = 'focused tests'
  console.log('Running the creation, recovery, card and contract tests. This can take several minutes.')
  summary.push('Passed  ' + require('./checks.cjs')(root))
  step = 'extension build'
  const probe = await require('./bundle.cjs')(root)
  exercise(code, probe, 'restricted')
  exercise(code, probe, 'provider')
  step = 'unchanged source revision'
  assert.equal(read('/usr/bin/git', ['status', '--porcelain']), '')
  assert.equal(read('/usr/bin/git', ['rev-parse', 'HEAD']), head)
}

main().then(() => {
  summary.push('PASS  Automated checks and manual Finder confirmations complete')
}, () => {
  summary.push('INCOMPLETE  Stopped during ' + step + '. Keep the pull request open.')
  process.exitCode = 1
}).finally(() => {
  const report = summary.join('\n') + '\n'
  console.log('\nD20 result to share\n' + report)
  if (root) { fs.writeFileSync(path.join(root, 'summary.txt'), report, { flag: 'wx' }) }
})
