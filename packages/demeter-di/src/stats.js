const round = (ms) => Math.round(ms * 1000) / 1000

const isThenable = (value) => value !== null && value !== undefined && typeof value.then === 'function'

const now = require('./lib/now.js')

/**
 * The container's own statistics, kept by an ordinary observer.
 *
 * `observer` is registered like any `.observe()` listener; `snapshot` builds
 * the object that `container._stats` returns.
 */
module.exports = () => {
  const services = {}

  const entryFor = (record) => {
    if (!services[record.name]) {
      services[record.name] = { kind: record.kind, resolutions: 0, cacheHits: 0, ms: 0, requestedBy: [] }
    }
    return services[record.name]
  }

  const observer = (record) => {
    const entry = entryFor(record)
    entry.resolutions++
    if (record.requestedBy !== null && !entry.requestedBy.includes(record.requestedBy)) {
      entry.requestedBy.push(record.requestedBy)
    }
    if (record.cached) {
      entry.cacheHits++
      return
    }
    entry.ms += record.duration
    if (isThenable(record.value)) {
      // An async service is only done when its promise settles. Both branches
      // are handled, so watching a rejection never reports it as unhandled.
      const started = now()
      const settled = () => { entry.ms += now() - started }
      record.value.then(settled, settled)
    }
  }

  const snapshot = (allKeys) => {
    const totals = { resolutions: 0, cacheHits: 0, firstRunMs: 0, savedMs: 0 }
    const report = {}
    Object.keys(services).forEach((name) => {
      const entry = services[name]
      const line = { kind: entry.kind, resolutions: entry.resolutions }
      totals.resolutions += entry.resolutions
      if (entry.kind === 'compose') {
        line.cacheHits = entry.cacheHits
        line.firstRunMs = round(entry.ms)
        line.savedMs = round(entry.ms * entry.cacheHits)
        totals.cacheHits += line.cacheHits
        totals.firstRunMs = round(totals.firstRunMs + line.firstRunMs)
        totals.savedMs = round(totals.savedMs + line.savedMs)
      }
      if (entry.kind === 'create') {
        line.totalMs = round(entry.ms)
      }
      line.requestedBy = entry.requestedBy.slice()
      report[name] = line
    })
    return {
      totals,
      services: report,
      unused: allKeys.filter((key) => !services[key])
    }
  }

  return { observer, snapshot }
}
