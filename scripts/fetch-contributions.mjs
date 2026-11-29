#!/usr/bin/env node
/**
 * Bakes the /shipped contribution calendar.
 *
 * Two sources, one snapshot:
 *   - GitHub  contributionCalendar (commits, PRs, issues, reviews) for GITHUB_LOGIN
 *   - Forgejo heatmap (commits) for FORGEJO_USER, private repos included
 *
 * Mirrored repos push the same commits to both forges, so both graphs count
 * them. This walks the commits on each side for the window and drops every
 * Forgejo day that carries a SHA GitHub already counted — the calendar total
 * stays authoritative for non-commit activity (PRs, issues, reviews).
 *
 * Runs outside CI: it needs a GitHub token and a Forgejo PAT, and the result is
 * committed as src/data/contributions.json so the static build stays hermetic.
 *
 *   GITHUB_TOKEN=... FORGEJO_TOKEN=... pnpm contributions:fetch
 */

import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(HERE, '../src/data/contributions.json')

const GITHUB_LOGIN = process.env.GITHUB_LOGIN || 'nwalker85'
const FORGEJO_USER = process.env.FORGEJO_USER || 'nate'
const FORGEJO_API = process.env.FORGEJO_API_URL || 'https://forgejo.ravenhelm.dev/api/v1'
const WINDOW_DAYS = 365
const DAY_MS = 86_400_000
const GH_PAGE = 100
const FJ_PAGE = 50
const REQUEST_TIMEOUT_MS = 30_000
const FANOUT = 6

const authQuery = encodeURIComponent(FORGEJO_USER)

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
  let done = 0
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift()
      await fn(item)
      done += 1
      if (done % 20 === 0) console.error(`  scanned ${done}/${items.length}`)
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
  'User-Agent': 'nwalker.cc-contributions',
})

function fjToken() {
  const token = process.env.FORGEJO_TOKEN
  if (!token) throw new Error('No Forgejo token: set FORGEJO_TOKEN (1Password: Forgejo PAT).')
  return token
}

const FJ_HEADERS = () => ({ Authorization: `token ${fjToken()}` })

async function githubCalendar(from, to) {
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){
    user(login:$login){
      contributionsCollection(from:$from,to:$to){
        contributionCalendar{
          totalContributions
          weeks{ contributionDays{ date contributionCount } }
        }
      }
    }
  }`

  const { body } = await json('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...GH_HEADERS(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: GITHUB_LOGIN, from, to } }),
  })
  if (body.errors) throw new Error(`GitHub GraphQL: ${JSON.stringify(body.errors)}`)

  const calendar = body.data.user.contributionsCollection.contributionCalendar
  const days = new Map()
  for (const week of calendar.weeks) {
    for (const day of week.contributionDays) days.set(day.date, day.contributionCount)
  }
  return days
}

async function forgejoHeatmap() {
  const { body } = await json(
    `${FORGEJO_API}/users/${authQuery}/heatmap?include_private=true`,
    { headers: FJ_HEADERS() },
  )
  if (!Array.isArray(body)) throw new Error('Forgejo heatmap returned no rows')

  // The heatmap is bucketed in server-local time; fold onto UTC days so the
  // two sources share a calendar.
  const days = new Map()
  for (const row of body) {
    const date = isoFromUTC(row.timestamp * 1000)
    days.set(date, (days.get(date) || 0) + row.contributions)
  }
  return days
}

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

async function githubCommits(from, to) {
  const index = new Map()
  const repos = await githubRepos()
  console.error(`github: scanning commits across ${repos.length} repos`)
  let failed = 0

  await mapLimit(repos, 4, async (full) => {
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
      if (!Array.isArray(rows) || rows.length === 0) return
      for (const commit of rows) {
        const date = (commit.commit?.author?.date || commit.commit?.committer?.date || '').slice(0, 10)
        if (date) index.set(commit.sha, date)
      }
      if (rows.length < GH_PAGE) return
    }
  })

  return { index, failed }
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

async function forgejoCommits(from, to) {
  const index = new Map()
  const repos = await forgejoRepos()
  console.error(`forgejo: scanning commits across ${repos.length} repos`)
  let failed = 0

  await mapLimit(repos, FANOUT, async (full) => {
    for (let page = 1; ; page += 1) {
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
      if (!Array.isArray(rows) || rows.length === 0) return
      for (const commit of rows) {
        const login = commit.author?.login
        const email = commit.commit?.author?.email || ''
        if (login !== FORGEJO_USER && !email.includes(GITHUB_LOGIN)) continue
        const date = (commit.commit?.author?.date || commit.commit?.committer?.date || '').slice(0, 10)
        if (date) index.set(commit.sha, date)
      }
      if (rows.length < FJ_PAGE) return
    }
  })

  return { index, failed }
}

async function main() {
  const now = Date.now()
  const today = new Date(now)
  const toTs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const fromTs = toTs - (WINDOW_DAYS - 1) * DAY_MS
  const from = isoFromUTC(fromTs)
  const to = isoFromUTC(toTs)

  const [github, forgejo, forgejoIndex, githubIndex] = await Promise.all([
    githubCalendar(`${from}T00:00:00Z`, `${isoFromUTC(toTs + DAY_MS)}T00:00:00Z`),
    forgejoHeatmap(),
    forgejoCommits(from, to),
    githubCommits(from, to),
  ])

  // A Forgejo commit whose SHA is already on the GitHub calendar was counted
  // twice; drop it from the Forgejo side, where the mirror lives.
  const mirroredByDay = new Map()
  let mirrored = 0
  for (const [sha, date] of forgejoIndex.index) {
    if (!githubIndex.index.has(sha)) continue
    mirrored += 1
    mirroredByDay.set(date, (mirroredByDay.get(date) || 0) + 1)
  }

  // A mirrored commit can only be dropped from a day the Forgejo heatmap
  // actually counted: days before its coverage (and days the bucket clamps to
  // zero) carry no double count to remove. Track that so the arithmetic in the
  // snapshot is checkable instead of a silent clamp.
  let blocked = 0
  let daysOutsideCalendar = 0
  for (const [date, count] of mirroredByDay) {
    const base = forgejo.get(date) || 0
    if (base === 0) {
      daysOutsideCalendar += 1
      blocked += count
      continue
    }
    if (count > base) blocked += count - base
  }

  const days = {}
  const totals = { github: 0, forgejo: 0, combined: 0 }

  for (let ts = fromTs; ts <= toTs; ts += DAY_MS) {
    const date = isoFromUTC(ts)
    const g = github.get(date) || 0
    const f = Math.max(0, (forgejo.get(date) || 0) - (mirroredByDay.get(date) || 0))
    totals.github += g
    totals.forgejo += f
    totals.combined += g + f
    days[date] = [g, f]
  }

  const snapshot = {
    generatedAt: new Date(now).toISOString(),
    window: { from, to },
    sources: { github: GITHUB_LOGIN, forgejo: FORGEJO_USER },
    totals,
    dedupe: {
      method: 'commit-sha',
      mirroredCommits: mirrored,
      droppedSubtractions: mirrored - blocked,
      blockedSubtractions: blocked,
      mirroredDaysOutsideCalendar: daysOutsideCalendar,
      githubCommitsScanned: githubIndex.index.size,
      forgejoCommitsScanned: forgejoIndex.index.size,
      failedRepos: githubIndex.failed + forgejoIndex.failed,
    },
    days,
  }

  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`)
  console.error(
    `dedupe: ${mirrored} mirrored commits found, ${mirrored - blocked} subtracted ` +
      `(${blocked} outside the Forgejo heatmap, ${daysOutsideCalendar} such days; ` +
      `scanned github ${githubIndex.index.size}, forgejo ${forgejoIndex.index.size}, ` +
      `failed repos ${snapshot.dedupe.failedRepos})`,
  )
  console.log(
    `contributions: ${totals.combined.toLocaleString('en-US')} ` +
      `(github ${totals.github.toLocaleString('en-US')}, ` +
      `forgejo ${totals.forgejo.toLocaleString('en-US')}) ` +
      `${from}..${to} -> ${OUT.replace(`${resolve(HERE, '..')}/`, '')}`,
  )
}

await main()
