'use strict'

/*
 * Shared StrykerJS config for the mutation-tested packages. bin/mutation.js
 * runs Stryker once per package and names the package in MUTATION_PACKAGE.
 *
 * Stryker runs from the REPO ROOT, not from the package directory, on purpose:
 * each package carries a .babelrc with a Babel 7 plugin for its ESM build, and
 * Stryker's instrumenter (Babel 8) would load it and die. Babel only honours a
 * .babelrc that belongs to the root package, so running from the repo root
 * keeps the build config out of the mutation run without touching the build.
 *
 * Mocha is driven directly: each package's `test-common` script starts with a
 * `clean` that wipes dist/, which has no place in a mutation run.
 */

const SPECS = {
  'demeter-di': 'tests/**/*-spec.js',
  'dsl-framework': 'tests/tests/**/*-spec.js'
}

const name = process.env.MUTATION_PACKAGE

// bin/mutation.js requires this file only for the package list, before it has
// picked a package; Stryker itself always gets one.
if (!SPECS[name]) {
  if (name !== undefined) {
    throw new Error(`no mutation config for "${name}" -- run this through bin/mutation.js`)
  }
  module.exports = { packages: Object.keys(SPECS) }
  return
}

const others = require('fs').readdirSync(require('path').join(__dirname, '../packages'))
  .filter((pkg) => pkg !== name)
  .map((pkg) => `/packages/${pkg}`)

module.exports = {
  testRunner: 'mocha',
  mochaOptions: { spec: [`packages/${name}/${SPECS[name]}`] },
  mutate: [`packages/${name}/src/**/*.js`],
  // the sandbox only needs the package under test; a dependency on a sibling
  // package resolves through node_modules to the real, unmutated source
  ignorePatterns: [...others, '/coverage', '/reports', 'dist', 'tmp', '.nyc_output'],
  coverageAnalysis: 'perTest',
  reporters: ['clear-text', 'progress', 'json', 'html'],
  jsonReporter: { fileName: `reports/mutation/${name}.json` },
  htmlReporter: { fileName: `reports/mutation/${name}.html` },
  clearTextReporter: { logTests: false },
  tempDirName: '.stryker-tmp',
  cleanTempDir: true,
  thresholds: { high: 80, low: 60, break: null }
}

module.exports.packages = Object.keys(SPECS)
