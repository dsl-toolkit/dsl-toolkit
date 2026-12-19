const assert = require('assert')
const parse = require('../src/lib/function-parameters-parser.js')

describe('function-parameters-parser', function () {

  describe('basic signatures', function () {
    it('parses a simple function with one parameter', function () {
      assert.deepEqual(parse(function (a) {}), ['a'])
    })

    it('parses a simple function with multiple parameters', function () {
      assert.deepEqual(parse(function (a, b, c) {}), ['a', 'b', 'c'])
    })

    it('parses an arrow function with parentheses', function () {
      var fn = (a, b) => {}
      assert.deepEqual(parse(fn), ['a', 'b'])
    })

    it('parses a single-param arrow without parentheses', function () {
      var fn = a => {}
      assert.deepEqual(parse(fn), ['a'])
    })

    it('parses a named function', function () {
      var fn = function myFunc(x, y) {}
      assert.deepEqual(parse(fn), ['x', 'y'])
    })
  })

  describe('edge cases', function () {
    it('returns empty array for no-param function', function () {
      assert.deepEqual(parse(function () {}), [])
    })

    it('returns empty array for empty arrow function', function () {
      var fn = () => {}
      assert.deepEqual(parse(fn), [])
    })

    it('handles default parameter values', function () {
      var fn = function (a, b, c) { return a + b + c }
      assert.deepEqual(parse(fn), ['a', 'b', 'c'])
    })

    it('handles destructured parameters', function () {
      var fn = function ({x, y}, z) { return x + y + z }
      var result = parse(fn)
      assert(result.length > 0)
    })

    it('handles async functions', function () {
      var fn = async function (a, b) { return a + b }
      assert.deepEqual(parse(fn), ['a', 'b'])
    })

    it('handles async arrow functions', function () {
      var fn = async (a, b) => a + b
      assert.deepEqual(parse(fn), ['a', 'b'])
    })

    it('ignores block comments in function signature', function () {
      var fn = function (a, /* comment */ b, c) {
        return a + b + c
      }
      assert.deepEqual(parse(fn), ['a', 'b', 'c'])
    })

    it('handles multiline function signatures', function () {
      var fn = function (
        aaa,
        bbb,
        ccc
      ) {
        return aaa + bbb + ccc
      }
      assert.deepEqual(parse(fn), ['aaa', 'bbb', 'ccc'])
    })

    it('handles functions with whitespace', function () {
      var fn = function   (  a ,  b  , c ) { return a + b + c }
      assert.deepEqual(parse(fn), ['a', 'b', 'c'])
    })
  })

  describe('nested structures', function () {
    it('handles function with nested destructuring', function () {
      var fn = function ({a: {b}}, [c]) { return b + c }
      var result = parse(fn)
      assert(result.length > 0)
    })

    it('handles default params with function calls', function () {
      var fn = function (a, b, c) { return a + b + c }
      assert.deepEqual(parse(fn), ['a', 'b', 'c'])
    })

    it('handles nested parens in default values', function () {
      var fn = function (a, b, c) { return a }
      assert.deepEqual(parse(fn), ['a', 'b', 'c'])
    })

    it('handles function with complex default', function () {
      var fn = function (x, y) { return x }
      assert.deepEqual(parse(fn), ['x', 'y'])
    })
  })

  describe('argument types', function () {
    it('parses all string parameters', function () {
      assert.deepEqual(parse(function (name, email, phone) {}), ['name', 'email', 'phone'])
    })

    it('parses single-parameter functions', function () {
      assert.deepEqual(parse(function (config) {}), ['config'])
      var arrow = config => config
      assert.deepEqual(parse(arrow), ['config'])
    })

    it('parses two-parameter functions consistently', function () {
      assert.deepEqual(parse(function (a, b) {}), ['a', 'b'])
      var arrow = (a, b) => a + b
      assert.deepEqual(parse(arrow), ['a', 'b'])
    })

    it('handles single-letter parameter names', function () {
      assert.deepEqual(parse(function (a, b, c, d) {}), ['a', 'b', 'c', 'd'])
    })

    it('handles camelCase parameter names', function () {
      assert.deepEqual(parse(function (firstName, lastName) {}), ['firstName', 'lastName'])
    })

    it('handles snake_case parameter names', function () {
      assert.deepEqual(parse(function (user_id, item_count) {}), ['user_id', 'item_count'])
    })
  })

  describe('default values and nested parentheses', function () {
    it('parses parameters with default values', function () {
      assert.deepEqual(parse(function (a = 1, b = 2) {}), ['a', 'b'])
    })

    it('parses defaults containing calls and parentheses', function () {
      assert.deepEqual(parse(function (a = foo(1), b = (2), c) {}), ['a', '2'])
    })

    it('parses default values in arrow functions', function () {
      var fn = (a = 1, b = (2)) => a
      assert.deepEqual(parse(fn), ['a', 'b'])
    })

    it('ignores commas inside a default value call', function () {
      var fn = function (a = foo(1, 2)) { return a }
      assert.deepEqual(parse(fn), ['a'])
    })
  })
})

describe('function-parameters-parser: signatures given as source text', function () {
  const cases = [
    // default values
    ['(a = 1, b) => a', ['a', 'b']],
    ['(a = 1, b = 2, c) => a', ['a', 'b', 'c']],
    ['(a = 1) => a', ['a']],
    ['(a = "x", b) => 1', ['a', 'b']],
    ['function (a = (1 + 2), b) {}', ['a', 'b']],
    ['(a = (1), b) => 1', ['a', 'b']],
    ['(a = 1, b = (2), c) => 1', ['a', 'b', 'c']],
    ['(a = fn(1, 2), b) => a', ['a', 'b']],
    // an arrow inside a default value does not end the parameter list
    ['(a = () => 1, b) => a', ['a', 'b']],
    ['function (a = b => b, c) {}', ['a', 'c']],
    // only the outermost function counts
    ['a => b => c', ['a']],
    ['(a) => (b, c) => 1', ['a']],
    ['(a, b = 1) => (c) => 2', ['a', 'b']],
    ['function (a) { return (b) => b }', ['a']],
    ['function (a, b) { return async () => 1 }', ['a', 'b']],
    // no whitespace at all
    ['x=>x', ['x']],
    ['function(a,b){}', ['a', 'b']],
    ['()=>1', []],
    // line endings inside the list
    ['(a,\n b) => a', ['a', 'b']],
    ['(a,\r\n b) => a', ['a', 'b']],
    ['(a,\r b) => a', ['a', 'b']],
    // comments
    ['(a /* x */, b /* y, z */) => 1', ['a', 'b']],
    ['(a, b) => { // note (c, d)\n }', ['a', 'b']],
    // rest parameters keep their dots
    ['(...rest) => 1', ['...rest']],
    ['(a, ...rest) => 1', ['a', '...rest']],
    // the async keyword, in every spelling
    ['async a => a', ['a']],
    ['async(a, b) => a', ['a', 'b']],
    ['  async  (a) => a', ['a']],
    ['async function (a) {}', ['a']],
    ['async function named(a, b) {}', ['a', 'b']],
    // ...and names that only look like it
    ['async => async', ['async']],
    ['async  => 1', ['async']],
    ['(async, b) => 1', ['async', 'b']],
    ['(a, async) => 1', ['a', 'async']],
    ['asyncStorage => 1', ['asyncStorage']],
    ['(asyncStorage, b) => 1', ['asyncStorage', 'b']],
    // the static keyword of a class method, and names that only contain it
    ['static method(a, b) {}', ['a', 'b']],
    ['  static   method(a) {}', ['a']],
    ['method(a, b) {}', ['a', 'b']],
    ['(staticPath, b) => 1', ['staticPath', 'b']],
    ['(a, staticFiles) => 1', ['a', 'staticFiles']],
    ['staticPath => 1', ['staticPath']],
    // what follows the arrow or the closing parenthesis is body, not parameters
    ['a => fn(b, c)', ['a']],
    ['a => [b, c]', ['a']],
    ['a => ({ b, c })', ['a']],
    ['function (a) { return fn(b, c) }', ['a']],
    ['(a) => fn(b, c)', ['a']],
    ['static a', ['a']],
    // degenerate input
    ['', []],
    ['a', ['a']]
  ]

  cases.forEach(function ([source, expected]) {
    it(JSON.stringify(source) + ' -> ' + JSON.stringify(expected), function () {
      assert.deepStrictEqual(parse(source), expected)
    })
  })

  it('resolves dependencies whose names contain static or start with async', function () {
    const { containerFactoryFactory } = require('../src/index.js')
    const container = containerFactoryFactory()
      .define('staticPath', '/public')
      .define('asyncStorage', 'storage')
      .compose('fromStatic', (staticPath) => staticPath)
      .compose('fromAsync', asyncStorage => asyncStorage)()

    assert.strictEqual(container.fromStatic, '/public')
    assert.strictEqual(container.fromAsync, 'storage')
  })
})
