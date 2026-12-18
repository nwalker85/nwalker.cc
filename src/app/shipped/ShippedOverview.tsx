import type { ContributionData } from './ContributionHeatmap'
import type { ShipItem } from './ShippedClient'
import {
  distinctRepositories,
  monthlyVolume,
  repositoryVolume,
  sphereVolume,
  weeklyVolume,
  type VolumeBucket,
} from './metrics'

const NUMBER = new Intl.NumberFormat('en-US')

function Metric({
  value,
  label,
  detail,
}: {
  value: string | number
  label: string
  detail: string
}) {
  return (
    <div className="border-t border-[var(--edge)] pt-4">
      <div className="font-[family-name:var(--font-mono)] text-3xl md:text-4xl font-semibold tracking-[-0.06em] text-[var(--text-primary)]">
        {typeof value === 'number' ? NUMBER.format(value) : value}
      </div>
      <div className="mt-2 font-[family-name:var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--text-secondary)]">
        {label}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{detail}</p>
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
  const repositories = distinctRepositories(ships)
  const activeShipDays = new Set(ships.map((item) => item.date)).size
  const peakWeek = [...weeks].sort((a, b) => b.count - a.count)[0]
  const peakMonth = [...months].sort((a, b) => b.count - a.count)[0]
  const topRepositories = repositoryVolume(ships)
  const spheres = sphereVolume(ships)
  const monthlyPeak = Math.max(...months.map((month) => month.count), 1)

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
        <Metric
          value={contributions.totals.combined}
          label="Contributions"
          detail="Rolling 12 months · GitHub + Forgejo"
        />
        <Metric value={activeShipDays} label="Active ship days" detail="Days with at least one verified capability" />
        <Metric value={repositories} label="Repositories" detail="Distinct systems represented in the record" />
        <Metric value={peakWeek.count} label="Peak week" detail={peakWeek.label.replace('Week of ', 'Week of ')} />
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
    </div>
  )
}
