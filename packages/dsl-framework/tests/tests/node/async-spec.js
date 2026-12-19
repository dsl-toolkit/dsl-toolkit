/* eslint-env mocha */
const expect = require('chai').expect
const dslFramework = require('../../../src/index.js')

const rejection = promise => promise.then(
  () => { throw new Error('expected the promise to reject') },
  error => error
)

describe('Asynchronous work', function () {
  describe('async callback', function () {
    it('makes the terminal call return a promise of the callback result', async function () {
      const fetchUser = dslFramework()(async (e, program) => {
        await null
        return program.arguments('id', 'firstArgument')
      })

      const result = fetchUser.id(42)()

      expect(result).to.be.an.instanceof(Promise)
      expect(await result).to.equal(42)
    })

    it('does not run until the terminal call, so awaiting the bare chain yields the chain', async function () {
      let calls = 0
      const fetchUser = dslFramework()(async () => ++calls)

      const awaited = await fetchUser.id(42)

      expect(awaited).to.be.a('function')
      expect(calls).to.equal(0)
      expect(await awaited()).to.equal(1)
    })

    it('reports a throw from an async callback as a rejection, not a synchronous throw', async function () {
      const fetchUser = dslFramework()(async (e, program) => {
        if (!program.command.has('id')) {
          throw new Error('id is required')
        }
      })

      let result
      expect(() => { result = fetchUser() }).to.not.throw()
      expect((await rejection(result)).message).to.equal('id is required')
    })

    it('still throws synchronously from a callback that is not async', function () {
      const fetchUser = dslFramework()((e, program) => {
        if (!program.command.has('id')) {
          throw new Error('id is required')
        }
        return Promise.resolve(program.arguments('id', 'firstArgument'))
      })

      expect(() => fetchUser()).to.throw('id is required')
    })
  })

  describe('reserved names', function () {
    it('keeps then off the chain, so a chain is never mistaken for a promise', function () {
      const chain = dslFramework()((e, program) => program).id(42)

      expect(chain.then).to.equal(undefined)
    })
  })

  describe('async real-time calls', function () {
    const factory = () => dslFramework
      .registerRealTimeCall('load', {
        run: async ({ arguments: [name] }) => {
          await null
          return `loaded ${name}`
        }
      })()

    it('collects the promises into program.effects without awaiting them', async function () {
      const effects = factory()((e, program) => program.effects).load('a').load('b')()

      expect(effects).to.have.length(2)
      effects.forEach(effect => expect(effect).to.be.an.instanceof(Promise))
      expect(await Promise.all(effects)).to.deep.equal(['loaded a', 'loaded b'])
    })

    it('lets an async callback wait for them', async function () {
      const app = factory()(async (e, program) => Promise.all(program.effects))

      expect(await app.load('a').load('b')()).to.deep.equal(['loaded a', 'loaded b'])
    })
  })
})
