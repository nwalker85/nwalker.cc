import type { Metadata } from 'next'
import shippedData from '@/data/shipped.json'
import contributionsData from '@/data/contributions.json'
import { ShippedClient, type ShipItem } from './ShippedClient'
import type { ContributionData } from './ContributionHeatmap'

const ships = shippedData as ShipItem[]
const activeWeeks = new Set(ships.map((item) => item.week))
const monthNames: Record<string, string> = {
  '2026-06': 'June 2026',
  '2026-07': 'July 2026',
  '2026-08': 'August 2026',
  '2026-09': 'September 2026',
  '2026-10': 'October 2026',
  '2026-11': 'November 2026',
  '2026-12': 'December 2026',
}
const monthsPresent = [...new Set(ships.map((item) => item.month))]
  .sort()
  .map((m) => monthNames[m] || m)
  .join(' to ')

export function generateMetadata(): Metadata {
  return {
    title: 'Shipped | Nathan Walker',
    description:
      `Evidentiary record of ${ships.length} shipped capabilities across 198 sovereign engines between ${monthsPresent}.`,
    alternates: {
      canonical: '/shipped',
    },
    openGraph: {
      type: 'website',
      url: '/shipped',
      title: 'Shipped — Evidentiary Record',
      description: `${ships.length} attributable engineering capabilities delivered across 198 sovereign engines.`,
    },
  }
}

export default function ShippedPage() {
  return (
    <main className="px-8">
      <div className="max-w-[720px] mx-auto py-32">
        {/* Page Header */}
        <p className="text-[var(--text-muted)] text-sm font-medium tracking-widest uppercase mb-4">
          Evidentiary Record
        </p>
        <h1 className="text-[var(--text-primary)] text-3xl md:text-4xl font-semibold tracking-tight mb-6">
          Shipped
        </h1>
        <p className="text-[var(--text-secondary)] text-lg leading-relaxed mb-4">
          {ships.length} attributable engineering capabilities delivered across 198 sovereign engines between {monthsPresent}.
        </p>
        <p className="text-[var(--text-muted)] text-sm leading-relaxed mb-8">
          Every entry represents production code landed to a default branch, verified in runtime, and governed by deterministic contracts. Filterable by technological sphere, architecture doctrine, and subsystem.
        </p>

        {/* Client Interactive Controls & Stream */}
        <ShippedClient ships={ships} contributions={contributionsData as unknown as ContributionData} />
      </div>
    </main>
  )
}
