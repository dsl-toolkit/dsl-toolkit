const assert = require('assert')

const containerFactory = () => require('dsl-framework')()((e, parameters) => require('../src/index.js')(parameters))

describe('async services', () => {
  describe('compose', () => {
    it('runs an async service once and hands out the same promise', async () => {
      let calls = 0
      const container = containerFactory()
        .define('url', 'db://local')
        .compose('db', async (url) => {
          calls++
          await null
          return { url }
        })()

      const first = container.db
      const second = container.db

      assert(first instanceof Promise)
      assert(first === second)
      assert.deepStrictEqual(await first, { url: 'db://local' })
      assert(calls === 1)
    })

    it('does not start the async work before the service is referred to', async () => {
      let calls = 0
      const container = containerFactory()
        .compose('db', async () => ++calls)()

      assert(calls === 0)
      await container.db
      assert(calls === 1)
    })

    it('injects the promise, not the resolved value, into dependents', async () => {
      let injected
      const container = containerFactory()
        .compose('db', async () => ({ query: async () => ['ann', 'bob'] }))
        .compose('users', async (db) => {
          injected = db
          return (await db).query()
        })()

      assert.deepStrictEqual(await container.users, ['ann', 'bob'])
      assert(injected instanceof Promise)
      assert(injected === container.db)
    })

    it('keeps a rejected promise, so a failed service is not retried', async () => {
      let calls = 0
      const container = containerFactory()
        .compose('db', async () => {
          calls++
          throw new Error('connection refused')
        })()

      await assert.rejects(container.db, /connection refused/)
      await assert.rejects(container.db, /connection refused/)
      assert(calls === 1)
    })
  })

  describe('create', () => {
    it('returns a new promise on every access', async () => {
      let calls = 0
      const container = containerFactory()
        .create('request', async () => ++calls)()

      const first = container.request
      const second = container.request

      assert(first !== second)
      assert.deepStrictEqual(await Promise.all([first, second]), [1, 2])
    })

    it('retries on the next access after a rejection', async () => {
      let calls = 0
      const container = containerFactory()
        .create('connection', async () => {
          calls++
          if (calls === 1) throw new Error('connection refused')
          return 'connected'
        })()

      await assert.rejects(container.connection, /connection refused/)
      assert(await container.connection === 'connected')
    })

    it('shares an async compose service between factory results', async () => {
      const container = containerFactory()
        .compose('db', async () => ({}))
        .create('repository', async (db) => ({ db: await db }))()

      const [first, second] = await Promise.all([container.repository, container.repository])

      assert(first !== second)
      assert(first.db === second.db)
    })
  })
})
