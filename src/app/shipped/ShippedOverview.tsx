'use client'

import type { ContributionData } from './ContributionHeatmap'
import type { ShipItem } from './ShippedClient'
import {
  distinctRepositories,
  monthlyVolume,
  repositoryVolume,
  sphereVolume,
  weeklyVolume,
  totalRepositories,
  type VolumeBucket,
  formatNumber,
  getComparisons,
  type BaselineComparison,
} from './metrics'

const NUMBER = new Intl.NumberFormat('en-US')

function BaselineBadge({ comparison }: { comparison: BaselineComparison }) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-[family-name:var(--font-mono)] bg-[var(--surface)] border border-[var(--edge)] text-[var(--text-muted)]"
      title={`${comparison.label}: ${formatNumber(comparison.baselineValue)} ${comparison.baselineUnit} (${comparison.source})`}
    >
      {comparison.ratio} {comparison.label}
    </span>
  )
}

function MetricWithBaseline({
  value,
  label,
  detail,
  comparisons = [],
  highlight = false,
}: {
  value: string | number
  label: string
  detail: string
  comparisons?: BaselineComparison[]
  highlight?: boolean
}) {
  return (
    <div className={`border-t border-[var(--edge)] pt-4 ${highlight ? 'border-l-2 border-[var(--primary)] pl-4' : ''}`}>
      <div className="flex items-end gap-3 flex-wrap">
        <div className="font-[family-name:var(--font-mono)] text-3xl md:text-4xl font-semibold tracking-[-0.06em] text-[var(--text-primary)]">
          {typeof value === 'number' ? NUMBER.format(value) : value}
        </div>
        {highlight && (
          <span className="mb-1 font-[family-name:var(--font-mono)] text-sm uppercase tracking-[0.12em] text-[var(--text-secondary)]">
            {label}
          </span>
        )}
      </div>
      <div className="mt-2 font-[family-name:var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-secondary)]">
        {label}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{detail}</p>
      {comparisons.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
          {comparisons.map((c, i) => (
            <BaselineBadge key={i} comparison={c} />
          ))}
        </div>
      )}
    </div>
  )
}

function VolumeBars({ buckets, label }: { buckets: VolumeBucket[]; label: string }) {
  const peak = Math.max(...buckets.map((bucket) => bucket.count), 1)
  return (
    <div role="img" aria-label={label} className="space-y-3">
      {buckets.map((bucket) => (
        <div key={bucket.key} className="grid grid-cols-[112px_1fr_36px] items-center gap-3">
          <span className="truncate text-xs text-[var(--text-secondary)]" title={bucket.label}>
            {bucket.label}
          </span>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-variant)]">
            <div
              className="h-full rounded-full bg-[var(--primary)]"
              style={{ width: `${Math.max((bucket.count / peak) * 100, 2)}%` }}
            />
          </div>
          <span className="text-right font-[family-name:var(--font-mono)] text-xs text-[var(--text-primary)]">
            {bucket.count}
          </span>
        </div>
      ))}
    </div>
  )
}

export function ShippedOverview({
  ships,
  contributions,
}: {
  ships: ShipItem[]
  contributions: ContributionData
}) {
  const weeks = weeklyVolume(ships)
  const months = monthlyVolume(ships)
  const repositories = totalRepositories()
  const reposWithLoggedWins = distinctRepositories(ships)
  const activeShipDays = contributions.activeDays ?? new Set(ships.map((item) => item.date)).size
  const peakMonth = [...months].sort((a, b) => b.count - a.count)[0]
  const topRepositories = repositoryVolume(ships)
  const spheres = sphereVolume(ships)
  const monthlyPeak = Math.max(...months.map((month) => month.count), 1)

  // Annualized velocity (capabilities per year based on span)
  const monthKeys = months.map((m) => m.key).sort()
  const firstMonth = monthKeys[0]
  const lastMonth = monthKeys[monthKeys.length - 1]
  const [firstYear, firstMonthNum] = firstMonth.split('-').map(Number)
  const [lastYear, lastMonthNum] = lastMonth.split('-').map(Number)
  const monthsSpan = (lastYear - firstYear) * 12 + (lastMonthNum - firstMonthNum) + 1
  const yearsSpan = monthsSpan / 12
  const annualizedShips = yearsSpan > 0 ? Math.round(ships.length / yearsSpan) : ships.length

  // Baseline comparisons for key metrics
  const shipsComparisons = getComparisons(annualizedShips, 'features').slice(0, 3) // Senior IC, 5-person, 10-person
  const reposComparisons = getComparisons(repositories, 'engines')
  const daysComparisons = getComparisons(activeShipDays, 'days')
  const contributionsComparisons = getComparisons(contributions.totals.combined, 'commits').slice(0, 3)

  return (
    <div className="space-y-16">
      <section aria-labelledby="shipped-heading" className="pt-4 md:pt-10">
        <div className="grid items-end gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <p className="mb-6 font-[family-name:var(--font-mono)] text-xs font-medium uppercase tracking-[0.2em] text-[var(--primary-light)]">
              Shipped / Delivery ledger
            </p>
            <div className="flex items-end gap-4">
              <h1
                id="shipped-heading"
                aria-label="Shipped"
                className="font-[family-name:var(--font-mono)] text-[clamp(6rem,16vw,11rem)] font-semibold leading-[0.78] tracking-[-0.1em] text-[var(--text-primary)]"
              >
                {ships.length}
              </h1>
              <span className="mb-1 font-[family-name:var(--font-mono)] text-sm uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                ships
              </span>
            </div>
            <h2 className="mt-7 max-w-md text-2xl md:text-3xl font-medium leading-tight tracking-tight text-[var(--text-primary)]">
              Production capability, delivered continuously.
            </h2>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-[var(--text-secondary)]">
              {weeks.length} active weeks. {repositories} tagged repositories. {activeShipDays} days with attributable ships. Every entry records what landed and why it mattered.
            </p>
          </div>

          <div className="border-y border-[var(--edge)] py-7">
            <div className="mb-7 flex items-baseline justify-between gap-4">
              <div>
                <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
                  Monthly delivery
                </p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">Capability ships by month</p>
              </div>
              <p className="text-right font-[family-name:var(--font-mono)] text-xs text-[var(--text-muted)]">
                <span className="text-[var(--primary-light)]">{peakMonth.count}</span> peak · {peakMonth.label}
              </p>
            </div>
            <div
              role="img"
              aria-label={`Monthly shipped capabilities: ${months.map((month) => `${month.label} ${month.count}`).join(', ')}`}
              className="flex h-44 items-end gap-2 sm:gap-3"
            >
              {months.map((month, index) => (
                <div key={month.key} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2 text-center">
                  <span className="font-[family-name:var(--font-mono)] text-[11px] text-[var(--text-secondary)]">
                    {month.count}
                  </span>
                  <div
                    title={`${month.label}: ${month.count} ships`}
                    className={`w-full rounded-t-[2px] ${index === months.length - 1 ? 'bg-[var(--primary)]' : 'bg-[var(--surface-variant)]'}`}
                    style={{ height: `${Math.max((month.count / monthlyPeak) * 100, 3)}%` }}
                  />
                  <span className="font-[family-name:var(--font-mono)] text-[10px] uppercase text-[var(--text-muted)]">
                    {month.label.split(' ')[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Delivery metrics" className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4 md:gap-x-10">
        <MetricWithBaseline
          value={contributions.totals.combined}
          label="Contributions"
          detail="Rolling 12 months · GitHub + Forgejo"
          comparisons={contributionsComparisons}
        />
        <MetricWithBaseline
          value={activeShipDays}
          label="Active ship days"
          detail="Days with ≥1 commit across all repos (last 365 days)"
          comparisons={daysComparisons}
        />
        <MetricWithBaseline
          value={repositories}
          label="Repositories"
          detail={`${reposWithLoggedWins} with logged wins · ${repositories} tracked across Forgejo + GitHub`}
          comparisons={reposComparisons}
        />
        <MetricWithBaseline
          value={annualizedShips}
          label="Annualized velocity"
          detail={`${ships.length} ships over ${yearsSpan.toFixed(1)} years`}
          comparisons={shipsComparisons}
          highlight
        />
      </section>

      <section className="border-t border-[var(--edge)] pt-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
              Work surface
            </p>
            <h2 className="mt-2 text-2xl font-medium tracking-tight text-[var(--text-primary)]">Breadth, not just volume.</h2>
          </div>
          <p className="text-sm text-[var(--text-muted)]">Capability counts by repository and technical sphere</p>
        </div>
        <div className="grid gap-10 md:grid-cols-2 md:gap-14">
          <div>
            <div className="mb-5 flex items-baseline justify-between">
              <h3 className="font-[family-name:var(--font-mono)] text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]">Most active repositories</h3>
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]">Top {topRepositories.length}</span>
            </div>
            <VolumeBars buckets={topRepositories} label="Shipped capabilities by repository" />
          </div>
          <div>
            <div className="mb-5 flex items-baseline justify-between">
              <h3 className="font-[family-name:var(--font-mono)] text-xs uppercase tracking-[0.14em] text-[var(--text-secondary)]">Technical coverage</h3>
              <span className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]">Capability tags</span>
            </div>
            <VolumeBars buckets={spheres} label="Shipped capabilities by technical sphere" />
          </div>
        </div>
      </section>

      {/* Baseline sources footnote */}
      <section className="border-t border-[var(--edge)] pt-8 text-[10px] text-[var(--text-muted)]">
        <p className="font-[family-name:var(--font-mono)] mb-2">Baseline Sources</p>
        <ul className="space-y-1 list-disc list-inside">
          <li>DORA 2024 State of DevOps Report (elite/high/medium/low tiers)</li>
          <li>SP (Software Productivity) Research — senior IC commit/PR/feature distributions</li>
          <li>Netflix Tech Blog (2018), Google CACM 2016, Facebook Engineering (2019), Shopify Engineering (2021), Etsy (2017)</li>
          <li>Industry observation: service counts by company stage (startup → mid-size → enterprise)</li>
        </ul>
        <p className="mt-3">
          Comparisons are directional — your context (solo agent-augmented workflow vs. team) matters more than any benchmark.
        </p>
      </section>
    </div>
  )
}