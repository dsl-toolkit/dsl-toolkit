#!/usr/bin/env node
'use strict'

/*
 * Mutation testing for the packages listed in bin/stryker.conf.cjs.
 *
 *   npm run test:mutation                    every configured package
 *   npm run test:mutation -- demeter-di      just the named package(s)
 *
 * For each package: run StrykerJS, read its JSON report, and append the score
 * to the local time series in reports/mutation/history.json. The HTML report
 * with every surviving mutant lands in reports/mutation/<pkg>.html.
 *
 * Nothing is written to the source tree and nothing is pushed. The series
 * reaches the gh-pages branch, and the badges are redrawn from it, the next
 * time the badges are published: `npm run coverage:publish`, or a release.
 *
 * The score is the usual one: detected / valid, where detected is killed +
 * timeout and valid adds survived + not covered. Mutants that do not compile or
 * crash at load are left out.
 */

const cp = require('child_process')
const fs = require('fs')
const path = require('path')
const history = require('./lib/mutation-history.js')

const ROOT = path.join(__dirname, '..')
const CONFIG = path.join('bin', 'stryker.conf.cjs')
const STRYKER = path.join(ROOT, 'node_modules', '@stryker-mutator', 'core', 'bin', 'stryker.js')

const configured = require('./stryker.conf.cjs').packages

const requested = process.argv.slice(2).filter((arg) => !arg.startsWith('-'))
const unknown = requested.filter((name) => !configured.includes(name))
if (unknown.length) {
  console.error(`not configured for mutation testing: ${unknown.join(', ')}`)
  console.error(`configured: ${configured.join(', ')}`)
  process.exit(1)
}
const packages = requested.length ? requested : configured

function git (args) {
  const res = cp.spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' })
  return res.status === 0 ? res.stdout.trim() : ''
}

function summarize (name) {
  const report = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'reports', 'mutation', `${name}.json`), { encoding: 'utf8' }))
  const count = {}
  Object.values(report.files).forEach((file) => {
    file.mutants.forEach((mutant) => {
      count[mutant.status] = (count[mutant.status] || 0) + 1
    })
  })
  const killed = count.Killed || 0
  const timeout = count.Timeout || 0
  const survived = count.Survived || 0
  const noCoverage = count.NoCoverage || 0
  const valid = killed + timeout + survived + noCoverage
  if (!valid) throw new Error(`${name}: the report has no valid mutants`)
  return {
    score: Math.round(((killed + timeout) / valid) * 10000) / 100,
    killed,
    timeout,
    survived,
    noCoverage
  }
}

const commit = git(['rev-parse', '--short', 'HEAD'])
const before = history.byPackage(history.readLocal())
const fresh = []

packages.forEach((name) => {
  console.log(`\n===== mutation testing ${name} =====`)
  const res = cp.spawnSync(process.execPath, [STRYKER, 'run', CONFIG], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, MUTATION_PACKAGE: name }
  })
  if (res.error) throw res.error
  if (res.status !== 0) {
    console.error(`\nmutation run failed for ${name}; nothing was recorded`)
    process.exit(res.status || 1)
  }
  const version = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'packages', name, 'package.json'), { encoding: 'utf8' })).version
  fresh.push({
    package: name,
    version,
    measured: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    commit,
    // uncommitted source or tests mean the commit does not describe what was measured
    dirty: git(['status', '--porcelain', '--', `packages/${name}/src`, `packages/${name}/tests`]) !== '',
    ...summarize(name)
  })
})

history.writeLocal(history.merge(history.readLocal(), fresh))

console.log('\n===== mutation scores =====')
fresh.forEach((record) => {
  const earlier = before.get(record.package)
  const previous = earlier && earlier[earlier.length - 1]
  const delta = previous
    ? `  ${record.score >= previous.score ? '+' : ''}${(record.score - previous.score).toFixed(2)} since ${previous.measured.slice(0, 10)}`
    : ''
  console.log(`${record.package.padEnd(20)} ${record.score.toFixed(2)}%  ` +
    `(${record.killed} killed, ${record.timeout} timeout, ${record.survived} survived, ` +
    `${record.noCoverage} not covered)${delta}`)
})
console.log(`\nrecorded in ${path.relative(ROOT, history.localPath)}`)
console.log('publish the series and the badges with: npm run coverage:publish')
