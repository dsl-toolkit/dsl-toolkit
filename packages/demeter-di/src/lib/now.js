// A millisecond clock with sub-millisecond resolution where the platform has
// one. `performance` is a global in browsers and in Node 16+; older Node falls
// back to whole milliseconds.
module.exports = () => typeof performance !== 'undefined' ? performance.now() : Date.now()
