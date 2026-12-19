'use client'

import { useMemo, useRef, useState, type SyntheticEvent } from 'react'

export type ContributionData = {
  generatedAt: string
  window: { from: string; to: string }
  sources: { github: string; forgejo: string }
  totals: { github: number; forgejo: number; combined: number }
  activeDays: number
  calendarDays: number
  days: Record<string, [number, number]>
}

const DAY_MS = 86_400_000
const CELL = 16
const GAP = 3
const STEP = CELL + GAP
const GUTTER = 34

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

// GitHub labels only alternate weekdays so the gutter stays legible.
const WEEKDAY_LABELS: Record<number, string> = { 1: 'Mon', 3: 'Wed', 5: 'Fri' }
const NUMBER = new Intl.NumberFormat('en-US')

type Day = { date: string; github: number; forgejo: number; count: number; level: number }

type Props = {
  data: ContributionData
  shippedDates?: string[]
  selectedDate?: string
  onSelectDate?: (date: string) => void
}

function toUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function toISO(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10)
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${MONTHS_LONG[m - 1]} ${d}, ${y}`
}

function quantile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return 0
  return sorted[Math.floor(fraction * (sorted.length - 1))]
}

function buildModel(data: ContributionData) {
  const startTs = toUTC(data.window.from)
  const endTs = toUTC(data.window.to)

  // Pad out to whole weeks, Sunday first, like GitHub's grid.
  const gridStart = startTs - new Date(startTs).getUTCDay() * DAY_MS
  const gridEnd = endTs + (6 - new Date(endTs).getUTCDay()) * DAY_MS

  const raw: Day[] = []
  for (let ts = gridStart; ts <= gridEnd; ts += DAY_MS) {
    const date = toISO(ts)
    const [github = 0, forgejo = 0] = data.days[date] || []
    const count = github + forgejo
    raw.push({ date, github, forgejo, count, level: count ? 1 : 0 })
  }

  // GitHub buckets by quartile rather than a fixed ladder, so a quiet week still
  // reads as a ramp instead of a flat floor.
  const nonzero = raw.map((day) => day.count).filter((count) => count > 0).sort((a, b) => a - b)
  const p25 = quantile(nonzero, 0.25)
  const p50 = quantile(nonzero, 0.5)
  const p75 = quantile(nonzero, 0.75)
  for (const day of raw) {
    if (!day.count) continue
    day.level = day.count > p75 ? 4 : day.count > p50 ? 3 : day.count > p25 ? 2 : 1
  }

  // Count active days inside the window only; the padded week can reach past it.
  const from = data.window.from
  const to = data.window.to
  const activeDays = raw.filter((day) => day.count > 0 && day.date >= from && day.date <= to).length

  const weeks: Day[][] = []
  for (let i = 0; i < raw.length; i += 7) weeks.push(raw.slice(i, i + 7))

  // Label a month above the column that holds its first day.
  const monthLabels: { index: number; label: string }[] = []
  let lastMonth = -1
  weeks.forEach((week, index) => {
    const firstOfMonth = week.find((day) => new Date(toUTC(day.date)).getUTCDate() === 1)
    const month = firstOfMonth
      ? new Date(toUTC(firstOfMonth.date)).getUTCMonth()
      : index === 0
        ? new Date(startTs).getUTCMonth()
        : -1
    if (month >= 0 && month !== lastMonth) {
      monthLabels.push({ index, label: MONTHS_SHORT[month] })
      lastMonth = month
    }
  })

  return { weeks, monthLabels, activeDays }
}

export function ContributionHeatmap({
  data,
  shippedDates = [],
  selectedDate = '',
  onSelectDate,
}: Props) {
  const [hover, setHover] = useState<{ day: Day; ships: number; x: number; y: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const model = useMemo(() => buildModel(data), [data])
  const shipped = useMemo(() => new Set(shippedDates), [shippedDates])

  function showTooltip(event: SyntheticEvent<HTMLButtonElement>, day: Day) {
    const cell = event.currentTarget.getBoundingClientRect()
    const wrap = wrapRef.current?.getBoundingClientRect()
    if (!wrap) return
    setHover({
      day,
      ships: shipped.has(day.date) ? 1 : 0,
      x: cell.left - wrap.left + cell.width / 2,
      y: cell.top - wrap.top,
    })
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-4">
        <p className="text-[var(--text-muted)] text-sm font-medium tracking-widest uppercase">
          Delivery Heatmap
        </p>
        <p className="font-[family-name:var(--font-mono)] text-xs text-[var(--text-muted)]">
          {NUMBER.format(data.totals.github)} GitHub · {NUMBER.format(data.totals.forgejo)} Forgejo
        </p>
      </div>

      <p className="text-[var(--text-primary)] text-lg mb-5">
        <span className="font-semibold">{NUMBER.format(data.totals.combined)}</span> contributions in the last year
        <span className="text-[var(--text-muted)] text-sm">
          {' '}· {model.activeDays} active days
        </span>
      </p>

      <div ref={wrapRef} className="relative overflow-x-auto">
        <div className="inline-flex flex-col gap-2">
          {/* Month labels */}
          <div className="flex" style={{ paddingLeft: GUTTER }}>
            <div className="relative h-3" style={{ width: model.weeks.length * STEP }}>
              {model.monthLabels.map((label) => (
                <span
                  key={`${label.index}-${label.label}`}
                  className="absolute top-0 font-[family-name:var(--font-mono)] text-[10px] leading-none text-[var(--text-muted)]"
                  style={{ left: label.index * STEP }}
                >
                  {label.label}
                </span>
              ))}
            </div>
          </div>

          <div className="flex" style={{ gap: GAP }}>
            {/* Weekday gutter */}
            <div className="flex flex-col" style={{ gap: GAP, width: GUTTER }}>
              {Array.from({ length: 7 }, (_, weekday) => (
                <span
                  key={weekday}
                  className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]"
                  style={{ height: CELL, lineHeight: `${CELL}px` }}
                >
                  {WEEKDAY_LABELS[weekday] || ''}
                </span>
              ))}
            </div>

            {/* Weeks */}
            {model.weeks.map((week) => (
              <div key={week[0].date} className="flex flex-col" style={{ gap: GAP }}>
                {week.map((day) => {
                  const selected = selectedDate === day.date
                  const clickable = shipped.has(day.date)
                  return (
                    <button
                      key={day.date}
                      type="button"
                      tabIndex={-1}
                      className={`heatmap-cell rounded-[2px] ${clickable ? 'cursor-pointer' : 'cursor-default'} ${
                        selected ? 'outline outline-1 outline-offset-1 outline-[var(--primary-light)]' : ''
                      }`}
                      style={{ width: CELL, height: CELL }}
                      data-level={day.level}
                      aria-label={`${formatDay(day.date)}: ${NUMBER.format(day.count)} ${
                        day.count === 1 ? 'contribution' : 'contributions'
                      }`}
                      aria-pressed={selected}
                      onClick={() => {
                        if (clickable) onSelectDate?.(selected ? '' : day.date)
                      }}
                      onMouseEnter={(event) => showTooltip(event, day)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={(event) => showTooltip(event, day)}
                      onBlur={() => setHover(null)}
                    />
                  )
                })}
              </div>
            ))}
          </div>
        </div>

        {hover && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded border border-[var(--edge)] bg-[var(--surface-variant)] px-2 py-1 font-[family-name:var(--font-mono)] text-[11px] text-[var(--text-secondary)] shadow-lg"
            style={{ left: hover.x, top: hover.y - 6 }}
          >
            <span className="text-[var(--text-primary)]">{NUMBER.format(hover.day.count)}</span>{' '}
            {hover.day.count === 1 ? 'contribution' : 'contributions'}
            {hover.day.count > 0 && (
              <span className="text-[var(--text-muted)]">
                {' '}({NUMBER.format(hover.day.github)} GH · {NUMBER.format(hover.day.forgejo)} FJ)
              </span>
            )}
            {' '}· {formatDay(hover.day.date)}
            {hover.ships > 0 && (
              <span className="text-[var(--primary-light)]">{' '}· shipped</span>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]">
          GitHub commits, pull requests, issues, and reviews · Forgejo commits · click a shipped day to isolate it
        </p>
        <div className="flex items-center gap-1.5">
          <span className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]">Less</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className="heatmap-cell rounded-[2px]"
              style={{ width: 10, height: 10 }}
              data-level={level}
            />
          ))}
          <span className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]">More</span>
        </div>
      </div>
    </div>
  )
}
