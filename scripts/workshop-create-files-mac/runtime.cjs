'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const vscode = require('vscode')
const { Host, Service, Resolver, Workspace, Files, Epoch } = require('./production.cjs')

const action = process.env.D20_ACTION
assert(action === 'restricted' || action === 'provider')
const base = path.resolve(__dirname, '..', action)
const root = path.join(base, 'fixture')
const file = relative => path.join(root, relative)
const text = '---\r\nname: Alice\r\n---\r\nTea at six.\r\n'
const current = () => true
const press = { current, checkpoint: async ticket => ticket }
const fact = message => fs.appendFileSync(path.join(base, 'facts'), message + '\n')
const write = (where, contents) => fs.writeFileSync(where, contents, { flag: 'wx', mode: 0o600 })
const folder = where => fs.mkdirSync(where, { mode: 0o700 })
const ask = async (detail, ...buttons) => {
  const answer = await vscode.window.showInformationMessage('Workshop file check', { modal: true, detail }, ...buttons)
  assert(buttons.includes(answer))
  return answer
}

function checkFixture() {
  assert.equal(vscode.workspace.workspaceFolders?.length, 1)
  const [{ uri }] = vscode.workspace.workspaceFolders
  assert.equal(uri.scheme, 'file')
  assert.equal(uri.authority, '')
  assert.equal(uri.fsPath, root)
  assert.equal(fs.realpathSync.native(root), root)
  assert.equal(fs.statSync(root).uid, process.getuid())
  assert.equal(fs.statSync(root).mode & 0o077, 0)
  assert.deepEqual(fs.readdirSync(root), [])
  assert.equal(vscode.env.remoteName, undefined)
  const ext = vscode.extensions.getExtension('temporary-local.workshop-native-check')
  assert.equal(ext.extensionPath, __dirname)
  return { uri, ext }
}

function checkBytes(where, receipt, expected) {
  const info = fs.lstatSync(where, { bigint: true })
  assert(info.isFile() && info.nlink === 1n)
  assert.equal([info.dev, info.ino, info.birthtimeNs].join(':'), receipt.identity)
  assert.equal(fs.readFileSync(where, 'utf8'), expected)
}

// Change only the synthetic file held by the creation receipt, before any Finder activity.
function replaceBytes(where, receipt, contents) {
  const fd = fs.openSync(where, fs.constants.O_RDWR | fs.constants.O_NOFOLLOW)
  try {
    const info = fs.fstatSync(fd, { bigint: true })
    assert(info.isFile() && info.nlink === 1n)
    assert.equal([info.dev, info.ino, info.birthtimeNs].join(':'), receipt.identity)
    fs.ftruncateSync(fd)
    fs.writeFileSync(fd, contents)
  } finally { fs.closeSync(fd) }
}

async function aliasesAndExclusions(service, resolver, input) {
  const hidden = file('characters/.pm-remove-' + randomUUID())
  const stage = file('characters/.pm-create-' + randomUUID())
  folder(hidden)
  folder(path.join(hidden, 'out'))
  write(path.join(hidden, 'out', 'held.md'), 'Private.')
  folder(stage)
  write(path.join(stage, 'stage.tmp'), 'Private.')
  const catalog = await resolver.listGroupFiles(['characters'])
  assert.deepEqual(catalog.map(item => item.relativePath), [input.path])
  fact('nested file listed once and private files excluded')
  const stageAt = relative => service.stage({ ...input, path: 'characters/' + relative })
  assert.equal(stageAt('Supporting/other.md').reason, 'ambiguous')
  write(file('characters/Tea.md'), 'First.')
  const folds = fs.existsSync(file('characters/tea.md'))
  assert.equal(stageAt('tea.md').reason, 'ambiguous')
  assert.equal(fs.readFileSync(file('characters/Tea.md'), 'utf8'), 'First.')
  write(file('characters/Café.md'), 'Unicode.')
  assert.equal(stageAt('Cafe\u0301.md').kind, 'refused')
  assert.equal(fs.readFileSync(file('characters/Café.md'), 'utf8'), 'Unicode.')
  fact((folds ? 'case insensitive' : 'case sensitive') + ' with case and Unicode aliases refused')
  fs.symlinkSync('supporting', file('characters/redirect'), 'dir')
  fs.symlinkSync('missing', file('characters/dangling.md'))
  assert.equal(stageAt('redirect/other.md').reason, 'link')
  assert.equal(stageAt('dangling.md').reason, 'link')
  fact('linked parent and dangling destination refused')
}

async function checkDirty(service, input) {
  const other = service.stage({ ...input, path: 'characters/supporting/Leave-in-place.md' })
  assert.equal(other.kind, 'staged')
  const created = await service.create(other.file, press)
  assert.equal(created.kind, 'created')
  const uri = vscode.Uri.file(file(other.file.path))
  const doc = await vscode.workspace.openTextDocument(uri)
  const edit = new vscode.WorkspaceEdit()
  edit.insert(uri, new vscode.Position(0, 0), 'Later work.')
  assert(await vscode.workspace.applyEdit(edit))
  assert(doc.isDirty && !vscode.window.visibleTextEditors.some(editor => editor.document === doc))
  assert.equal(service.checkRemoval(other.file, created.receipt, current), 'dirty')
  assert.equal((await service.remove(other.file, created.receipt, press)).reason, 'dirty')
  checkBytes(uri.fsPath, created.receipt, text)
  fact('dirty hidden buffer prevented Remove')
  return uri
}

async function remove(service, staged, receipt) {
  const result = await service.remove(staged, receipt, press)
  const where = file(staged.path)
  assert.equal(result.kind, 'removed')
  assert.equal(result.privateCleanupFailed, undefined)
  assert.equal(fs.existsSync(where), false)
  assert(fs.lstatSync(path.dirname(where)).isDirectory())
  assert.equal((await service.remove(staged, receipt, press)).reason, 'ownership')
  assert.match(result.attempt, /^[a-f0-9-]{36}$/)
  const parent = file('.pm-remove-' + result.attempt)
  assert.equal(fs.existsSync(parent), false)
  return { parent, attempt: result.attempt }
}

async function finder(service, staged, receipt, removed, marker) {
  const drag = path.basename(staged.path)
  await vscode.commands.executeCommand('revealFileInOS', marker)
  await ask('Finder should show Leave-in-place.md in supporting. In Trash find only ' + drag +
    '. Its holding folder is gone. Drag that note from Trash into supporting beside Leave-in-place.md. ' +
    'If Finder asks to replace anything, cancel the operation and this check.', 'Dragged the exact note')
  checkBytes(file(staged.path), receipt, text)
  assert.equal(await service.reveal(staged, receipt, removed.attempt, current, true), false)
  fact('Finder drag recovered the original bytes and identity')

  const name = 'Alice-restore-' + randomUUID() + '.md'
  const second = service.stage({ ...staged, path: 'characters/supporting/' + name })
  assert.equal(second.kind, 'staged')
  const created = await service.create(second.file, press)
  assert.equal(created.kind, 'created')
  const { parent, attempt } = await remove(service, second.file, created.receipt)
  assert.equal(await service.reveal(second.file, created.receipt, attempt, current, true), false)
  const destination = file(second.file.path)
  write(destination, 'Second arrival.')
  const answer = await ask('In Trash select only ' + name +
    '. Try Put Back. If Finder offers to create the missing folders, allow that only for this note. ' +
    'Never replace anything. Choose Unavailable if Put Back is missing or cannot restore it.', 'Put Back worked', 'Unavailable')
  const out = path.join(parent, 'out')
  let putBackWorked = true
  if (answer === 'Unavailable') {
    // Prepare only the private, absent destination for this receipt. Never adopt an existing folder.
    folder(parent)
    folder(out)
    const retry = await ask('The disposable holding folder now exists. Try Put Back again for ' + name +
      '. If Finder asks to replace anything, cancel.', 'Put Back worked', 'Unavailable')
    if (retry === 'Unavailable') {
      putBackWorked = false
      fact('Put Back still unavailable with the holding folder present')
      const marker = path.join(out, 'Leave-in-place.txt')
      write(marker, 'Check only this temporary folder.')
      await vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(marker))
      await ask('To check reveal separately, drag only ' + name + ' from Trash beside Leave-in-place.txt ' +
        'in the out folder now open in Finder. Cancel if asked to replace anything.', 'Dragged the exact note')
    } else {
      fact('Finder Put Back needed the holding folder recreated')
    }
  } else {
    fact('Finder Put Back recovered with the holding folder initially absent')
  }
  assert.equal(fs.readFileSync(destination, 'utf8'), 'Second arrival.')
  for (const directory of [parent, out]) {
    const info = fs.lstatSync(directory)
    if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077) !== 0) {
      fact('Restored folder ownership or permissions prevented safe reveal')
      throw new Error('Unverified holding folder')
    }
  }
  assert(await service.reveal(second.file, created.receipt, attempt, current, true))
  checkBytes(path.join(out, name), created.receipt, text)
  assert(await service.reveal(second.file, created.receipt, attempt, current))
  await ask('Finder should now select ' + name + ' inside the private out folder. Leave both notes in place. ' +
    'Cancel if this is the wrong item or folder.', 'Verified the selected item')
  fact('Verified reveal preserved the second arrival')
  assert(putBackWorked)
}

exports.run = async function () {
  const { uri, ext } = checkFixture()
  fact('VS Code ' + vscode.version + ' Node ' + process.versions.node + ' Electron ' + process.versions.electron)
  const { memory } = await ext.activate()
  const epoch = new Epoch()
  try {
    const settings = { get: (_section, key) => key === 'workshop.fileEdits' ? 'ask' : 'characters/**/*' }
    const files = new Files()
    const resolver = new Resolver(settings, files, new Workspace(uri))
    const host = new Host(files)
    const service = new Service({ settings, resolver, host, epoch, memory })
    const input = { group: 'characters', text, path: 'characters/supporting/Alice-drag-' + randomUUID() + '.md' }
    const stage = service.stage(input)
    assert.deepEqual(fs.readdirSync(root), [])
    if (action === 'restricted') {
      assert.equal(vscode.workspace.isTrusted, false)
      assert.equal(stage.kind, 'refused')
      fact('Restricted Mode refused before any fixture write')
      return
    }
    assert.equal(vscode.workspace.isTrusted, true)
    assert.equal(stage.kind, 'staged')
    await require('./race.cjs')(path.join(base, 'races'))
    fact('125 two-worker races each yielded one intact winner and one EEXIST')
    const noCheckpoint = await service.create(stage.file, { current, checkpoint: async () => undefined })
    assert.equal(noCheckpoint.reason, 'checkpoint')
    assert.deepEqual(fs.readdirSync(root), [])
    fact('missing checkpoint prevented writes')
    const created = await service.create(stage.file, press)
    assert.equal(created.kind, 'created')
    assert.equal(created.receipt.retained, 'unproved')
    const where = file(input.path)
    checkBytes(where, created.receipt, text)
    assert.equal(fs.statSync(where).mode & 0o077, 0)
    assert.deepEqual(fs.readdirSync(path.dirname(where)), [path.basename(where)])
    await aliasesAndExclusions(service, resolver, input)
    replaceBytes(where, created.receipt, text.replaceAll('\r\n', '\n'))
    assert.equal((await service.remove(stage.file, created.receipt, press)).reason, 'changed')
    replaceBytes(where, created.receipt, text)
    assert.equal(service.checkRemoval(stage.file, created.receipt, current), undefined)
    fact('line ending change blocked Remove and restoring exact bytes allowed a fresh check')
    const marker = await checkDirty(service, input)
    assert(await service.open(stage.file, created.receipt, current))
    assert(vscode.workspace.textDocuments.some(doc => doc.uri.fsPath === where && !doc.isDirty))
    const removed = await remove(service, stage.file, created.receipt)
    assert.equal(fs.readFileSync(marker.fsPath, 'utf8'), text)
    fact('opened and moved one file to Trash with parents retained and replay refused')
    await finder(service, stage.file, created.receipt, removed, marker)
    fact('all provider and Finder checks complete')
  } finally { epoch.dispose() }
}
