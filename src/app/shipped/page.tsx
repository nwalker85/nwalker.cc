import type { HeatmapData } from './DomainHeatmap'
import type { Metadata } from 'next'
import shippedData from '@/data/shipped.json'
import contributionsData from '@/data/contributions.json'
import heatmapData from '@/data/domain-heatmap.json'
import { ShippedClient, type ShipItem } from './ShippedClient'
import { ShippedOverview } from './ShippedOverview'
import { DomainHeatmap } from './DomainHeatmap'
import type { ContributionData } from './ContributionHeatmap'
import { totalRepositories } from './metrics'

const ships = shippedData as ShipItem[]
const monthNames: Record<string, string> = {
  '2026-06': 'June 2026',
  '2026-07': 'July 2026',
  '2026-08': 'August 2026',
  '2026-09': 'September 2026',
  '2026-10': 'October 2026',
  '2026-11': 'November 2026',
  '2026-12': 'December 2026',
}
const months = [...new Set(ships.map((item) => item.month))].sort()
const monthsPresent = months.length > 1
  ? `${monthNames[months[0]] || months[0]} to ${monthNames[months[months.length - 1]] || months[months.length - 1]}`
  : monthNames[months[0]] || months[0]

export function generateMetadata(): Metadata {
  return {
    title: 'Shipped | Nathan Walker',
    description:
      `Evidentiary record of ${ships.length} shipped capabilities across ${totalRepositories()} sovereign engines between ${monthsPresent}.`,
    alternates: {
      canonical: '/shipped',
    },
    openGraph: {
      type: 'website',
      url: '/shipped',
      title: 'Shipped — Evidentiary Record',
      description: `${ships.length} attributable engineering capabilities delivered across ${totalRepositories()} sovereign engines.`,
    },
  }
}

export default function ShippedPage() {
  const contributions = contributionsData as unknown as ContributionData

  return (
    <main className="px-5 sm:px-8">
      <div className="mx-auto max-w-[1180px] space-y-16 py-16 md:py-20">
        <ShippedOverview ships={ships} contributions={contributions} />
        <DomainHeatmap data={heatmapData as HeatmapData} />
        <ShippedClient ships={ships} contributions={contributions} />
      </div>
    </main>
  )
}
