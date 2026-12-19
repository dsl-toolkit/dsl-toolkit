const assert = require('assert')
const { containerFactoryFactory } = require('../src/index.js')

// burn real time synchronously, so a duration has something to measure
const spin = (ms) => {
  const until = performance.now() + ms
  while (performance.now() < until) { /* busy */ }
}

const withoutTiming = ({ duration, ...rest }) => rest

describe('observe', () => {
  it('reports a define with its name, kind and value', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .define('one', 1)()

    assert.strictEqual(container.one, 1)
    assert.deepStrictEqual(records, [
      { kind: 'define', name: 'one', dependencies: [], requestedBy: null, cached: false, duration: 0, value: 1 }
    ])
  })

  it('reports a compose after its dependencies, and names who asked', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .define('one', 1)
      .compose('two', (one) => one + 1)
      .compose('four', (two, one) => two * 2 + one - one)()

    assert.strictEqual(container.four, 4)
    assert.deepStrictEqual(records.map(withoutTiming), [
      { kind: 'define', name: 'one', dependencies: [], requestedBy: 'two', cached: false, value: 1 },
      { kind: 'compose', name: 'two', dependencies: ['one'], requestedBy: 'four', cached: false, value: 2 },
      { kind: 'define', name: 'one', dependencies: [], requestedBy: 'four', cached: false, value: 1 },
      { kind: 'compose', name: 'four', dependencies: ['two', 'one'], requestedBy: null, cached: false, value: 4 }
    ])
  })

  it('marks a reused compose result as cached and does not time it', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .compose('slow', () => { spin(5); return {} })()

    const first = container.slow
    const second = container.slow

    assert.strictEqual(first, second)
    assert.strictEqual(records.length, 2)
    assert.strictEqual(records[0].cached, false)
    assert(records[0].duration >= 5, `first run took ${records[0].duration}`)
    assert(records[0].duration < 1000)
    assert.strictEqual(records[1].cached, true)
    assert.strictEqual(records[1].duration, 0)
    assert.strictEqual(records[1].value, first)
    assert.strictEqual(records[1].kind, 'compose')
  })

  it('times a compose including the dependencies it had to build', () => {
    const durations = {}
    const container = containerFactoryFactory()
      .observe(({ name, duration }) => { durations[name] = duration })
      .compose('inner', () => { spin(5); return 1 })
      .compose('outer', (inner) => inner + 1)()

    assert.strictEqual(container.outer, 2)
    assert(durations.inner >= 5)
    assert(durations.outer >= durations.inner)
  })

  it('reports every access of a create as a fresh, timed, uncached run', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .define('prefix', 'id')
      .create('token', (prefix) => { spin(3); return { prefix } })()

    const first = container.token
    const second = container.token

    assert.notStrictEqual(first, second)
    const creates = records.filter(record => record.name === 'token')
    assert.strictEqual(creates.length, 2)
    creates.forEach((record, index) => {
      assert.strictEqual(record.kind, 'create')
      assert.strictEqual(record.cached, false)
      assert.strictEqual(record.requestedBy, null)
      assert.deepStrictEqual(record.dependencies, ['prefix'])
      assert(record.duration >= 3)
      assert.strictEqual(record.value, [first, second][index])
    })
    assert.strictEqual(records.filter(record => record.name === 'prefix')[0].requestedBy, 'token')
  })

  it('takes the dependency names from the array form too', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .define('one', 1)
      .compose('viaArray', (x) => x, ['one'])
      .create('madeViaArray', (x) => x, ['one'])()

    container.viaArray
    container.madeViaArray

    assert.deepStrictEqual(records.find(r => r.name === 'viaArray').dependencies, ['one'])
    assert.deepStrictEqual(records.find(r => r.name === 'madeViaArray').dependencies, ['one'])
  })

  it('hands an async service over as its promise, without awaiting it', async () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .compose('config', async () => ({ ready: true }))()

    const promise = container.config

    assert.strictEqual(records.length, 1)
    assert(records[0].value instanceof Promise)
    assert.strictEqual(records[0].value, promise)
    assert.deepStrictEqual(await promise, { ready: true })
  })

  it('calls several observers in the order they were registered', () => {
    const calls = []
    const container = containerFactoryFactory()
      .observe(({ name }) => calls.push(`first:${name}`))
      .observe(({ name }) => calls.push(`second:${name}`))
      .define('one', 1)()

    container.one

    assert.deepStrictEqual(calls, ['first:one', 'second:one'])
  })

  it('does not report a service that throws, and recovers for the next one', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .define('one', 1)
      .compose('broken', () => { throw new Error('nope') })
      .compose('usesBroken', (broken) => broken)()

    assert.throws(() => container.usesBroken, /nope/)
    assert.deepStrictEqual(records, [])

    assert.strictEqual(container.one, 1)
    assert.strictEqual(records.length, 1)
    assert.strictEqual(records[0].requestedBy, null)
  })

  it('does not report names that are not in the container', () => {
    const records = []
    const container = containerFactoryFactory()
      .observe(record => records.push(record))
      .define('one', 1)()

    assert.strictEqual(container.missing, undefined)
    assert.deepStrictEqual(container._allKeys, ['one'])
    assert.deepStrictEqual(records, [])
  })

  it('rejects an observer that is not a function when the container is built', () => {
    const chain = containerFactoryFactory().observe('not a function').define('one', 1)

    assert.throws(() => chain(), {
      name: 'TypeError',
      message: 'demeter-di: observe() expects a function'
    })
  })
})
