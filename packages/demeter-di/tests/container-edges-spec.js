const assert = require('assert')
const dslFramework = require('dsl-framework')
const demeterDi = require('../src/index.js')
const { containerFactoryFactory } = demeterDi

describe('container edges', () => {
  describe('logging', () => {
    const build = (logs) => containerFactoryFactory()
      .logger({ logger: (...args) => logs.push(args) })
      .define('one', 1)
      .compose('two', (one) => one + 1)
      .compose('viaArray', (x) => x, ['one'])
      .create('made', (two) => ({ two }))
      .create('madeViaArray', (x) => x, 'one')()

    it('logs how each service found its dependencies while the container is built', () => {
      const logs = []
      build(logs)

      const readable = logs.map(([prefix, message, detail]) =>
        [prefix, message, message === 'createDetails' ? detail[0] : detail])

      assert.deepStrictEqual(readable, [
        ['|demeter-di|', 'Used container items form the service definition function parameters', { referredServices: ['one'] }],
        ['|demeter-di|', 'Used container items defined as array', { referredServices: ['one'] }],
        ['|demeter-di|', 'createDetails', 'made'],
        ['|demeter-di|', 'Used container items fetched form the service definition function parameters', { referredServices: ['two'] }],
        ['|demeter-di|', 'createDetails', 'madeViaArray'],
        ['|demeter-di|', 'Used container items defined as array', { referredServices: ['one'] }]
      ])
    })

    it('logs every resolution by its kind', () => {
      const logs = []
      const container = build(logs)
      logs.length = 0

      container.two
      container.made
      container.one

      assert.deepStrictEqual(logs, [
        ['|demeter-di|', 'getting service two'],
        ['|demeter-di|', 'getting parameter one'],
        ['|demeter-di|', 'getting factory made'],
        ['|demeter-di|', 'getting service two'],
        ['|demeter-di|', 'getting parameter one']
      ])
    })

    const withConsoleSpy = (run) => {
      const printed = []
      const original = console.log
      console.log = (...args) => printed.push(args)
      try {
        run()
      } finally {
        console.log = original
      }
      return printed
    }

    it('prints nothing when no logger is configured', () => {
      const printed = withConsoleSpy(() => {
        const container = containerFactoryFactory().define('one', 1).compose('two', (one) => one + 1)()
        assert.strictEqual(container.two, 2)
      })

      assert.deepStrictEqual(printed, [])
    })

    it('prints nothing when logging until a logger is defined is switched off', () => {
      const printed = withConsoleSpy(() => {
        const container = containerFactoryFactory()
          .logger({ logsTillLoggerDefined: false })
          .define('one', 1)()
        assert.strictEqual(container.one, 1)
      })

      assert.deepStrictEqual(printed, [])
    })

    it('prints the bare message to the console until a logger is defined', () => {
      const printed = withConsoleSpy(() => {
        containerFactoryFactory().logger({ logsTillLoggerDefined: true }).define('one', 1)().one
      })

      assert.deepStrictEqual(printed, [['getting parameter one']])
    })

    it('uses the logger instead of the console once there is one', () => {
      const logs = []
      const printed = withConsoleSpy(() => {
        containerFactoryFactory()
          .logger({ logsTillLoggerDefined: true, logger: (...args) => logs.push(args) })
          .define('one', 1)().one
      })

      assert.deepStrictEqual(printed, [])
      assert.deepStrictEqual(logs, [['|demeter-di|', 'getting parameter one']])
    })
  })

  describe('containers that use only one kind of command', () => {
    // 'S' is the first letter of a value a mutated default could leak in
    it('a compose-only container resolves and caches its service', () => {
      let calls = 0
      const container = containerFactoryFactory().compose('S', () => ({ call: ++calls }))()

      assert.deepStrictEqual(container.S, { call: 1 })
      assert.strictEqual(container.S, container.S)
      assert.deepStrictEqual(container._define, {})
      assert.deepStrictEqual(container._create, {})
      assert.deepStrictEqual(container._compose, { S: { kind: 'service' } })
      assert.deepStrictEqual(container._allKeys, ['S'])
    })

    it('a create-only container builds a new value on every read', () => {
      const container = containerFactoryFactory().create('S', () => ({}))()

      assert.notStrictEqual(container.S, container.S)
      assert.deepStrictEqual(container._define, {})
      assert.deepStrictEqual(container._compose, {})
      assert.deepStrictEqual(container._allKeys, ['S'])
    })

    it('a define-only container hands a function back uncalled', () => {
      const fn = () => 'called'
      const container = containerFactoryFactory().define('S', fn)()

      assert.strictEqual(container.S, fn)
      assert.deepStrictEqual(container._compose, {})
      assert.deepStrictEqual(container._create, {})
      assert.deepStrictEqual(container._allKeys, ['S'])
    })
  })

  describe('create', () => {
    it('also registers <name>Factory, which builds a new value on every call', () => {
      const container = containerFactoryFactory()
        .define('one', 1)
        .create('made', (one) => ({ one }))()

      assert.strictEqual(typeof container.madeFactory, 'function')
      assert.deepStrictEqual(container.madeFactory(), { one: 1 })
      assert.notStrictEqual(container.madeFactory(), container.madeFactory())
    })
  })

  describe('the interpreter called directly', () => {
    it('fills the results and the info list it is given', () => {
      const results = {}
      const infoList = {}
      const container = dslFramework()((e, parameters) => demeterDi(parameters, results, undefined, infoList))
        .define('a', 1)
        .compose('b', (a) => a + 1)
        .create('c', (b) => b + 1)()

      assert.strictEqual(container.c, 3)
      assert.deepStrictEqual(Object.keys(results), ['a', 'b', 'c', 'cFactory'])
      assert.deepStrictEqual(infoList, {
        a: { head: '*di parameter*' },
        c: { head: '*di factory result* ' },
        cFactory: { head: '*di factory* ' }
      })
    })
  })

  describe('the container object', () => {
    it('refuses assignment, loudly in strict mode', () => {
      'use strict'
      const container = containerFactoryFactory().define('one', 1)()

      assert.throws(() => { container.one = 2 }, TypeError)
      assert.throws(() => { container.brandNew = 2 }, TypeError)
      assert.strictEqual(container.one, 1)
      assert.strictEqual(container.brandNew, undefined)
    })

    it('answers symbol lookups instead of throwing', () => {
      const container = containerFactoryFactory().define('one', 1)()

      assert.strictEqual(container[Symbol.iterator], undefined)
      assert.strictEqual(container[Symbol.toPrimitive], undefined)
      assert.strictEqual(Object.prototype.toString.call(container), '[object Object]')
      assert.deepStrictEqual(container._unused, ['one'])
    })

    it('tracks which names were read from outside, however often', () => {
      const container = containerFactoryFactory()
        .define('one', 1)
        .define('two', 2)
        .define('three', 3)()

      container.one
      container.one
      container.one
      container.two
      container.nope

      assert.deepStrictEqual(container._unused, ['three'])
      assert.deepStrictEqual(container._undefined, ['nope'])
    })
  })

  describe('observation is free when nobody observes', () => {
    const countClockReads = (run) => {
      const original = performance.now
      let reads = 0
      performance.now = function () { reads++; return original.call(performance) }
      try {
        run()
      } finally {
        performance.now = original
      }
      return reads
    }

    it('does not read the clock without observers', () => {
      const container = containerFactoryFactory()
        .define('one', 1)
        .compose('two', (one) => one + 1)
        .create('three', (two) => two + 1)()

      assert.strictEqual(countClockReads(() => { container.three; container.two }), 0)
    })

    it('reads the clock once observers are registered', () => {
      const container = containerFactoryFactory()
        .observe(() => {})
        .define('one', 1)
        .compose('two', (one) => one + 1)()

      assert(countClockReads(() => { container.two }) > 0)
    })
  })

  describe('stats switches', () => {
    it('stays off when any stats command says false', () => {
      assert.strictEqual(containerFactoryFactory().stats(true).stats(false).define('one', 1)()._stats, undefined)
      assert.strictEqual(containerFactoryFactory().stats(false).stats(true).define('one', 1)()._stats, undefined)
    })
  })
})
