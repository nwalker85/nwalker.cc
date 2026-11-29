#!/usr/bin/env node
/**
 * Bakes the /shipped contribution calendar.
 *
 * Two sources, one snapshot:
 *   - GitHub  contributionCalendar (commits, PRs, issues, reviews) for GITHUB_LOGIN
 *   - Forgejo heatmap (commits) for FORGEJO_USER, private repos included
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

const login = encodeURIComponent(FORGEJO_USER)

function isoFromUTC(ts) {
  return new Date(ts).toISOString().slice(0, 10)
}

function ghToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim()
  } catch {
    throw new Error('No GitHub token: set GITHUB_TOKEN or run `gh auth login`.')
  }
}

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

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${ghToken()}`,
      'Content-Type': 'application/json',
      'User-Agent': 'nwalker.cc-contributions',
    },
    body: JSON.stringify({ query, variables: { login: GITHUB_LOGIN, from, to } }),
  })

  if (!res.ok) throw new Error(`GitHub GraphQL ${res.status}: ${await res.text()}`)
  const body = await res.json()
  if (body.errors) throw new Error(`GitHub GraphQL: ${JSON.stringify(body.errors)}`)

  const calendar = body.data.user.contributionsCollection.contributionCalendar
  const days = new Map()
  for (const week of calendar.weeks) {
    for (const day of week.contributionDays) days.set(day.date, day.contributionCount)
  }
  return days
}

async function forgejoHeatmap() {
  const token = process.env.FORGEJO_TOKEN
  if (!token) throw new Error('No Forgejo token: set FORGEJO_TOKEN (1Password: Forgejo PAT).')

  const res = await fetch(`${FORGEJO_API}/users/${login}/heatmap?include_private=true`, {
    headers: { Authorization: `token ${token}` },
  })
  if (!res.ok) throw new Error(`Forgejo heatmap ${res.status}: ${await res.text()}`)

  // The heatmap is bucketed in server-local time; fold onto UTC days so the
  // two sources share a calendar.
  const rows = await res.json()
  const days = new Map()
  for (const row of rows) {
    const date = isoFromUTC(row.timestamp * 1000)
    days.set(date, (days.get(date) || 0) + row.contributions)
  }
  return days
}

async function main() {
  const now = Date.now()
  const toTs = Date.UTC(
    new Date(now).getUTCFullYear(),
    new Date(now).getUTCMonth(),
    new Date(now).getUTCDate(),
  )
  const fromTs = toTs - (WINDOW_DAYS - 1) * DAY_MS
  const from = isoFromUTC(fromTs)
  const to = isoFromUTC(toTs)

  const [github, forgejo] = await Promise.all([
    githubCalendar(`${from}T00:00:00Z`, `${isoFromUTC(toTs + DAY_MS)}T00:00:00Z`),
    forgejoHeatmap(),
  ])

  const days = {}
  const totals = { github: 0, forgejo: 0, combined: 0 }

  for (let ts = fromTs; ts <= toTs; ts += DAY_MS) {
    const date = isoFromUTC(ts)
    const g = github.get(date) || 0
    const f = forgejo.get(date) || 0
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
    days,
  }

  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`)
  console.log(
    `contributions: ${totals.combined.toLocaleString('en-US')} ` +
      `(github ${totals.github.toLocaleString('en-US')}, ` +
      `forgejo ${totals.forgejo.toLocaleString('en-US')}) ` +
      `${from}..${to} -> ${OUT.replace(`${resolve(HERE, '..')}/`, '')}`,
  )
}

await main()
