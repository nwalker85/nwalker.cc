#!/usr/bin/env node
/**
 * Bakes per-repo commit counts for the Estate by Layer & Activity heatmap.
 *
 * Two sources, one snapshot:
 *   - GitHub: commits authored by GITHUB_LOGIN across owned/collab repos
 *   - Forgejo: commits authored by FORGEJO_USER across user repos
 *
 * Mirrored repos push the same commits to both forges, so both graphs count
 * them. This walks commits on each side for the window and drops every
 * Forgejo commit whose SHA GitHub already counted — per-repo totals stay
 * authoritative for non-commit activity too.
 *
 * Runs outside CI: it needs a GitHub token and a Forgejo PAT, and the result
 * is committed as src/data/repo-commit-counts.json so the static build stays
 * hermetic.
 *
 *   GITHUB_TOKEN=... FORGEJO_TOKEN=... node scripts/fetch-repo-commit-counts.mjs
 */

import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(HERE, '../src/data/repo-commit-counts.json')

const GITHUB_LOGIN = process.env.GITHUB_LOGIN || 'nwalker85'
const FORGEJO_USER = process.env.FORGEJO_USER || 'nate'
const FORGEJO_API = process.env.FORGEJO_API_URL || 'https://forgejo.ravenhelm.dev/api/v1'
const WINDOW_DAYS = 365
const DAY_MS = 86_400_000
const GH_PAGE = 100
const FJ_PAGE = 50
const REQUEST_TIMEOUT_MS = 60_000
const FANOUT = 6

function isoFromUTC(ts) {
  return new Date(ts).toISOString().slice(0, 10)
}

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms))
}

async function json(url, init, attempt = 1) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    if (res.status === 404 || res.status === 409) return { status: res.status, body: null }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    return { status: res.status, body: await res.json() }
  } catch (error) {
    if (attempt >= 3) throw error
    await sleep(500 * 2 ** attempt)
    return json(url, init, attempt + 1)
  }
}

async function mapLimit(items, limit, fn) {
  const queue = [...items]
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift()
      await fn(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker))
}

function ghToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim()
  } catch {
    throw new Error('No GitHub token: set GITHUB_TOKEN or run `gh auth login`.')
  }
}

const GH_HEADERS = () => ({
  Authorization: `bearer ${ghToken()}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'nwalker.cc-repo-commit-counts',
})

function fjAuth() {
  const user = process.env.FORGEJO_USER || 'nate'
  const pass = process.env.FORGEJO_PASSWORD
  if (!pass) throw new Error('No Forgejo password: set FORGEJO_PASSWORD.')
  return `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`
}

const FJ_HEADERS = () => ({ Authorization: fjAuth() })

async function githubRepos() {
  const repos = []
  for (let page = 1; ; page += 1) {
    const { body } = await json(
      `https://api.github.com/user/repos?per_page=${GH_PAGE}&affiliation=owner,collaborator,organization_member&page=${page}`,
      { headers: GH_HEADERS() },
    )
    if (!Array.isArray(body) || body.length === 0) break
    repos.push(...body.map((repo) => repo.full_name))
    if (body.length < GH_PAGE) break
  }
  return repos
}

async function githubCommitsByRepo(from, to) {
  const repos = await githubRepos()
  console.error(`github: scanning commits across ${repos.length} repos`)
  const counts = new Map() // full_name -> count
  const shaByRepo = new Map() // sha -> full_name
  let failed = 0

  await mapLimit(repos, 4, async (full) => {
    let repoCount = 0
    for (let page = 1; ; page += 1) {
      const url =
        `https://api.github.com/repos/${full}/commits?author=${encodeURIComponent(GITHUB_LOGIN)}` +
        `&since=${from}T00:00:00Z&until=${to}T23:59:59Z&per_page=${GH_PAGE}&page=${page}`
      let rows
      try {
        ;({ body: rows } = await json(url, { headers: GH_HEADERS() }))
      } catch {
        failed += 1
        return
      }
      if (!Array.isArray(rows) || rows.length === 0) break
      for (const commit of rows) {
        const sha = commit.sha
        const date = (commit.commit?.author?.date || commit.commit?.committer?.date || '').slice(0, 10)
        if (date >= from && date <= to) {
          repoCount += 1
          if (!shaByRepo.has(sha)) shaByRepo.set(sha, full)
        }
      }
      if (rows.length < GH_PAGE) break
    }
    counts.set(full, repoCount)
  })

  return { counts, shaByRepo, failed }
}

async function forgejoRepos() {
  const repos = []
  for (let page = 1; ; page += 1) {
    const { body } = await json(`${FORGEJO_API}/user/repos?limit=${FJ_PAGE}&page=${page}`, {
      headers: FJ_HEADERS(),
    })
    if (!Array.isArray(body) || body.length === 0) break
    repos.push(...body.map((repo) => repo.full_name))
    if (body.length < FJ_PAGE) break
  }
  return repos
}

async function forgejoCommitsByRepo(from, to, githubShaByRepo) {
  const repos = await forgejoRepos()
  console.error(`forgejo: scanning commits across ${repos.length} repos`)
  const counts = new Map() // full_name -> count
  let failed = 0

  await mapLimit(repos, 8, async (full) => {
    let repoCount = 0
    let hasAny = false
    // Cap at 3 pages per repo to avoid runaway on busy repos.
    // The since filter means page 1 empty = no activity in window.
    for (let page = 1; page <= 3; page++) {
      const url =
        `${FORGEJO_API}/repos/${full}/commits?since=${from}T00:00:00Z&until=${to}T23:59:59Z` +
        `&limit=${FJ_PAGE}&page=${page}`
      let rows
      try {
        ;({ body: rows } = await json(url, { headers: FJ_HEADERS() }))
      } catch {
        failed += 1
        return
      }
      if (!Array.isArray(rows) || rows.length === 0) break
      hasAny = true
      for (const commit of rows) {
        const sha = commit.sha
        if (githubShaByRepo.has(sha)) continue
        const login = commit.author?.login
        const email = commit.commit?.author?.email || ''
        if (login !== FORGEJO_USER && !email.includes(GITHUB_LOGIN)) continue
        const date = (commit.commit?.author?.date || commit.commit?.committer?.date || '').slice(0, 10)
        if (date >= from && date <= to) repoCount += 1
      }
      if (rows.length < FJ_PAGE) break
    }
    if (repoCount > 0) counts.set(full, repoCount)
  })

  return { counts, failed }
}

async function main() {
  const now = Date.now()
  const today = new Date(now)
  const toTs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const fromTs = toTs - (WINDOW_DAYS - 1) * DAY_MS
  const from = isoFromUTC(fromTs)
  const to = isoFromUTC(toTs)

  const { counts: ghCounts, shaByRepo: ghShaByRepo, failed: ghFailed } =
    await githubCommitsByRepo(from, to)

  let fjCounts = new Map()
  let fjFailed = 0
  let forgejoOk = false
  try {
    const result = await forgejoCommitsByRepo(from, to, ghShaByRepo)
    fjCounts = result.counts
    fjFailed = result.failed
    forgejoOk = true
  } catch (error) {
    console.error(`forgejo skipped: ${error.message}`)
  }

  // Merge counts: GitHub is authoritative; Forgejo adds non-mirrored commits.
  const merged = new Map()
  for (const [repo, count] of ghCounts) merged.set(repo, (merged.get(repo) || 0) + count)
  for (const [repo, count] of fjCounts) merged.set(repo, (merged.get(repo) || 0) + count)

  const totalCommits = [...merged.values()].reduce((a, b) => a + b, 0)
  const activeRepos = [...merged.entries()].filter(([, c]) => c > 0)

  const snapshot = {
    generatedAt: new Date(now).toISOString(),
    window: { from, to },
    sources: { github: GITHUB_LOGIN, forgejo: forgejoOk ? FORGEJO_USER : null },
    totalCommits,
    activeRepos: activeRepos.length,
    totalReposTracked: merged.size,
    dedupe: {
      method: 'commit-sha',
      githubCommitsScanned: ghShaByRepo.size,
      failedRepos: ghFailed + fjFailed,
    },
    repos: [...merged.entries()]
      .map(([full, count]) => ({ full, count }))
      .sort((a, b) => b.count - a.count || a.full.localeCompare(b.full)),
  }

  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`)
  console.log(
    `repo-commit-counts: ${totalCommits.toLocaleString('en-US')} commits across ` +
      `${activeRepos.length} active / ${merged.size} tracked repos ` +
      `${from}..${to} -> ${OUT.replace(`${resolve(HERE, '..')}/`, '')} ` +
      `(github failed ${ghFailed}, forgejo failed ${fjFailed})`,
  )
}

await main()
