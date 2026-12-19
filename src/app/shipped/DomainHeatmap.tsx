'use client'

import { useMemo, useState } from 'react'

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

function sizeToPx(size: number): { w: number; h: number } {
  // Map 1..100 score to a block size range
  const w = 60 + (size / 100) * 140 // 60px .. 200px
  const h = 24 + (size / 100) * 16 // 24px .. 40px
  return { w, h }
}

function scoreColor(score: number, maxScore: number): string {
  const ratio = maxScore > 0 ? score / maxScore : 0
  const alpha = 0.35 + ratio * 0.65 // 35% .. 100%
  return `rgba(255, 255, 255, ${alpha})`
}

export function DomainHeatmap({ data }: { data: HeatmapData }) {
  const [hovered, setHovered] = useState<string | null>(null)

  const totalActive = useMemo(
    () =>
      data.layers.reduce(
        (acc, layer) => acc + layer.repos.filter((r) => r.score > 0).length,
        0,
      ),
    [data],
  )

  return (
    <section
      aria-labelledby="domain-heatmap-heading"
      className="border-t border-[var(--edge)] pt-12 pb-16"
    >
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
            Domain / Layer Heatmap
          </p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-[var(--text-primary)]">
            Estate by Layer & Activity
          </h2>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          {totalActive} of {data.totalRepos} repos show activity. Block size = win count (last 365 days).
        </p>
      </div>

      <div className="space-y-6">
        {data.layers.map((layer) => (
          <div
            key={layer.layer}
            className="flex items-start gap-4"
          >
            {/* Layer label column */}
            <div className="flex h-full items-center gap-2 shrink-0">
              <div
                className={`w-1 h-full rounded-full ${
                  layer.repos.some((r) => r.score > 0)
                    ? 'bg-[var(--primary-light)]'
                    : 'bg-[var(--surface-variant)]'
                }`}
              />
              <span
                className={`font-[family-name:var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.16em] text-[
                  ${layer.repos.some((r) => r.score > 0)
                    ? 'var(--text-primary)' : 'var(--text-muted)'
                }] shrink-0`}
              >
                L{layer.layer} · {layer.name}
              </span>
            </div>

            {/* Repo blocks grid */}
            <div className="flex flex-wrap items-start gap-2 min-w-0">
              {layer.repos.map((repo) => {
                const { w, h } = sizeToPx(repo.size)
                const isActive = repo.score > 0
                const isHovered = hovered === repo.name
                const color = GROUP_COLORS[repo.group] ?? 'var(--text-secondary)'
                return (
                  <div
                    key={repo.name}
                    onMouseEnter={() => setHovered(repo.name)}
                    onMouseLeave={() => setHovered(null)}
                    className={`relative group cursor-default ${
                      isHovered ? 'ring-1 ring-[var(--primary)]' : ''
                    }`}
                    title={`${repo.label} — ${repo.score} wins`}
                  >
                    <div
                      className={`inline-block rounded border px-2 py-0.5 ${
                        isActive
                          ? 'border-[var(--edge)] bg-[var(--surface)] text-[var(--text-primary)]'
                          : 'border-[var(--surface-variant)]/50 bg-transparent text-[var(--text-muted)]'
                      } transition-all`}
                      style={{
                        width: `${w}px`,
                        height: `${h}px`,
                        minWidth: `${w}px`,
                        minHeight: `${h}px`,
                        color,
                        backgroundColor: isActive
                          ? scoreColor(repo.score, data.maxScore)
                          : undefined,
                        borderColor: isHovered
                          ? 'var(--primary)'
                          : 'var(--edge)',
                      }}
                    >
                      <div className="overflow-hidden">
                        <span
                          className={`font-[family-name:var(--font-mono)] text-[${Math.max(8, 10 - (repo.size / 100) * 2)}px] ${
                            isActive ? 'font-medium' : 'font-light'
                          } truncate`}
                          title={repo.label}
                        >
                          {repo.label}
                        </span>
                        {isActive && (
                          <span
                            className="font-[family-name:var(--font-mono)] text-[9px] font-medium opacity-60 mt-0.5 block"
                          >
                            {repo.score}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Group legend */}
      <div className="mt-8 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)]">
        <span className="font-[family-name:var(--font-mono)] uppercase tracking-[0.2em]">
          Groups
        </span>
        {Object.entries(GROUP_COLORS).map(([group, color]) => (
          <span
            key={group}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--edge)] bg-[var(--surface)]"
            style={{ color }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: color }}
            />
            {group.replace(/^[a-z]/, (c) => c.toUpperCase())}
          </span>
        ))}
      </div>
    </section>
  )
}
