import type { ShipItem } from './ShippedClient'

export type VolumeBucket = {
  key: string
  label: string
  count: number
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
