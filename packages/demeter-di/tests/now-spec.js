const assert = require('assert')
const now = require('../src/lib/now.js')

describe('now', () => {
  it('reads the high resolution clock when there is one', () => {
    const before = performance.now()
    const value = now()
    const after = performance.now()

    assert(value >= before && value <= after)
  })

  it('falls back to Date.now() where performance is not a global', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance')
    Object.defineProperty(globalThis, 'performance', { value: undefined, configurable: true, writable: true })
    try {
      const before = Date.now()
      const value = now()
      const after = Date.now()

      assert(Number.isInteger(value))
      assert(value >= before && value <= after)
    } finally {
      Object.defineProperty(globalThis, 'performance', descriptor)
    }
  })
})
