import { useMemo } from 'react'
import type { IssueView } from '../../services'
import { TODAY } from '../../data/org'
import { addDays, daysBetween, shortDate } from '../../lib/format'

const ROW = 30
const LABEL_W = 260
const DAY_W = 9

const STATUS_FILL: Record<IssueView['status'], string> = {
  todo: '#cbd5e1',
  in_progress: '#60A5FA',
  blocked: '#F87171',
  done: '#34D399',
}

/** Gantt-style timeline grouped by epic, with dependency arrows and the critical path in red. */
export function Timeline({ issues, onOpen }: { issues: IssueView[]; onOpen: (key: string) => void }) {
  const model = useMemo(() => {
    const start = issues.reduce((m, i) => (i.startDate < m ? i.startDate : m), TODAY)
    const end = issues.reduce((m, i) => (i.dueDate > m ? i.dueDate : m), TODAY)
    const from = addDays(start, -3)
    const total = daysBetween(from, addDays(end, 5))
    const groups = new Map<string, IssueView[]>()
    for (const i of [...issues].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
      groups.set(i.epic.id, [...(groups.get(i.epic.id) ?? []), i])
    }
    const rows: ({ kind: 'epic'; label: string; key: string } | { kind: 'issue'; issue: IssueView })[] = []
    for (const [, list] of groups) {
      rows.push({ kind: 'epic', label: `${list[0].epic.key} ${list[0].epic.title}`, key: list[0].epic.id })
      for (const i of list) rows.push({ kind: 'issue', issue: i })
    }
    const y = new Map<string, number>()
    rows.forEach((r, idx) => r.kind === 'issue' && y.set(r.issue.key, idx * ROW + ROW / 2))
    const x = (d: string) => daysBetween(from, d) * DAY_W
    const months: { label: string; x: number }[] = []
    for (let d = 0; d <= total; d++) {
      const date = addDays(from, d)
      if (date.endsWith('-01')) months.push({ label: shortDate(date).replace(/ 1(, \d+)?$/, ''), x: d * DAY_W })
    }
    const weeks: number[] = []
    for (let d = 0; d <= total; d += 7) weeks.push(d * DAY_W)
    return { from, total, rows, y, x, months, weeks }
  }, [issues])

  const width = model.total * DAY_W
  const height = model.rows.length * ROW
  const visible = new Set(issues.map((i) => i.key))

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface">
      <div className="flex" style={{ minWidth: LABEL_W + width }}>
        {/* Labels */}
        <div className="sticky left-0 z-10 shrink-0 border-r border-slate-100 bg-surface" style={{ width: LABEL_W }}>
          <div className="h-8 border-b border-slate-100 px-3 py-2 font-mono text-[10px] tracking-[0.14em] text-slate-400 uppercase">Work item</div>
          {model.rows.map((r) =>
            r.kind === 'epic' ? (
              <div key={r.key} className="flex items-center bg-slate-50/80 px-3 text-[11px] font-semibold text-slate-600" style={{ height: ROW }}>
                {r.label}
              </div>
            ) : (
              <button
                key={r.issue.key}
                type="button"
                onClick={() => onOpen(r.issue.key)}
                className="flex w-full items-center gap-2 px-3 text-left hover:bg-slate-50"
                style={{ height: ROW }}
              >
                <span className="shrink-0 font-mono text-[10.5px] text-blue-500">{r.issue.key}</span>
                <span className="truncate text-[11.5px] text-slate-700">{r.issue.title}</span>
              </button>
            ),
          )}
        </div>
        {/* Chart */}
        <div className="relative" style={{ width }}>
          <div className="relative h-8 border-b border-slate-100">
            {model.months.map((m) => (
              <span key={m.x} className="absolute top-2 font-mono text-[10px] text-slate-500" style={{ left: m.x + 4 }}>
                {m.label}
              </span>
            ))}
          </div>
          <svg width={width} height={height} className="block" role="img" aria-label="Timeline of work items with dependencies">
            <defs>
              <marker id="tl-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M0,0 L7,3.5 L0,7 Z" fill="#94a3b8" />
              </marker>
              <marker id="tl-arrow-crit" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M0,0 L7,3.5 L0,7 Z" fill="#F87171" />
              </marker>
            </defs>
            {model.weeks.map((wx) => (
              <line key={wx} x1={wx} x2={wx} y1={0} y2={height} style={{ stroke: 'var(--color-slate-100)' }} />
            ))}
            {model.rows.map((r, idx) =>
              r.kind === 'epic' ? <rect key={`bg-${r.key}`} x={0} y={idx * ROW} width={width} height={ROW} style={{ fill: 'var(--color-slate-50)' }} /> : null,
            )}
            {/* Today */}
            <line x1={model.x(TODAY)} x2={model.x(TODAY)} y1={0} y2={height} style={{ stroke: 'var(--color-slate-900)' }} strokeDasharray="3 3" strokeWidth={1} />
            <text x={model.x(TODAY) + 4} y={12} fontSize={10} style={{ fill: 'var(--color-slate-900)' }} fontFamily="IBM Plex Mono">
              today
            </text>
            {/* Dependency arrows */}
            {issues.flatMap((i) =>
              i.blocks
                .filter((k) => visible.has(k))
                .map((k) => {
                  const to = issues.find((x) => x.key === k)!
                  const crit = i.critical && to.critical
                  const x1 = model.x(i.dueDate)
                  const y1 = model.y.get(i.key)!
                  const x2 = model.x(to.startDate)
                  const y2 = model.y.get(k)!
                  // Elbow connector routed through the gap above the target row.
                  const gapY = y2 + (y2 > y1 ? -ROW / 2 : ROW / 2)
                  const d =
                    x2 > x1 + 14
                      ? `M${x1},${y1} H${x1 + 7} V${y2} H${x2}`
                      : `M${x1},${y1} H${x1 + 7} V${gapY} H${x2 - 8} V${y2} H${x2}`
                  return (
                    <path
                      key={`${i.key}-${k}`}
                      d={d}
                      strokeLinejoin="round"
                      fill="none"
                      stroke={crit ? '#F87171' : '#94a3b8'}
                      strokeWidth={crit ? 1.6 : 1.1}
                      markerEnd={`url(#${crit ? 'tl-arrow-crit' : 'tl-arrow'})`}
                    />
                  )
                }),
            )}
            {/* Bars */}
            {issues.map((i) => {
              const x1 = model.x(i.startDate)
              const w = Math.max(DAY_W, model.x(i.dueDate) - x1)
              const y = model.y.get(i.key)! - 8
              const late = i.status !== 'done' && i.dueDate < TODAY
              return (
                <g key={i.key} className="cursor-pointer" onClick={() => onOpen(i.key)}>
                  <title>{`${i.key} ${i.title} · ${i.startDate} → ${i.dueDate}${i.critical ? ' · critical path' : ''}`}</title>
                  <rect
                    x={x1}
                    y={y}
                    width={w}
                    height={16}
                    rx={5}
                    fill={STATUS_FILL[i.status]}
                    fillOpacity={i.status === 'todo' ? 0.7 : 0.85}
                    stroke={i.critical && i.status !== 'done' ? '#EF4444' : late ? '#F59E0B' : 'none'}
                    strokeWidth={i.critical && i.status !== 'done' ? 1.8 : 1.2}
                  />
                </g>
              )
            })}
          </svg>
        </div>
      </div>
      <div className="flex flex-wrap gap-4 border-t border-slate-100 px-3 py-2 text-[10.5px] text-slate-500">
        {(['todo', 'in_progress', 'blocked', 'done'] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded" style={{ background: STATUS_FILL[s] }} />
            {s === 'todo' ? 'To Do' : s === 'in_progress' ? 'In Progress' : s === 'blocked' ? 'Blocked' : 'Done'}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded border-2 border-red-500" /> Critical path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-px w-4 bg-slate-400" /> blocks
        </span>
      </div>
    </div>
  )
}
