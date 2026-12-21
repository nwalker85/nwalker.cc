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
  totalCommits?: number
  activeRepos?: number
  source?: string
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

// Map normalized size (1..100) to pixel dimensions.
function sizeToPx(size: number): { w: number; h: number } {
  const w = 48 + (size / 100) * 112 // 48px .. 160px
  const h = 24 + (size / 100) * 32 // 24px .. 56px
  return { w, h }
}

function activityAlpha(score: number, maxScore: number): number {
  if (score === 0) return 0
  const ratio = maxScore > 0 ? score / maxScore : 0
  return 0.15 + ratio * 0.85 // 15% .. 100%
}

type Tooltip = {
  repo: HeatmapRepo
  layer: number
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

  const presentGroups = useMemo(() => {
    const groups = new Set<string>()
    for (const layer of data.layers) {
      for (const repo of layer.repos) groups.add(repo.group)
    }
    return [...groups].sort()
  }, [data.layers])

  const showTooltip = useCallback(
    (event: React.MouseEvent, repo: HeatmapRepo, layer: number) => {
      const wrap = wrapRef.current
      const cell = event.currentTarget as HTMLElement
      if (!wrap || !cell) return
      const crect = cell.getBoundingClientRect()
      const wrect = wrap.getBoundingClientRect()
      setTooltip({
        repo,
        layer,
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
            Commits across the estate (last 365 days)
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {data.totalCommits?.toLocaleString() ?? 0} commits ·
            {data.activeRepos ?? totalActive} active repos ·
            {data.totalRepos} tracked
          </p>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          Block size = commits · color = domain group · hover for detail
        </p>
      </div>

      <div className="space-y-10">
        {data.layers.map((layer) => {
          const active = layer.repos.filter((r) => r.score > 0)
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
                    {layer.name}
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
                  {active.length} of {layer.repos.length} active
                </span>
              </div>

              {/* Repo blocks */}
              <div className="flex flex-wrap items-start gap-x-3 gap-y-4 min-w-0">
                {layer.repos.map((repo) => {
                  const { w, h } = sizeToPx(repo.size)
                  const isActive = repo.score > 0
                  const color = GROUP_COLORS[repo.group] ?? 'var(--text-secondary)'
                  const alpha = activityAlpha(repo.score, data.maxScore)
                  return (
                    <div
                      key={repo.name}
                      onMouseEnter={(e) => showTooltip(e, repo, layer.layer)}
                      onMouseLeave={hideTooltip}
                      className="relative group cursor-default shrink-0"
                    >
                      {/* Background placeholder */}
                      <div
                        className="absolute inset-0 rounded-[6px] border border-[var(--edge)]/40 bg-[var(--surface-variant)] transition-all group-hover:border-[var(--primary)]/60"
                        style={{ width: `${w}px`, height: `${h}px` }}
                      />
                      {/* Activity fill */}
                      {isActive && (
                        <div
                          className="absolute inset-[1px] rounded-[4px] transition-all duration-200 group-hover:opacity-90"
                          style={{
                            width: `${w - 2}px`,
                            height: `${h - 2}px`,
                            backgroundColor: color,
                            opacity: alpha,
                          }}
                        />
                      )}
                      {/* Label + score */}
                      {isActive && (
                        <div
                          className="relative z-10 flex flex-col items-start gap-0.5 pointer-events-none"
                          style={{ width: `${w}px` }}
                        >
                          <span
                            className={`font-[family-name:var(--font-mono)] font-medium leading-none truncate ${
                              alpha > 0.5 ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                            }`}
                            style={{
                              fontSize: `${Math.max(9, 11 - (repo.size / 100) * 2)}px`,
                            }}
                            title={repo.label}
                          >
                            {repo.label}
                          </span>
                          <span
                            className="font-[family-name:var(--font-mono)] text-[10px] font-medium opacity-70 block"
                            style={{ color }}
                          >
                            {repo.score} commits
                          </span>
                        </div>
                      )}
                      {/* Inactive dim state */}
                      {!isActive && (
                        <span
                          className="absolute z-10 font-[family-name:var(--font-mono)] text-[10px] font-light text-[var(--text-muted)] leading-none"
                          style={{
                            width: `${w}px`,
                            height: `${h}px`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          title={repo.label}
                        >
                          {repo.label}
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
            className="rounded border border-[var(--edge)] bg-[var(--surface-variant)] px-3 py-2 font-[family-name:var(--font-mono)] text-[11px] leading-none shadow-xl"
          >
            <div className="text-[var(--text-primary)] font-medium">{tooltip.repo.label}</div>
            <div className="mt-1 space-y-0.5 text-[var(--text-secondary)]">
              <div>
                <span className="text-[var(--text-primary)] font-medium">{tooltip.repo.score}</span>{' '}
                commits (last 365 days)
              </div>
              <div>
                L{tooltip.layer} ·{' '}
                <span
                  className="text-[10px] font-medium"
                  style={{ color: GROUP_COLORS[tooltip.repo.group] ?? 'var(--text-secondary)' }}
                >
                  {tooltip.repo.group.replace(/^[a-z]/, (c) => c.toUpperCase())}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Activity opacity legend */}
      <div className="mt-6 flex flex-wrap items-center gap-3 text-[10px] text-[var(--text-muted)] font-[family-name:var(--font-mono)]">
        <span className="font-medium uppercase tracking-[0.2em]">Commit density</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <div key={level} className="flex flex-col items-center gap-1">
            <div
              className={`rounded-[4px] w-6 h-6 border border-[var(--edge)]`}
              style={{
                backgroundColor: `color-mix(in srgb, transparent ${
                  100 - (0.15 + (level / 4) * 0.85) * 100
                }%, var(--primary))`,
              }}
            />
            <span>{level}</span>
          </div>
        ))}
        <span className="text-xs">fewer → more commits</span>
      </div>

      {/* Group color legend (present groups only) */}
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

      <p className="mt-6 text-[10px] text-[var(--text-muted)] font-[family-name:var(--font-mono)]">
        Source: GitHub commit API · {data.source ?? ''}
      </p>
    </section>
  )
}
