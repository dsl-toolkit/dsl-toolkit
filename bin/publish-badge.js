#!/usr/bin/env node
//
// Publish the generated badges to the `gh-pages` branch, where GitHub Pages
// serves them so they can be hotlinked from the READMEs, npm and anywhere else.
//
// One badge per package plus the whole-project one, all written by
// `bin/update-coverage.js` into coverage/*.svg.
//
// The branch is rebuilt from scratch on every publish (orphan commit,
// force-pushed), so it stays exactly one commit deep no matter how often the
// numbers move. Nothing here touches the working tree.
//
// The one thing that must survive the rebuild is the mutation-score time
// series, mutation-history.json. It lives ONLY on this branch, so it is fetched
// first, merged with the runs `npm run test:mutation` recorded locally
// (reports/mutation/history.json), and written back. The mutation badges are
// drawn from the latest record of each package. If the branch exists but
// cannot be read, the publish stops: pushing then would erase the history.
//
// Auth: uses $GITHUB_TOKEN when set (via a throwaway askpass helper, so the
// token never reaches argv or a file); otherwise falls back to whatever
// credential helper git already has.
//
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const cp = require('child_process')
const { badge, color } = require('./lib/badge.js')
const history = require('./lib/mutation-history.js')

const projectRoot = path.join(__dirname, '../')
const coverageDir = path.join(projectRoot, 'coverage')
const pagesBranch = 'gh-pages'
const DRY_RUN = process.argv.includes('--dry-run')

const WHOLE_PROJECT = 'coverage.svg'

function git (args, opts = {}) {
  return cp.execFileSync('git', args, {
    cwd: opts.cwd,
    env: opts.env || process.env,
    encoding: 'utf8',
    stdio: opts.stdio || ['ignore', 'pipe', 'pipe']
  })
}

/** owner/repo from the origin remote, however it is spelled. */
function repoSlug () {
  const url = git(['remote', 'get-url', 'origin'], { cwd: projectRoot }).trim()
  const match = url.match(/github\.com[:/]([^/]+)\/(.+?)(?:\.git)?$/)
  if (!match) throw new Error(`cannot parse owner/repo from remote: ${url}`)
  return { owner: match[1], repo: match[2], url }
}

function identity () {
  const get = (key, fallback) => {
    try { return git(['config', '--get', key], { cwd: projectRoot }).trim() || fallback } catch (e) { return fallback }
  }
  return {
    name: get('user.name', 'dsl-toolkit badge'),
    email: get('user.email', 'badge@localhost')
  }
}

/** Every coverage/*.svg, whole-project first, then packages alphabetically. */
function badgeFiles () {
  const all = fs.readdirSync(coverageDir).filter((name) => name.endsWith('.svg')).sort()
  return [
    ...all.filter((name) => name === WHOLE_PROJECT),
    ...all.filter((name) => name !== WHOLE_PROJECT)
  ]
}

function labelFor (file) {
  return file === WHOLE_PROJECT ? 'whole project' : path.basename(file, '.svg')
}

const escapeHtml = (text) => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** The score over time as a small inline line chart, y axis fixed at 0-100. */
function trendSvg (records) {
  const width = 240
  const height = 48
  const pad = 4
  const x = (i) => records.length === 1
    ? width / 2
    : pad + (i * (width - 2 * pad)) / (records.length - 1)
  const y = (score) => pad + ((100 - score) * (height - 2 * pad)) / 100
  const points = records.map((r, i) => `${x(i).toFixed(1)},${y(r.score).toFixed(1)}`).join(' ')
  const last = records[records.length - 1]
  return `<svg class="trend" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" ` +
    `aria-label="mutation score over ${records.length} run(s), latest ${last.score.toFixed(1)}%">` +
    `<polyline fill="none" stroke="#2a78c2" stroke-width="2" points="${points}"/>` +
    `<circle cx="${x(records.length - 1).toFixed(1)}" cy="${y(last.score).toFixed(1)}" r="3" fill="#2a78c2"/></svg>`
}

function mutationHtml (series) {
  const groups = history.byPackage(series)
  if (!groups.size) return ''
  const sections = [...groups.entries()].map(([name, records]) => {
    const rows = records.slice().reverse().map((r) =>
      `  <tr><td>${escapeHtml(r.measured.replace('T', ' ').replace('Z', ''))}</td>` +
      `<td class="num">${r.score.toFixed(2)}%</td>` +
      `<td class="num">${r.killed}</td><td class="num">${r.timeout}</td>` +
      `<td class="num">${r.survived}</td><td class="num">${r.noCoverage}</td>` +
      `<td>${escapeHtml(r.version || '')}</td>` +
      `<td><code>${escapeHtml(r.commit || '')}${r.dirty ? '+' : ''}</code></td></tr>`
    ).join('\n')
    return `<h3>${escapeHtml(name)} <img src="${name}-mutation.svg" alt="${escapeHtml(name)} mutation score"></h3>
${trendSvg(records)}
<table>
  <tr><th>measured (UTC)</th><th>score</th><th>killed</th><th>timeout</th><th>survived</th><th>not covered</th><th>version</th><th>commit</th></tr>
${rows}
</table>`
  }).join('\n')
  return `<h2 id="mutation">Mutation score</h2>
<p>One row per <code>npm run test:mutation</code> run, newest first. A <code>+</code> after the commit
means the package had uncommitted source or test changes. Raw data: <a href="${history.PUBLISHED_NAME}">${history.PUBLISHED_NAME}</a>.</p>
${sections}
`
}

function indexHtml (owner, repo, files, series) {
  const rows = files.map((file) =>
    `  <tr><td>${labelFor(file)}</td>` +
    `<td><img src="${file}" alt="${labelFor(file)} coverage"></td>` +
    `<td><code>${file}</code></td></tr>`
  ).join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${owner}/${repo} — coverage and mutation score</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 3rem; color: #1a1917; }
  table { border-collapse: collapse; }
  td, th { padding: .3rem 1.2rem .3rem 0; text-align: left; }
  th { font-weight: 600; border-bottom: 1px solid #ccc; }
  td.num { font-variant-numeric: tabular-nums; }
  img { height: 20px; vertical-align: middle; }
  code { color: #555; }
  .trend { display: block; margin: .5rem 0; border-bottom: 1px solid #ccc; }
</style>
</head>
<body>
<h1>${owner}/${repo}</h1>
<h2>Coverage</h2>
<table>
${rows}
</table>
${mutationHtml(series)}<p><a href="https://github.com/${owner}/${repo}">Repository</a></p>
</body>
</html>
`
}

const files = fs.existsSync(coverageDir) ? badgeFiles() : []

if (!files.length) {
  console.error(`No badges in ${coverageDir}`)
  console.error('Run "npm run coverage" first, then re-run this.')
  process.exit(1)
}

const { owner, repo, url: pushUrl } = repoSlug()
const who = identity()

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsl-badge-'))
const fetchTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsl-badge-fetch-'))
let published = []

/**
 * The series currently on gh-pages. A branch that does not exist yet, or one
 * without the file, is an empty series; a branch that exists but cannot be
 * fetched is an error, because the force-push below would wipe what it holds.
 */
function fetchPublishedHistory (env) {
  const heads = git(['ls-remote', '--heads', pushUrl, pagesBranch], { cwd: projectRoot, env })
  if (!heads.trim()) return []
  git(['init', '--quiet'], { cwd: fetchTmp })
  git(['fetch', '--quiet', '--depth', '1', pushUrl, pagesBranch], { cwd: fetchTmp, env })
  const listed = git(['ls-tree', '--name-only', 'FETCH_HEAD'], { cwd: fetchTmp }).split('\n')
  if (!listed.includes(history.PUBLISHED_NAME)) return []
  return history.parse(git(['show', `FETCH_HEAD:${history.PUBLISHED_NAME}`], { cwd: fetchTmp }))
}

try {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  // An https remote needs credentials; an ssh remote uses the agent as-is.
  // The helper lives outside the directory that gets committed.
  if (process.env.GITHUB_TOKEN && /^https?:/i.test(pushUrl)) {
    const askpass = path.join(fetchTmp, 'askpass.sh')
    fs.writeFileSync(askpass,
      '#!/bin/sh\n' +
      'case "$1" in\n' +
      '  *Username*) echo x-access-token ;;\n' +
      "  *) printf '%s' \"$GITHUB_TOKEN\" ;;\n" +
      'esac\n', { encoding: 'utf8', mode: 0o700 })
    env.GIT_ASKPASS = askpass
  }

  const before = fetchPublishedHistory(env)
  const series = history.merge(before, history.readLocal())
  const added = series.length - before.length

  files.forEach((file) => {
    fs.copyFileSync(path.join(coverageDir, file), path.join(tmp, file))
  })

  const mutationFiles = []
  history.byPackage(series).forEach((records, name) => {
    const last = records[records.length - 1]
    const file = `${name}-mutation.svg`
    const desc = `${name} mutation score - ${last.killed} killed, ${last.timeout} timed out, ` +
      `${last.survived} survived, ${last.noCoverage} not covered, measured ${last.measured}.`
    fs.writeFileSync(path.join(tmp, file),
      badge('mutation score', `${last.score.toFixed(1)}%`, color(last.score), desc), { encoding: 'utf8' })
    mutationFiles.push(file)
  })
  if (series.length) {
    fs.writeFileSync(path.join(tmp, history.PUBLISHED_NAME), history.serialize(series), { encoding: 'utf8' })
  }
  published = [...files, ...mutationFiles]

  fs.writeFileSync(path.join(tmp, '.nojekyll'), '', { encoding: 'utf8' })
  fs.writeFileSync(path.join(tmp, 'index.html'), indexHtml(owner, repo, files, series), { encoding: 'utf8' })

  console.log(`mutation history: ${before.length} published record(s), ${added} new from this machine`)

  git(['init', '--quiet'], { cwd: tmp })
  git(['add', '--all'], { cwd: tmp })
  git(['-c', `user.name=${who.name}`, '-c', `user.email=${who.email}`,
    'commit', '--quiet', '-m', 'coverage and mutation badges'], { cwd: tmp })

  if (DRY_RUN) {
    console.log(`--- dry run: ${owner}/${repo}:${pagesBranch} would contain ---`)
    fs.readdirSync(tmp).filter((name) => name !== '.git').sort().forEach((name) => {
      const size = fs.statSync(path.join(tmp, name)).size
      console.log(`  ${name.padEnd(34)} ${String(size).padStart(7)} bytes`)
    })
    if (process.env.BADGE_DRY_RUN_KEEP) {
      fs.cpSync(tmp, process.env.BADGE_DRY_RUN_KEEP, { recursive: true, filter: (src) => !src.includes(`${path.sep}.git`) })
    }
  } else {
    git(['push', '--quiet', '--force', pushUrl, `HEAD:refs/heads/${pagesBranch}`],
      { cwd: tmp, env, stdio: ['ignore', 'inherit', 'inherit'] })
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.rmSync(fetchTmp, { recursive: true, force: true })
}

if (DRY_RUN) {
  console.log(`\n${published.length} badge(s) staged via ${pushUrl}, nothing pushed.`)
} else {
  console.log(`published ${published.length} badge(s) -> ${owner}/${repo}:${pagesBranch}`)
  published.forEach((file) => {
    console.log(`  ${path.basename(file, '.svg').padEnd(28)} https://${owner}.github.io/${repo}/${file}`)
  })
  console.log(`  ${'site'.padEnd(28)} https://${owner}.github.io/${repo}/`)
}
