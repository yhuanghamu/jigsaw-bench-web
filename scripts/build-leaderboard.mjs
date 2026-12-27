#!/usr/bin/env node
// Validate submissions/*.json and build leaderboard.json (zero external dependencies).
//
// Usage:
//   node scripts/build-leaderboard.mjs --check [--dir .]
//   node scripts/build-leaderboard.mjs --write [--dir .]

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

export const LEADERBOARD_REPO = 'yhuanghamu/jigsaw-bench-web'
export const LEADERBOARD_BRANCH = 'main'
export const OFFICIAL_PRESET_IDS = [
  'starry-night',
  'great-wave',
  'la-grande-jatte',
  'sunflowers',
  'the-kiss',
  'mona-lisa',
  'fighting-temeraire',
  'pearl-earring',
  'hay-wain',
  'moulin-de-la-galette'
]

const PRESET_SET = new Set(OFFICIAL_PRESET_IDS)
const GITHUB_USER_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/
const SHA256_RE = /^[a-f0-9]{64}$/
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/
const SAFE_FILENAME_RE = /^[a-z0-9][a-z0-9._-]{1,100}\.json$/
const SOURCES = new Set(['web_run', 'run_zip', 'cli_report', 'manual'])
const MAX_FILE_BYTES = 16 * 1024

function totalEdgesForGrid(rows, columns) {
  return rows * (columns - 1) + columns * (rows - 1)
}

function expectedScore(matchedEdges, totalEdges) {
  if (totalEdges <= 0) return 0
  return matchedEdges === totalEdges
    ? 100
    : Math.min(99.99, Math.round((matchedEdges / totalEdges) * 10000) / 100)
}

function round2(n) {
  return Math.round(n * 100) / 100
}

function round3(n) {
  return Math.round(n * 1000) / 1000
}

function cleanOptionalText(value, maxLen, field, errors) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') {
    errors.push(`${field} must be a string.`)
    return undefined
  }
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.length > maxLen) {
    errors.push(`${field} must be at most ${maxLen} characters.`)
    return undefined
  }
  return trimmed
}

function sanitizeHttpUrl(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 300) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined
    return parsed.toString()
  } catch {
    return undefined
  }
}

export function validateSubmissionObject(input, expectedCategory) {
  const errors = []
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['Submission must be a JSON object.'] }
  }
  const raw = input

  if (raw.version !== 1) errors.push('version must be 1.')

  const category = raw.category
  if (category !== 'agent' && category !== 'human') {
    errors.push('category must be "agent" or "human".')
  } else if (expectedCategory && category !== expectedCategory) {
    errors.push(`category must be "${expectedCategory}" for this folder.`)
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!name || name.length > 80) errors.push('name is required and must be 1–80 characters.')

  const model = cleanOptionalText(raw.model, 80, 'model', errors)
  const organization = cleanOptionalText(raw.organization, 80, 'organization', errors)
  const app_version = cleanOptionalText(raw.app_version, 32, 'app_version', errors)
  const notes = cleanOptionalText(raw.notes, 240, 'notes', errors)

  let github
  if (raw.github !== undefined && raw.github !== null && raw.github !== '') {
    if (typeof raw.github !== 'string') {
      errors.push('github must be a string.')
    } else {
      const cleaned = raw.github.trim().replace(/^@/, '')
      if (cleaned && !GITHUB_USER_RE.test(cleaned)) {
        errors.push('github must be a valid GitHub username.')
      } else if (cleaned) {
        github = cleaned
      }
    }
  }

  let url
  if (raw.url !== undefined && raw.url !== null && raw.url !== '') {
    const safe = sanitizeHttpUrl(raw.url)
    if (!safe) errors.push('url must be a valid http(s) URL (max 300 chars).')
    else url = safe
  }

  const preset = typeof raw.preset === 'string' ? raw.preset.trim() : ''
  if (!PRESET_SET.has(preset)) {
    errors.push(`preset must be one of: ${OFFICIAL_PRESET_IDS.join(', ')}.`)
  }

  const rows = Number(raw.rows)
  const columns = Number(raw.columns)
  const pieces = Number(raw.pieces)
  if (!Number.isInteger(rows) || rows < 1 || rows > 40) errors.push('rows must be an integer 1–40.')
  if (!Number.isInteger(columns) || columns < 1 || columns > 40)
    errors.push('columns must be an integer 1–40.')
  if (!Number.isInteger(pieces) || pieces < 2 || pieces !== rows * columns) {
    errors.push('pieces must equal rows × columns (at least 2).')
  }

  const seed = Number(raw.seed)
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    errors.push('seed must be an integer between 0 and 4294967295.')
  }

  const mode = raw.mode
  if (mode !== 'agent' && mode !== 'play') errors.push('mode must be "agent" or "play".')

  const expectedTotal =
    Number.isInteger(rows) && Number.isInteger(columns) && rows >= 1 && columns >= 1
      ? totalEdgesForGrid(rows, columns)
      : 0
  const total_edges = Number(raw.total_edges)
  if (!Number.isInteger(total_edges) || total_edges !== expectedTotal || total_edges < 1) {
    errors.push(`total_edges must equal ${expectedTotal} for ${rows}×${columns}.`)
  }

  const matched_edges = Number(raw.matched_edges)
  if (!Number.isInteger(matched_edges) || matched_edges < 0 || matched_edges > total_edges) {
    errors.push(`matched_edges must be an integer between 0 and ${total_edges}.`)
  }

  const score = Number(raw.score)
  const computedScore = expectedScore(matched_edges, total_edges)
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    errors.push('score must be a number between 0 and 100.')
  } else if (expectedTotal > 0 && Math.abs(score - computedScore) > 0.02) {
    errors.push(`score (${score}) does not match matched_edges/total_edges (expected ${computedScore}).`)
  }

  if (typeof raw.success !== 'boolean') {
    errors.push('success must be a boolean.')
  } else if (expectedTotal > 0 && raw.success !== (matched_edges === total_edges)) {
    errors.push('success must match whether matched_edges equals total_edges.')
  }

  const elapsed = Number(raw.elapsed_seconds)
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > 86400 * 7) {
    errors.push('elapsed_seconds must be a finite number between 0 and 604800.')
  }

  const actions = Number(raw.actions)
  if (!Number.isInteger(actions) || actions < 0 || actions > 1_000_000) {
    errors.push('actions must be a non-negative integer.')
  }

  let placement_rmse_cells
  if (raw.placement_rmse_cells !== undefined && raw.placement_rmse_cells !== null && raw.placement_rmse_cells !== '') {
    const rmse = Number(raw.placement_rmse_cells)
    if (!Number.isFinite(rmse) || rmse < 0 || rmse > 1000) {
      errors.push('placement_rmse_cells must be a non-negative number.')
    } else {
      placement_rmse_cells = round3(rmse)
    }
  }

  let run_sha256
  if (raw.run_sha256 !== undefined && raw.run_sha256 !== null && raw.run_sha256 !== '') {
    if (typeof raw.run_sha256 !== 'string' || !SHA256_RE.test(raw.run_sha256.trim().toLowerCase())) {
      errors.push('run_sha256 must be a 64-character hex SHA-256 string.')
    } else {
      run_sha256 = raw.run_sha256.trim().toLowerCase()
    }
  }

  let image_sha256
  if (raw.image_sha256 !== undefined && raw.image_sha256 !== null && raw.image_sha256 !== '') {
    if (typeof raw.image_sha256 !== 'string' || !SHA256_RE.test(raw.image_sha256.trim().toLowerCase())) {
      errors.push('image_sha256 must be a 64-character hex SHA-256 string.')
    } else {
      image_sha256 = raw.image_sha256.trim().toLowerCase()
    }
  }

  const source = raw.source
  if (!SOURCES.has(source)) {
    errors.push('source must be one of: web_run, run_zip, cli_report, manual.')
  }

  const submitted_at = typeof raw.submitted_at === 'string' ? raw.submitted_at.trim() : ''
  if (!ISO_DATE_RE.test(submitted_at) || Number.isNaN(Date.parse(submitted_at))) {
    errors.push('submitted_at must be a valid YYYY-MM-DD or ISO-8601 UTC date string.')
  }

  if (errors.length) return { ok: false, errors }

  return {
    ok: true,
    value: {
      version: 1,
      category,
      name,
      ...(model ? { model } : {}),
      ...(organization ? { organization } : {}),
      ...(github ? { github } : {}),
      ...(url ? { url } : {}),
      preset,
      rows,
      columns,
      pieces,
      seed,
      mode,
      score: round2(score),
      success: raw.success,
      matched_edges,
      total_edges,
      elapsed_seconds: round2(elapsed),
      actions,
      ...(placement_rmse_cells !== undefined ? { placement_rmse_cells } : {}),
      ...(run_sha256 ? { run_sha256 } : {}),
      ...(image_sha256 ? { image_sha256 } : {}),
      source,
      submitted_at,
      ...(app_version ? { app_version } : {}),
      ...(notes ? { notes } : {}),
      ...(raw.verified === true ? { verified: true } : {})
    }
  }
}

export function collectLeaderboard(rootDir) {
  const root = resolve(rootDir)
  const folders = [
    { dir: join(root, 'submissions', 'agents'), category: 'agent', prefix: 'agents' },
    { dir: join(root, 'submissions', 'humans'), category: 'human', prefix: 'humans' }
  ]
  const entries = []
  const errors = []

  for (const { dir, category, prefix } of folders) {
    if (!existsSync(dir)) continue
    const names = readdirSync(dir)
      .filter((n) => n !== '.gitkeep' && n !== '.DS_Store')
      .sort()
    for (const filename of names) {
      const fullPath = join(dir, filename)
      const relPath = relative(root, fullPath).split('\\').join('/')
      if (!SAFE_FILENAME_RE.test(filename)) {
        errors.push(`${relPath}: filename must be lowercase alphanumeric/hyphen and end with .json.`)
        continue
      }
      const st = statSync(fullPath)
      if (!st.isFile() || st.size > MAX_FILE_BYTES) {
        errors.push(`${relPath}: must be a regular file <= ${MAX_FILE_BYTES} bytes.`)
        continue
      }
      let parsed
      try {
        parsed = JSON.parse(readFileSync(fullPath, 'utf8'))
      } catch (e) {
        errors.push(`${relPath}: invalid JSON (${e.message}).`)
        continue
      }
      const res = validateSubmissionObject(parsed, category)
      if (!res.ok) {
        for (const err of res.errors) errors.push(`${relPath}: ${err}`)
        continue
      }
      entries.push({
        id: `${prefix}/${filename.replace(/\.json$/, '')}`,
        file: relPath,
        ...res.value
      })
    }
  }

  entries.sort(
    (a, b) =>
      a.category.localeCompare(b.category) ||
      b.score - a.score ||
      b.pieces - a.pieces ||
      a.elapsed_seconds - b.elapsed_seconds ||
      a.actions - b.actions ||
      a.id.localeCompare(b.id)
  )

  return { entries, errors }
}

export function buildLeaderboard(rootDir, { write = false, now } = {}) {
  const root = resolve(rootDir)
  const { entries, errors } = collectLeaderboard(root)
  if (errors.length) {
    return { ok: false, errors, entries }
  }
  const outPath = join(root, 'leaderboard.json')
  let updated_at = now ?? new Date().toISOString()
  if (existsSync(outPath) && !now) {
    try {
      const prev = JSON.parse(readFileSync(outPath, 'utf8'))
      if (JSON.stringify(prev.entries) === JSON.stringify(entries) && typeof prev.updated_at === 'string') {
        updated_at = prev.updated_at
      }
    } catch {
      /* regenerate */
    }
  }
  const data = {
    version: 1,
    updated_at,
    repo: LEADERBOARD_REPO,
    branch: LEADERBOARD_BRANCH,
    entries
  }
  if (write) {
    writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n')
  }
  return { ok: true, errors: [], entries, data, outPath }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)
if (isMain) {
  const args = process.argv.slice(2)
  const write = args.includes('--write')
  const check = args.includes('--check') || !write
  const dirIdx = args.indexOf('--dir')
  const dir = dirIdx >= 0 && args[dirIdx + 1] ? args[dirIdx + 1] : '.'
  const result = buildLeaderboard(dir, { write })
  if (!result.ok) {
    console.error('Leaderboard validation failed:')
    for (const err of result.errors) console.error('  - ' + err)
    process.exit(1)
  }
  const agentCount = result.entries.filter((e) => e.category === 'agent').length
  const humanCount = result.entries.filter((e) => e.category === 'human').length
  console.log(
    `${write ? 'Built' : 'Validated'} leaderboard (${result.entries.length} total: ${agentCount} agents, ${humanCount} humans).`
  )
  if (check && !write) process.exit(0)
}
