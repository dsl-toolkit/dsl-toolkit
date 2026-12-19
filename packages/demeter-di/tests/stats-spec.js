const assert = require('assert')
const { containerFactoryFactory } = require('../src/index.js')

const spin = (ms) => {
  const until = performance.now() + ms
  while (performance.now() < until) { /* busy */ }
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

describe('stats', () => {
  describe('switching it on', () => {
    it('is off by default: _stats is undefined', () => {
      assert.strictEqual(containerFactoryFactory().define('one', 1)()._stats, undefined)
    })

    it('is on with stats(true)', () => {
      assert.deepStrictEqual(containerFactoryFactory().stats(true).define('one', 1)()._stats, {
        totals: { resolutions: 0, cacheHits: 0, firstRunMs: 0, savedMs: 0 },
        services: {},
        unused: ['one']
      })
    })

    it('is on with a bare stats', () => {
      assert.strictEqual(typeof containerFactoryFactory().stats.define('one', 1)()._stats, 'object')
    })

    it('is off with stats(false)', () => {
      assert.strictEqual(containerFactoryFactory().stats(false).define('one', 1)()._stats, undefined)
    })
  })

  it('counts resolutions and cache hits per service and in total', () => {
    const container = containerFactoryFactory()
      .stats(true)
      .define('one', 1)
      .define('spare', 0)
      .compose('two', (one) => one + 1)
      .create('fresh', (two, one) => ({ sum: two + one }))()

    container.fresh
    container.fresh
    container.two

    const stats = container._stats

    assert.deepStrictEqual(stats.totals.resolutions, 8)
    assert.deepStrictEqual(stats.totals.cacheHits, 2)
    assert.deepStrictEqual(Object.keys(stats.services), ['one', 'two', 'fresh'])
    assert.deepStrictEqual(stats.services.one, { kind: 'define', resolutions: 3, requestedBy: ['two', 'fresh'] })
    assert.strictEqual(stats.services.two.kind, 'compose')
    assert.strictEqual(stats.services.two.resolutions, 3)
    assert.strictEqual(stats.services.two.cacheHits, 2)
    assert.deepStrictEqual(stats.services.two.requestedBy, ['fresh'])
    assert.strictEqual(stats.services.fresh.kind, 'create')
    assert.strictEqual(stats.services.fresh.resolutions, 2)
    assert.deepStrictEqual(stats.services.fresh.requestedBy, [])
    assert.deepStrictEqual(Object.keys(stats.services.two), ['kind', 'resolutions', 'cacheHits', 'firstRunMs', 'savedMs', 'requestedBy'])
    assert.deepStrictEqual(Object.keys(stats.services.fresh), ['kind', 'resolutions', 'totalMs', 'requestedBy'])
    assert.deepStrictEqual(stats.unused, ['spare'])
  })

  it('measures the first run of a compose and estimates what the cache saved', () => {
    const container = containerFactoryFactory()
      .stats(true)
      .compose('slow', () => { spin(6); return {} })
      .compose('alsoSlow', () => { spin(4); return {} })()

    container.slow
    assert.strictEqual(container._stats.services.slow.savedMs, 0)

    container.slow
    container.slow
    container.slow
    container.alsoSlow
    container.alsoSlow

    const { services, totals } = container._stats
    const near = (actual, expected) => assert(Math.abs(actual - expected) < 0.01, `${actual} is not ${expected}`)

    assert(services.slow.firstRunMs >= 6 && services.slow.firstRunMs < 500)
    assert(services.alsoSlow.firstRunMs >= 4 && services.alsoSlow.firstRunMs < 500)
    near(services.slow.savedMs, services.slow.firstRunMs * 3)
    near(services.alsoSlow.savedMs, services.alsoSlow.firstRunMs)
    near(totals.firstRunMs, services.slow.firstRunMs + services.alsoSlow.firstRunMs)
    near(totals.savedMs, services.slow.savedMs + services.alsoSlow.savedMs)
    assert.strictEqual(totals.cacheHits, 4)
  })

  it('rounds the times to a thousandth of a millisecond', () => {
    const container = containerFactoryFactory()
      .stats(true)
      .compose('slow', () => { spin(2); return {} })
      .create('fresh', () => { spin(2); return {} })()

    container.slow
    container.slow
    container.fresh

    const { services, totals } = container._stats
    const isRounded = (ms) => assert(Math.abs(ms * 1000 - Math.round(ms * 1000)) < 1e-6, `${ms} is not rounded`)

    ;[services.slow.firstRunMs, services.slow.savedMs, services.fresh.totalMs, totals.firstRunMs, totals.savedMs]
      .forEach(isRounded)
  })

  it('adds up every run of a create', () => {
    const container = containerFactoryFactory()
      .stats(true)
      .create('fresh', () => { spin(4); return {} })()

    container.fresh
    const afterOne = container._stats.services.fresh.totalMs
    container.fresh
    container.fresh
    const afterThree = container._stats.services.fresh.totalMs

    assert(afterOne >= 4 && afterOne < 500)
    assert(afterThree >= 12)
    assert(afterThree >= afterOne + 8)
    assert.strictEqual(container._stats.totals.firstRunMs, 0)
    assert.strictEqual(container._stats.totals.savedMs, 0)
  })

  it('times an async service until its promise settles', async () => {
    const container = containerFactoryFactory()
      .stats(true)
      .compose('config', async () => { await sleep(30); return {} })()

    const pending = container.config
    assert(container._stats.services.config.firstRunMs < 20, 'only the synchronous part before it settles')

    await pending
    await container.config

    const { config } = container._stats.services
    assert(config.firstRunMs >= 28 && config.firstRunMs < 1000, `first run ${config.firstRunMs}`)
    assert.strictEqual(config.cacheHits, 1)
    assert(Math.abs(config.savedMs - config.firstRunMs) < 0.01)
  })

  it('times a rejected async service without reporting an unhandled rejection', async () => {
    const unhandled = []
    const onUnhandled = (reason) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)
    try {
      const container = containerFactoryFactory()
        .stats(true)
        .compose('broken', async () => { await sleep(15); throw new Error('nope') })()

      await assert.rejects(container.broken, /nope/)
      await sleep(5)

      assert.deepStrictEqual(unhandled, [])
      assert(container._stats.services.broken.firstRunMs >= 13)
    } finally {
      process.removeListener('unhandledRejection', onUnhandled)
    }
  })

  it('does not time values that merely look falsy or are not promises', () => {
    const container = containerFactoryFactory()
      .stats(true)
      .compose('nothing', () => null)
      .compose('missing', () => undefined)
      .compose('zero', () => 0)
      .compose('thenString', () => ({ then: 'not a function' }))()

    assert.strictEqual(container.nothing, null)
    assert.strictEqual(container.missing, undefined)
    assert.strictEqual(container.zero, 0)
    assert.deepStrictEqual(container.thenString, { then: 'not a function' })
    assert.strictEqual(container._stats.totals.resolutions, 4)
  })

  it('still calls the observers registered next to it', () => {
    const names = []
    const container = containerFactoryFactory()
      .observe(({ name }) => names.push(name))
      .stats(true)
      .define('one', 1)()

    container.one

    assert.deepStrictEqual(names, ['one'])
    assert.strictEqual(container._stats.services.one.resolutions, 1)
  })

  it('returns a fresh snapshot that later reads do not change', () => {
    const container = containerFactoryFactory()
      .stats(true)
      .define('one', 1)
      .compose('two', (one) => one + 1)()

    container.two
    const snapshot = container._stats
    snapshot.services.one.requestedBy.push('tampered')
    container.two

    assert.strictEqual(snapshot.totals.resolutions, 2)
    assert.deepStrictEqual(container._stats.services.one.requestedBy, ['two'])
    assert.strictEqual(container._stats.totals.resolutions, 3)
  })
})
