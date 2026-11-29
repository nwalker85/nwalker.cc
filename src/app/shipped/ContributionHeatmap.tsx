'use client'

import { useMemo, useRef, useState, type SyntheticEvent } from 'react'

const DAY_MS = 86_400_000
const CELL = 12
const GAP = 3
const STEP = CELL + GAP
const GUTTER = 30

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

// GitHub labels only alternate weekdays so the gutter stays legible.
const WEEKDAY_LABELS: Record<number, string> = { 1: 'Mon', 3: 'Wed', 5: 'Fri' }

type Day = { date: string; count: number; level: number }

type Props = {
  ships: { date: string }[]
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

function levelOf(count: number): number {
  if (!count) return 0
  if (count === 1) return 1
  if (count === 2) return 2
  if (count <= 4) return 3
  return 4
}

function buildModel(ships: { date: string }[]) {
  const counts = new Map<string, number>()
  let min = Infinity
  let max = -Infinity

  for (const ship of ships) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ship.date)) continue
    const ts = toUTC(ship.date)
    counts.set(ship.date, (counts.get(ship.date) || 0) + 1)
    if (ts < min) min = ts
    if (ts > max) max = ts
  }

  if (min === Infinity) return null

  // Pad out to whole weeks, Sunday first, like GitHub's grid.
  const start = min - new Date(min).getUTCDay() * DAY_MS
  const end = max + (6 - new Date(max).getUTCDay()) * DAY_MS

  const weeks: Day[][] = []
  for (let weekStart = start; weekStart <= end; weekStart += 7 * DAY_MS) {
    const days: Day[] = []
    for (let offset = 0; offset < 7; offset += 1) {
      const date = toISO(weekStart + offset * DAY_MS)
      const count = counts.get(date) || 0
      days.push({ date, count, level: levelOf(count) })
    }
    weeks.push(days)
  }

  // Label a month above the column that holds its first day.
  const monthLabels: { index: number; label: string }[] = []
  let lastMonth = -1
  weeks.forEach((week, index) => {
    const firstOfMonth = week.find((day) => new Date(toUTC(day.date)).getUTCDate() === 1)
    const month = firstOfMonth
      ? new Date(toUTC(firstOfMonth.date)).getUTCMonth()
      : index === 0
        ? new Date(min).getUTCMonth()
        : -1
    if (month >= 0 && month !== lastMonth) {
      monthLabels.push({ index, label: MONTHS_SHORT[month] })
      lastMonth = month
    }
  })

  const startMonth = new Date(min).getUTCMonth()
  const endMonth = new Date(max).getUTCMonth()
  const startYear = new Date(min).getUTCFullYear()
  const endYear = new Date(max).getUTCFullYear()
  const rangeLabel =
    startYear === endYear
      ? `${MONTHS_SHORT[startMonth]}–${MONTHS_SHORT[endMonth]} ${endYear}`
      : `${MONTHS_SHORT[startMonth]} ${startYear}–${MONTHS_SHORT[endMonth]} ${endYear}`

  return {
    weeks,
    monthLabels,
    activeDays: counts.size,
    total: ships.length,
    rangeLabel,
  }
}

export function ContributionHeatmap({ ships, selectedDate = '', onSelectDate }: Props) {
  const [hover, setHover] = useState<{ date: string; count: number; x: number; y: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const model = useMemo(() => buildModel(ships), [ships])

  if (!model) {
    return (
      <div className="border-t border-[var(--edge)] pt-8">
        <p className="text-[var(--text-muted)] text-sm">No dated capabilities to plot.</p>
      </div>
    )
  }

  function showTooltip(event: SyntheticEvent<HTMLButtonElement>, day: Day) {
    const cell = event.currentTarget.getBoundingClientRect()
    const wrap = wrapRef.current?.getBoundingClientRect()
    if (!wrap) return
    setHover({
      date: day.date,
      count: day.count,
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
          {model.activeDays} active {model.activeDays === 1 ? 'day' : 'days'} · {model.total} capabilities ·{' '}
          {model.rangeLabel}
        </p>
      </div>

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
                  return (
                    <button
                      key={day.date}
                      type="button"
                      tabIndex={-1}
                      className={`heatmap-cell rounded-[2px] ${selected ? 'outline outline-1 outline-offset-1 outline-[var(--primary-light)]' : ''}`}
                      style={{ width: CELL, height: CELL }}
                      data-level={day.level}
                      aria-label={`${formatDay(day.date)}: ${day.count} ${day.count === 1 ? 'capability' : 'capabilities'}`}
                      aria-pressed={selected}
                      onClick={() => onSelectDate?.(selected ? '' : day.date)}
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
            <span className="text-[var(--text-primary)]">{hover.count}</span>{' '}
            {hover.count === 1 ? 'capability' : 'capabilities'} · {formatDay(hover.date)}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-[family-name:var(--font-mono)] text-[10px] text-[var(--text-muted)]">
          {onSelectDate ? 'Click a day to isolate its ships' : 'Each square is one day'}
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
