/* eslint-env mocha */
const expect = require('chai').expect
const dslFramework = require('../../../src/index.js')
const { extractCallbackData } = require('../../../src/core/command-parser/extractCallbackData.js')

const returningCallback = (e, program) => program

describe('Edges', function () {
  describe('real-time registration errors, word for word', function () {
    const run = () => {}

    it('rejects a command name that is not a string even when it has a length', function () {
      expect(() => dslFramework.registerRealTimeCall(['image'], { run })())
        .to.throw('a real-time call needs a non-empty command name')
    })

    it('names the kind of call in the unknown-key message', function () {
      expect(() => dslFramework.registerRealTimeCall('image', { run, bogus: 1 })())
        .to.throw('a real-time call has an unknown key: bogus')
      expect(() => dslFramework.registerRealTimeCallForAll({ wrap: run, bogus: 1 })())
        .to.throw('a for-all real-time call has an unknown key: bogus')
    })

    it('rejects parameters when only some of them are valid', function () {
      expect(() => dslFramework.registerRealTimeCall('image', { run, parameters: ['source', ''] })())
        .to.throw('real-time call parameters must be an array of non-empty strings')
    })

    it('rejects a parameter that has a length but is not a string', function () {
      expect(() => dslFramework.registerRealTimeCall('image', { run, parameters: [['source']] })())
        .to.throw('real-time call parameters must be an array of non-empty strings')
    })

    it('validates the replace forms as well', function () {
      expect(() => dslFramework.registerRealTimeCallReplace('', { run })())
        .to.throw('a real-time call needs a non-empty command name')
      expect(() => dslFramework.registerRealTimeCallReplace('image', 'not a spec')())
        .to.throw('a real-time call needs a spec object')
      expect(() => dslFramework.registerRealTimeCallForAllReplace({ name: 'no wrap' })())
        .to.throw('a for-all real-time call needs a wrap function')
    })
  })

  describe('for-all aspects', function () {
    it('hand the aspect the command name, its arguments and the program', function () {
      const seen = []
      const factory = dslFramework.registerRealTimeCallForAll({
        wrap (payload, next) {
          seen.push(payload)
          return next()
        }
      })()

      const program = factory(returningCallback).image('./logo.png', 2)()

      expect(seen).to.have.length(1)
      expect(Object.keys(seen[0])).to.deep.equal(['name', 'arguments', 'program'])
      expect(seen[0].name).to.equal('image')
      expect(seen[0].arguments).to.deep.equal(['./logo.png', 2])
      expect(seen[0].program).to.equal(program)
    })
  })

  describe('reading the last use of a repeated command', function () {
    const read = (how) => dslFramework()((e, program) => program.arguments('id', how))
      .id(1, 'first').id(2, 'middle').id(3, 'last')()

    it('lastArgument is the first argument of the last use', function () {
      expect(read('lastArgument')).to.equal(3)
    })

    it('lastEntry is every argument of the last use', function () {
      expect(read('lastEntry')).to.deep.equal([3, 'last'])
    })

    it('firstArgument and firstEntry still read the first use', function () {
      expect(read('firstArgument')).to.equal(1)
      expect(read('firstEntry')).to.deep.equal([1, 'first'])
    })
  })

  describe('names the chain keeps for itself', function () {
    it('does not record p, data, apply or then as commands', function () {
      expect(dslFramework()(returningCallback).data).to.equal(undefined)

      const chain = dslFramework()(returningCallback).real('x')

      expect(chain.p).to.equal(undefined)
      expect(chain.then).to.equal(undefined)
      expect(chain.apply).to.equal(Function.prototype.apply)

      const program = chain()
      expect(program.commandSequence).to.be.a('function')
      ;['p', 'then', 'data', 'apply'].forEach((name) => {
        expect(program.command.has(name), name).to.equal(false)
      })
      expect(program.command.has('real')).to.equal(true)
    })
  })

  describe('extractCallbackData', function () {
    const onTrue = () => 'yes'
    const onFalse = () => 'no'

    it('keeps plain arguments as they are', function () {
      expect(extractCallbackData('a', 'b')).to.deep.equal({
        baseKindArguments: ['a', 'b'],
        havingCaseFunction: false,
        trueCaseFunction: false,
        falseCaseFunction: false
      })
    })

    it('does not treat a lone function as a case callback', function () {
      expect(extractCallbackData(onTrue)).to.deep.equal({
        baseKindArguments: [onTrue],
        havingCaseFunction: false,
        trueCaseFunction: false,
        falseCaseFunction: false
      })
    })

    it('takes a function right after the name as the true case', function () {
      expect(extractCallbackData('a', onTrue)).to.deep.equal({
        baseKindArguments: ['a'],
        havingCaseFunction: true,
        trueCaseFunction: onTrue,
        falseCaseFunction: false
      })
    })

    it('takes two functions after the name as the true and the false case', function () {
      expect(extractCallbackData('a', onTrue, onFalse)).to.deep.equal({
        baseKindArguments: ['a'],
        havingCaseFunction: true,
        trueCaseFunction: onTrue,
        falseCaseFunction: onFalse
      })
    })

    it('takes two trailing functions as the true and the false case', function () {
      expect(extractCallbackData('a', 'b', onTrue, onFalse)).to.deep.equal({
        baseKindArguments: ['a', 'b'],
        havingCaseFunction: true,
        trueCaseFunction: onTrue,
        falseCaseFunction: onFalse
      })
    })
  })
})
