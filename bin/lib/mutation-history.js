'use strict'

/*
 * The mutation-score time series.
 *
 * Nothing about it is committed to the source branch. `npm run test:mutation`
 * appends each run to reports/mutation/history.json (gitignored); the next
 * `npm run coverage:publish` (or release) merges those runs into
 * mutation-history.json on the gh-pages branch, next to the badges.
 *
 * One record per package per run:
 *   { package, version, measured, commit, dirty,
 *     score, killed, timeout, survived, noCoverage }
 */

const fs = require('fs')
const path = require('path')

const PUBLISHED_NAME = 'mutation-history.json'
const localPath = path.join(__dirname, '..', '..', 'reports', 'mutation', 'history.json')

function parse (text) {
  if (!text || !text.trim()) return []
  const data = JSON.parse(text)
  if (!Array.isArray(data)) throw new Error('the mutation history is not an array')
  return data
}

function readLocal () {
  return fs.existsSync(localPath) ? parse(fs.readFileSync(localPath, { encoding: 'utf8' })) : []
}

function writeLocal (records) {
  fs.mkdirSync(path.dirname(localPath), { recursive: true })
  fs.writeFileSync(localPath, serialize(records), { encoding: 'utf8' })
}

/** Union of several series, one record per package per timestamp, oldest first. */
function merge (...series) {
  const byKey = new Map()
  series.forEach((records) => {
    records.forEach((record) => {
      byKey.set(`${record.package}\n${record.measured}`, record)
    })
  })
  return [...byKey.values()].sort((a, b) =>
    a.measured < b.measured ? -1 : a.measured > b.measured ? 1 : a.package.localeCompare(b.package))
}

/** Records grouped per package, each group oldest first. */
function byPackage (records) {
  const groups = new Map()
  merge(records).forEach((record) => {
    if (!groups.has(record.package)) groups.set(record.package, [])
    groups.get(record.package).push(record)
  })
  return new Map([...groups.entries()].sort((a, b) => a[0].localeCompare(b[0])))
}

function serialize (records) {
  return '[\n' + records.map((record) => '  ' + JSON.stringify(record)).join(',\n') + '\n]\n'
}

module.exports = { PUBLISHED_NAME, localPath, parse, readLocal, writeLocal, merge, byPackage, serialize }
