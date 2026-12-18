'use strict'
const { Worker, isMainThread, workerData, parentPort } = require('node:worker_threads')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const { once } = require('node:events')

// Run on the editor's Node runtime. The two contenders share only this barrier.
if (!isMainThread) {
  const { VsCodeFileSystem } = require('./publisher.cjs')
  const { publishExclusive } = new VsCodeFileSystem()
  const barrier = new Int32Array(workerData)
  parentPort.on('message', ({ source, target, index }) => {
    Atomics.add(barrier, 0, 1)
    Atomics.notify(barrier, 0)
    while (Atomics.load(barrier, 0) < (index + 1) * 2) {
      assert.notEqual(Atomics.wait(barrier, 0, index * 2 + 1, 15000), 'timed-out')
    }
    try {
      publishExclusive(source, target)
      parentPort.postMessage('won')
    } catch (error) {
      parentPort.postMessage(error.code)
    }
  })
}

module.exports = async function race(root) {
  fs.mkdirSync(root, { mode: 0o700 })
  const barrier = new SharedArrayBuffer(4)
  const workers = [0, 1].map(() => new Worker(__filename, { workerData: barrier }))
  try {
    for (let index = 0; index < 125; index++) {
      const target = path.join(root, 'winner-' + index)
      const sources = workers.map((_, i) => path.join(root, 'stage-' + index + '-' + i))
      const bytes = workers.map((_, i) => Buffer.alloc(16000, 65 + i))
      sources.forEach((file, i) => fs.writeFileSync(file, bytes[i], { flag: 'wx' }))
      const responses = workers.map(worker => once(worker, 'message').then(([answer]) => answer))
      workers.forEach((worker, i) => worker.postMessage({ source: sources[i], target, index }))
      const answers = await Promise.all(responses)
      assert.deepEqual([...answers].sort(), ['EEXIST', 'won'])
      assert.deepEqual(fs.readFileSync(target), bytes[answers.indexOf('won')])
      sources.forEach((file, i) => assert.deepEqual(fs.readFileSync(file), bytes[i]))
    }
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()))
  }
}
