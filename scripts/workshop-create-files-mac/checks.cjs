'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')

const suites = [
  'projectFileCreation', 'VsCodeFileSystem.publishExclusive', 'ProjectFilePath', 'VsCodeProjectFileHost',
  'ProjectFileCreateService', 'ContextResourceResolverProspective', 'workshopFileCreation',
  'WorkshopCreationRecords', 'WorkshopCreationRoutes', 'WorkshopApp.fileEdits',
  'WorkshopReplyFileEditProposals', 'WorkshopFileEditTurns', 'WorkshopFileEditActionRoutes',
  'WorkshopRoomHandler.fileEditsSetting', 'WorkshopFileEditProposalRoutes', 'WorkshopRoutes.trailerRetry',
  'WorkshopTrailerDropReasons', 'workshopTrailerWarningWords', 'workshopFileEditWords',
  'fileEditProposalPromptSync', 'helpReferenceSync', 'providerAssembly'
]

module.exports = function checks(root) {
  const log = fs.openSync(path.join(root, 'checks.log'), 'wx')
  const result = path.join(root, 'checks.json')
  const pattern = '/(' + suites.map(name => name.replaceAll('.', '\\.')).join('|') + ')\\.test\\.tsx?$'
  try {
    execFileSync(process.execPath, [require.resolve('jest/bin/jest'), '--runInBand', '--ci', '--json',
      '--outputFile', result, '--testPathPattern', pattern], {
      cwd: path.resolve(__dirname, '../..'), env: { ...process.env, TMPDIR: root, TMP: root, TEMP: root },
      timeout: 600000, stdio: ['ignore', log, log]
    })
  } finally { fs.closeSync(log) }
  const report = JSON.parse(fs.readFileSync(result, 'utf8'))
  assert(report.success && report.numPassedTests > 0 && report.numPassedTests === report.numTotalTests)
  assert.equal(report.numPassedTestSuites, suites.length)
  const actual = report.testResults.map(item => path.basename(item.name).replace(/\.test\.tsx?$/, ''))
  assert.deepEqual(actual.sort(), [...suites].sort())
  return report.numPassedTests + ' tests in ' + suites.length + ' suites'
}
