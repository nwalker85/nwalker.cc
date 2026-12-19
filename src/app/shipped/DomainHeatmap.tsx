'use client'

import { useCallback, useMemo, useRef, useState } from 'react'

export type HeatmapRepo = {
  name: string
  label: string
  group: string
  score: number
  size: number // 1..100
  hasRepo: boolean
}

export type HeatmapLayer = {
  layer: number
  name: string
  repos: HeatmapRepo[]
}

export type HeatmapData = {
  layers: HeatmapLayer[]
  totalRepos: number
  maxScore: number
}

const GROUP_COLORS: Record<string, string> = {
  compute: 'var(--primary)',
  hosts: 'var(--surface-variant)',
  network: 'var(--primary-light)',
  hardware: 'var(--text-muted)',
  sensors: 'var(--text-muted)',
  storage: 'var(--text-muted)',
  overlay: 'var(--accent)',
  ingress: 'var(--accent-light)',
  dns: 'var(--text-muted)',
  identity: 'var(--primary)',
  authorization: 'var(--accent)',
  governance: 'var(--accent-dark)',
  ci: 'var(--surface-variant)',
  git: 'var(--primary)',
  registry: 'var(--surface-variant)',
  container: 'var(--text-muted)',
  kubernetes: 'var(--surface-variant)',
  gitops: 'var(--text-muted)',
  observability: 'var(--primary-light)',
  analytics: 'var(--accent)',
  telemetry: 'var(--text-muted)',
  review: 'var(--surface-variant)',
  logs: 'var(--text-muted)',
  dashboards: 'var(--text-muted)',
  execution: 'var(--accent)',
  tracing: 'var(--text-muted)',
  sandbox: 'var(--surface-variant)',
  editor: 'var(--primary)',
  runtime: 'var(--primary-light)',
  cli: 'var(--surface-variant)',
  api: 'var(--surface-variant)',
  audit: 'var(--text-muted)',
  messaging: 'var(--accent-light)',
  knowledge: 'var(--text-muted)',
  desktop: 'var(--surface-variant)',
  method: 'var(--accent)',
  schema: 'var(--primary-light)',
  admission: 'var(--accent-dark)',
}

// Uniform cell grid — every repo is one cell; activity = color intensity,
// never ragged block dimensions.
const CELL = 28
const GAP = 6
const LEVEL_ALPHA = [0, 0.10, 0.26, 0.50, 1.0] // level 0..4

function levelForScore(score: number, maxScore: number): number {
  if (score === 0) return 0
  const ratio = maxScore > 0 ? score / maxScore : 0
  if (ratio > 0.75) return 4
  if (ratio > 0.5) return 3
  if (ratio > 0.25) return 2
  return 1
}

function layerNameFor(lid: number): string {
  const names: Record<number, string> = {
    1: 'Physical / Infrastructure',
    2: 'Network / Overlay',
    3: 'Identity / Access',
    4: 'Platform / Compute',
    5: 'Observability / Operations',
    6: 'Runtime / Execution',
    7: 'Application / Product',
    8: 'Knowledge / Domain',
    9: 'Governance / Policy',
  }
  return names[lid] ?? `Layer ${lid}`
}

type Tooltip = {
  repo: HeatmapRepo
  layer: number
  level: number
  x: number
  y: number
} | null

export function DomainHeatmap({ data }: { data: HeatmapData }) {
  const [tooltip, setTooltip] = useState<Tooltip>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  const totalActive = useMemo(
    () =>
      data.layers.reduce(
        (acc, layer) => acc + layer.repos.filter((r) => r.score > 0).length,
        0,
      ),
    [data],
  )

  // Groups actually present in this dataset, for a condensed legend.
  const presentGroups = useMemo(() => {
    const groups = new Set<string>()
    for (const layer of data.layers) {
      for (const repo of layer.repos) groups.add(repo.group)
    }
    return [...groups].sort()
  }, [data.layers])

  const showTooltip = useCallback(
    (event: React.MouseEvent, repo: HeatmapRepo, layer: number, level: number) => {
      const wrap = wrapRef.current
      const cell = event.currentTarget as HTMLElement
      if (!wrap || !cell) return
      const crect = cell.getBoundingClientRect()
      const wrect = wrap.getBoundingClientRect()
      setTooltip({
        repo,
        layer,
        level,
        x: crect.left - wrect.left,
        y: crect.top - wrect.top - 26,
      })
    },
    [],
  )

  const hideTooltip = useCallback(() => setTooltip(null), [])

  return (
    <section
      ref={wrapRef}
      aria-labelledby="domain-heatmap-heading"
      className="relative border-t border-[var(--edge)] pt-12 pb-16"
    >
      <div className="mb-10 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Estate by Layer & Activity
          </p>
          <h2 id="domain-heatmap-heading" className="mt-2 text-2xl font-medium tracking-tight text-[var(--text-primary)]">
            The estate, one layer at a time
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {totalActive} of {data.totalRepos} repos show win activity (last 365 days).
          </p>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          Cell intensity = activity · color = domain group · hover for detail
        </p>
      </div>

      <div className="space-y-10">
        {data.layers.map((layer) => {
          const active = layer.repos.filter((r) => r.score > 0)
          const level = layer.repos.reduce((m, r) => Math.max(m, levelForScore(r.score, data.maxScore)), 0)
          const color = GROUP_COLORS[active[0]?.group ?? ''] ?? 'var(--text-secondary)'
          return (
            <div
              key={layer.layer}
              className="grid grid-cols-[170px_1fr] items-start gap-6"
            >
              {/* Layer label */}
              <div className="flex flex-col items-start justify-between gap-1 min-w-[170px]">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-[family-name:var(--font-mono)] text-[11px] font-semibold leading-none tracking-tight ${
                      active.length > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    L{layer.layer}
                  </span>
                  <span
                    className={`font-[family-name:var(--font-mono)] text-sm font-medium leading-none ${
                      active.length > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {layerNameFor(layer.layer)}
                  </span>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-[family-name:var(--font-mono)] font-medium"
                  style={{
                    borderColor: active.length > 0 ? 'var(--primary)' : 'var(--edge)',
                    color: active.length > 0 ? 'var(--primary-light)' : 'var(--text-muted)',
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: active.length > 0 ? 'var(--primary-light)' : 'var(--text-muted)' }}
                  />
                  {active.length} active of {layer.repos.length}
                </span>
              </div>

              {/* Repo cells */}
              <div
                className="flex flex-wrap items-start gap-x-[6px] gap-y-4 min-w-0"
              >
                {layer.repos.map((repo) => {
                  const lvl = levelForScore(repo.score, data.maxScore)
                  const active = lvl > 0
                  const color = GROUP_COLORS[repo.group] ?? 'var(--text-secondary)'
                  const alpha = LEVEL_ALPHA[lvl]
                  return (
                    <div
                      key={repo.name}
                      onMouseEnter={(e) => showTooltip(e, repo, layer.layer, lvl)}
                      onMouseLeave={hideTooltip}
                      className={`relative group cursor-default w-[28px] h-[28px] shrink-0`}
                    >
                      <div
                        className="absolute inset-0 rounded-[5px] border border-[var(--edge)]/40 bg-[var(--surface-variant)] transition-all group-hover:border-[var(--primary)]/60"
                      />
                      {active && (
                        <div
                          className="absolute inset-[1px] rounded-[3px] transition-opacity"
                          style={{
                            backgroundColor: color,
                            opacity: alpha,
                          }}
                        />
                      )}
                      {active && (
                        <span
                          className="relative z-10 font-[family-name:var(--font-mono)] text-[9px] font-medium leading-none"
                          style={{ color: lvl >= 3 ? 'var(--text-primary)' : 'var(--text-secondary)' }}
                        >
                          {repo.score}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="pointer-events-none absolute z-50 -translate-y-full left-0"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div
            className="rounded border border-[var(--edge)] bg-[var(--surface-variant)] px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-[11px] leading-none text-[var(--text-secondary)] shadow-xl"
          >
            <div className="text-[var(--text-primary)] font-medium">{tooltip.repo.label}</div>
            <div className="mt-0.5">
              <span className="text-[var(--text-muted)]">L{tooltip.layer}</span>{' · '}
              <span className="text-[var(--text-muted)]">score {tooltip.repo.score}</span>{' · '}
              <span
                className="text-[10px] font-medium"
                style={{ color: GROUP_COLORS[tooltip.repo.group] ?? 'var(--text-secondary)' }}
              >
                {tooltip.repo.group.replace(/^[a-z]/, (c) => c.toUpperCase())}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Activity level legend */}
      <div className="mt-6 flex flex-wrap items-center gap-3 text-[10px] text-[var(--text-muted)] font-[family-name:var(--font-mono)]">
        <span className="font-medium uppercase tracking-[0.2em]">Activity</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className="flex flex-col items-center gap-1"
          >
            <div
              className={`rounded-[3px] w-5 h-5 border border-[var(--edge)] ${
                level === 0 ? 'bg-[var(--surface-variant)]' : ''
              }`}
              style={{
                backgroundColor:
                  level === 0
                    ? 'var(--surface-variant)'
                    : `color-mix(in srgb, transparent ${100 - LEVEL_ALPHA[level] * 100}%, var(--primary))`,
              }}
            />
            <span>{level}</span>
          </div>
        ))}
        <span className="text-xs">inactive → active</span>
      </div>

      {/* Group color legend (present groups only, condensed) */}
      <div className="mt-8 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)] font-[family-name:var(--font-mono)]">
        <span className="font-medium uppercase tracking-[0.2em]">Domain groups</span>
        {presentGroups.map((group) => (
          <span
            key={group}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--edge)] bg-[var(--surface)]"
            style={{ color: GROUP_COLORS[group] ?? 'var(--text-secondary)' }}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: GROUP_COLORS[group] ?? 'var(--text-secondary)' }} />
            {group.replace(/^[a-z]/, (c) => c.toUpperCase())}
          </span>
        ))}
      </div>
    </section>
  )
}
