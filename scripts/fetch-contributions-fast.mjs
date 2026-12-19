#!/usr/bin/env node
/**
 * Fast regeneration of src/data/contributions.json using aggregate APIs
 * (no per-repo scanning — uses Forgejo heatmap + GitHub GraphQL calendar).
 *
 *   GITHUB_TOKEN=... FORGEJO_TOKEN=... node scripts/fetch-contributions-fast.mjs
 */

import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const OUT = resolve(ROOT, 'src/data/contributions.json')

const GITHUB_LOGIN = process.env.GITHUB_LOGIN || 'nwalker85'
const FORGEJO_USER = process.env.FORGEJO_USER || 'nate'
const FORGEJO_API = process.env.FORGEJO_API_URL || 'https://forgejo.ravenhelm.dev/api/v1'
const WINDOW_DAYS = 365
const DAY_MS = 86_400_000

function isoFromUTC(ts) {
  return new Date(ts).toISOString().slice(0, 10)
}

async function json(url, init = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  if (res.status === 404 || res.status === 409) return null
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json()
}

function ghToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  throw new Error('No GitHub token: set GITHUB_TOKEN or run `gh auth login`.')
}

function fjToken() {
  if (process.env.FORGEJO_TOKEN) return process.env.FORGEJO_TOKEN
  throw new Error('No Forgejo token: set FORGEJO_TOKEN.')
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
  const body = await json('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${ghToken()}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'nwalker.cc-contributions',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables: { login: GITHUB_LOGIN, from, to } }),
  })
  if (body?.errors) throw new Error(`GitHub GraphQL: ${JSON.stringify(body.errors)}`)
  const days = new Map()
  for (const week of body.data.user.contributionsCollection.contributionCalendar.weeks) {
    for (const day of week.contributionDays) days.set(day.date, day.contributionCount)
  }
  return days
}

async function forgejoHeatmap() {
  const body = await json(
    `${FORGEJO_API}/users/${FORGEJO_USER}/heatmap?include_private=true`,
    { headers: { Authorization: `token ${fjToken()}` } },
  )
  if (!Array.isArray(body)) throw new Error('Forgejo heatmap returned no rows')
  const days = new Map()
  for (const row of body) {
    const date = isoFromUTC(row.timestamp * 1000)
    days.set(date, (days.get(date) || 0) + row.contributions)
  }
  return days
}

async function main() {
  const now = Date.now()
  const today = new Date(now)
  const toTs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const fromTs = toTs - (WINDOW_DAYS - 1) * DAY_MS
  const from = isoFromUTC(fromTs)
  const to = isoFromUTC(toTs)

  const [githubDays, forgejoDays] = await Promise.all([
    githubCalendar(`${from}T00:00:00Z`, `${isoFromUTC(toTs + DAY_MS)}T00:00:00Z`),
    forgejoHeatmap(),
  ])

  const days = {}
  const totals = { github: 0, forgejo: 0, combined: 0 }

  for (let ts = fromTs; ts <= toTs; ts += DAY_MS) {
    const date = isoFromUTC(ts)
    const g = githubDays.get(date) || 0
    const f = forgejoDays.get(date) || 0
    totals.github += g
    totals.forgejo += f
    totals.combined += g + f
    days[date] = [g, f]
  }

  // Count active days (any commits)
  const activeDays = Object.values(days).filter(([g, f]) => g > 0 || f > 0).length

  const snapshot = {
    generatedAt: new Date(now).toISOString(),
    window: { from, to },
    sources: { github: GITHUB_LOGIN, forgejo: FORGEJO_USER },
    totals,
    activeDays,
    calendarDays: WINDOW_DAYS,
    coverage: Math.round((activeDays / WINDOW_DAYS) * 100),
    days,
  }

  await writeFile(OUT, `${JSON.stringify(snapshot, null, 2)}\n`)
  console.log(
    `contributions: ${totals.combined.toLocaleString('en-US')} ` +
      `(github ${totals.github.toLocaleString('en-US')}, ` +
      `forgejo ${totals.forgejo.toLocaleString('en-US')}) ` +
      `${from}..${to} — ${activeDays}/${WINDOW_DAYS} active days → ${OUT}`,
  )
}

await main()
