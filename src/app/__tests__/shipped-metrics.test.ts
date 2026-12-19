import { describe, expect, it } from 'vitest'
import shippedData from '@/data/shipped.json'
import type { ShipItem } from '../shipped/ShippedClient'
import {
  distinctRepositories,
  monthlyVolume,
  repositoryVolume,
  sphereVolume,
  weeklyVolume,
} from '../shipped/metrics'

const ships = shippedData as ShipItem[]

describe('shipped metrics', () => {
  it('keeps monthly and weekly volumes lossless and chronological', () => {
    const months = monthlyVolume(ships)
    const weeks = weeklyVolume(ships)

    expect(months.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(ships.length)
    expect(weeks.reduce((sum, bucket) => sum + bucket.count, 0)).toBe(ships.length)
    expect(months.map((bucket) => bucket.key)).toEqual([...months.map((bucket) => bucket.key)].sort())
    expect(weeks.map((bucket) => bucket.key)).toEqual([...weeks.map((bucket) => bucket.key)].sort())
  })

  it('derives repository and sphere breadth from the shipped records', () => {
    const repositories = repositoryVolume(ships)
    const spheres = sphereVolume(ships)

    expect(distinctRepositories(ships)).toBeGreaterThan(1)
    expect(repositories).toHaveLength(8)
    expect(repositories[0].count).toBeGreaterThanOrEqual(repositories[1].count)
    expect(spheres.length).toBeGreaterThan(1)
    expect(spheres.every((bucket) => bucket.count > 0)).toBe(true)
  })
})
