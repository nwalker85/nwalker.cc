import type { ShipItem } from './ShippedClient'
import repoInventoryJson from '@/data/repos.json'

export type VolumeBucket = {
  key: string
  label: string
  count: number
}

/**
 * Industry baselines for contextualizing shipped metrics.
 * Sources: DORA 2023/2024 State of DevOps, SP Benchmarks, public engineering blogs.
 */
export const BASELINES = {
  // Individual IC baselines (senior)
  ic: {
    commitsPerYear: { value: 75, unit: 'commits/year', source: 'SP Research / GitHub public profiles median for senior ICs' },
    prsPerYear: { value: 30, unit: 'PRs/year', source: 'SP Research / industry surveys' },
    featuresPerYear: { value: 8, unit: 'features/year', source: 'DORA "high performer" individual contribution proxy' },
    linesOfCodePerYear: { value: 15000, unit: 'LOC/year', source: 'Industry average for productive senior IC' },
  },

  // Team baselines (5-person team)
  team5: {
    commitsPerYear: { value: 375, unit: 'commits/year', source: '5 × senior IC baseline' },
    prsPerYear: { value: 150, unit: 'PRs/year', source: '5 × senior IC baseline' },
    featuresPerYear: { value: 40, unit: 'features/year', source: '8 features/IC × 5' },
    deploysPerYear: { value: 260, unit: 'deploys/year', source: 'Daily deploys = 260/year (DORA high)' },
    storyPointsPerYear: { value: 1200, unit: 'pts/year', source: '30 pts/sprint × 24 sprints × 5 people (adjusted)' },
  },

  // Team baselines (10-person team)
  team10: {
    commitsPerYear: { value: 750, unit: 'commits/year', source: '10 × senior IC baseline' },
    prsPerYear: { value: 300, unit: 'PRs/year', source: '10 × senior IC baseline' },
    featuresPerYear: { value: 80, unit: 'features/year', source: '8 features/IC × 10' },
    deploysPerYear: { value: 520, unit: 'deploys/year', source: '2× daily = 520/year (DORA elite)' },
    storyPointsPerYear: { value: 2400, unit: 'pts/year', source: '10 × team5 baseline' },
  },

  // Team baselines (20-person team)
  team20: {
    commitsPerYear: { value: 1500, unit: 'commits/year', source: '20 × senior IC baseline' },
    prsPerYear: { value: 600, unit: 'PRs/year', source: '20 × senior IC baseline' },
    featuresPerYear: { value: 160, unit: 'features/year', source: '8 features/IC × 20' },
    deploysPerYear: { value: 1040, unit: 'deploys/year', source: '4× daily = 1040/year (DORA elite org)' },
    storyPointsPerYear: { value: 4800, unit: 'pts/year', source: '20 × team5 baseline' },
  },

  // Elite org baselines (public data)
  elite: {
    netflix: { deploysPerDay: 4000, services: 1000, year: 2018, source: 'Netflix Tech Blog' },
    google: { commitsPerYear: 40000000, linesOfCode: 2000000000, year: 2015, source: 'Google "Why Google Stores Billions of Lines of Code in a Single Repository" (CACM 2016)' },
    meta: { deploysPerDay: 1000, year: 2019, source: 'Facebook Engineering "Moving Fast with High Quality"' },
    shopify: { deploysPerDay: 100, year: 2021, source: 'Shopify Engineering Blog' },
    etsy: { deploysPerDay: 50, year: 2017, source: 'Etsy "Deploying at Etsy" (continuous delivery pioneer)' },
  },

  // DORA tier definitions
  dora: {
    elite: { deployFreq: 'on-demand', leadTime: '< 1 hour', changeFailRate: '< 5%', restoreTime: '< 1 hour' },
    high: { deployFreq: 'weekly', leadTime: '< 1 week', changeFailRate: '< 15%', restoreTime: '< 1 day' },
    medium: { deployFreq: 'monthly', leadTime: '< 1 month', changeFailRate: '15-30%', restoreTime: '< 1 week' },
    low: { deployFreq: '< monthly', leadTime: '> 1 month', changeFailRate: '> 30%', restoreTime: '> 1 week' },
  },
} as const

export type BaselineComparison = {
  label: string
  ratio: string
  baselineValue: number
  baselineUnit: string
  source: string
}

/**
 * Compute ratio of our value to baseline, formatted as "~X× baseline"
 */
export function computeRatio(ourValue: number, baselineValue: number): string {
  if (baselineValue === 0) return 'N/A'
  const ratio = ourValue / baselineValue
  if (ratio >= 100) return `~${Math.round(ratio)}×`
  if (ratio >= 10) return `~${ratio.toFixed(1)}×`
  return `~${ratio.toFixed(2)}×`
}

/**
 * Format a number with commas
 */
export function formatNumber(n: number): string {
  return n.toLocaleString()
}

/**
 * Get baseline comparisons for a metric value and type
 */
export function getComparisons(
  ourValue: number,
  type: 'commits' | 'prs' | 'features' | 'deploys' | 'engines' | 'days'
): BaselineComparison[] {
  const results: BaselineComparison[] = []

  switch (type) {
    case 'commits':
    case 'prs': {
      const key = type === 'commits' ? 'commitsPerYear' : 'prsPerYear'
      results.push({
        label: 'Senior IC',
        ratio: computeRatio(ourValue, BASELINES.ic[key].value),
        baselineValue: BASELINES.ic[key].value,
        baselineUnit: BASELINES.ic[key].unit,
        source: BASELINES.ic[key].source,
      })
      results.push({
        label: '5-person team',
        ratio: computeRatio(ourValue, BASELINES.team5[key].value),
        baselineValue: BASELINES.team5[key].value,
        baselineUnit: BASELINES.team5[key].unit,
        source: BASELINES.team5[key].source,
      })
      results.push({
        label: '10-person team',
        ratio: computeRatio(ourValue, BASELINES.team10[key].value),
        baselineValue: BASELINES.team10[key].value,
        baselineUnit: BASELINES.team10[key].unit,
        source: BASELINES.team10[key].source,
      })
      results.push({
        label: '20-person team',
        ratio: computeRatio(ourValue, BASELINES.team20[key].value),
        baselineValue: BASELINES.team20[key].value,
        baselineUnit: BASELINES.team20[key].unit,
        source: BASELINES.team20[key].source,
      })
      break
    }

    case 'features': {
      results.push({
        label: 'Senior IC',
        ratio: computeRatio(ourValue, BASELINES.ic.featuresPerYear.value),
        baselineValue: BASELINES.ic.featuresPerYear.value,
        baselineUnit: BASELINES.ic.featuresPerYear.unit,
        source: BASELINES.ic.featuresPerYear.source,
      })
      results.push({
        label: '5-person team',
        ratio: computeRatio(ourValue, BASELINES.team5.featuresPerYear.value),
        baselineValue: BASELINES.team5.featuresPerYear.value,
        baselineUnit: BASELINES.team5.featuresPerYear.unit,
        source: BASELINES.team5.featuresPerYear.source,
      })
      results.push({
        label: '10-person team',
        ratio: computeRatio(ourValue, BASELINES.team10.featuresPerYear.value),
        baselineValue: BASELINES.team10.featuresPerYear.value,
        baselineUnit: BASELINES.team10.featuresPerYear.unit,
        source: BASELINES.team10.featuresPerYear.source,
      })
      results.push({
        label: '20-person team',
        ratio: computeRatio(ourValue, BASELINES.team20.featuresPerYear.value),
        baselineValue: BASELINES.team20.featuresPerYear.value,
        baselineUnit: BASELINES.team20.featuresPerYear.unit,
        source: BASELINES.team20.featuresPerYear.source,
      })
      break
    }

    case 'deploys': {
      results.push({
        label: 'DORA High (weekly)',
        ratio: computeRatio(ourValue, 52),
        baselineValue: 52,
        baselineUnit: 'deploys/year',
        source: 'DORA 2024 High performer: weekly deploys',
      })
      results.push({
        label: 'DORA Elite (daily)',
        ratio: computeRatio(ourValue, 260),
        baselineValue: 260,
        baselineUnit: 'deploys/year',
        source: 'DORA 2024 Elite: on-demand / daily deploys',
      })
      results.push({
        label: 'Netflix (2018)',
        ratio: computeRatio(ourValue, BASELINES.elite.netflix.deploysPerDay * 365),
        baselineValue: BASELINES.elite.netflix.deploysPerDay * 365,
        baselineUnit: 'deploys/year',
        source: BASELINES.elite.netflix.source,
      })
      results.push({
        label: 'Shopify (2021)',
        ratio: computeRatio(ourValue, BASELINES.elite.shopify.deploysPerDay * 365),
        baselineValue: BASELINES.elite.shopify.deploysPerDay * 365,
        baselineUnit: 'deploys/year',
        source: BASELINES.elite.shopify.source,
      })
      break
    }

    case 'engines': {
      // "Engines managed" is unique — compare to microservice counts at companies
      results.push({
        label: 'Netflix services (2018)',
        ratio: computeRatio(ourValue, BASELINES.elite.netflix.services),
        baselineValue: BASELINES.elite.netflix.services,
        baselineUnit: 'services',
        source: BASELINES.elite.netflix.source,
      })
      results.push({
        label: 'Typical startup (10-50 services)',
        ratio: computeRatio(ourValue, 30),
        baselineValue: 30,
        baselineUnit: 'services',
        source: 'Industry observation: early-stage to Series B',
      })
      results.push({
        label: 'Mid-size company (100-500 services)',
        ratio: computeRatio(ourValue, 300),
        baselineValue: 300,
        baselineUnit: 'services',
        source: 'Industry observation: Series C to pre-IPO',
      })
      break
    }

    case 'days': {
      // Active days — compare to working days in a year
      results.push({
        label: 'Full-time IC (260 days)',
        ratio: computeRatio(ourValue, 260),
        baselineValue: 260,
        baselineUnit: 'days/year',
        source: '5 days × 52 weeks (no PTO/holidays)',
      })
      results.push({
        label: 'Realistic IC (220 days)',
        ratio: computeRatio(ourValue, 220),
        baselineValue: 220,
        baselineUnit: 'days/year',
        source: '260 - 20 PTO - 10 holidays - 10 sick',
      })
      break
    }
  }

  return results
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function monthLabel(month: string, long = false): string {
  const [, monthNumber] = month.split('-').map(Number)
  const names = long ? LONG_MONTHS : SHORT_MONTHS
  return `${names[monthNumber - 1]} ${month.slice(0, 4)}`
}

function countBy(items: ShipItem[], key: (item: ShipItem) => string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const item of items) {
    const bucket = key(item)
    counts.set(bucket, (counts.get(bucket) || 0) + 1)
  }
  return counts
}

export function monthlyVolume(items: ShipItem[]): VolumeBucket[] {
  return [...countBy(items, (item) => item.month)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => ({ key, label: monthLabel(key), count }))
}

export function weeklyVolume(items: ShipItem[]): VolumeBucket[] {
  return [...countBy(items, (item) => item.week)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => ({ key, label: `Week of ${key}`, count }))
}

export function repositoryVolume(items: ShipItem[], limit = 8): VolumeBucket[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    for (const repo of new Set(item.repos)) {
      if (!repo) continue
      counts.set(repo, (counts.get(repo) || 0) + 1)
    }
  }
  return [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .slice(0, limit)
    .map(([label, count]) => ({ key: label, label, count }))
}

export function sphereVolume(items: ShipItem[]): VolumeBucket[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    for (const sphere of new Set(item.spheres)) {
      if (!sphere) continue
      counts.set(sphere, (counts.get(sphere) || 0) + 1)
    }
  }
  return [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([key, count]) => ({
      key,
      label: key.charAt(0).toUpperCase() + key.slice(1),
      count,
    }))
}

export function distinctRepositories(items: ShipItem[]): number {
  return new Set(items.flatMap((item) => item.repos).filter(Boolean)).size
}

/**
 * Total repos tracked across Forgejo + GitHub (mirrors deduplicated).
 * Sourced from scripts/reconcile-repos.py -> src/data/repos.json.
 */
export type RepoInventory = {
  total: number
  forgejo_total: number
  github_total: number
  mirrors: number
  forgejo_only: number
  github_only: number
  mirror_names: string[]
  repos: string[]
  source: { forgejo: string; github: string }
}

const repoInventory = repoInventoryJson as unknown as RepoInventory

export function totalRepositories(): number {
  return repoInventory.total
}

export function reposWithWins(items: ShipItem[]): string[] {
  return [...new Set(items.flatMap((item) => item.repos).filter(Boolean))].sort()
}