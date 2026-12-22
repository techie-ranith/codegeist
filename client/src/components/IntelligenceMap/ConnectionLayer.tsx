import { useId, useMemo } from 'react'
import { EDGE_COLORS, EDGES, NODES, type Edge } from './mapData'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'

type Props = {
  activeId: string | null
  highlighted: Set<string>
}

function curvePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { d: string; mx: number; my: number } {
  const dx = x2 - x1
  const dy = y2 - y1
  const cx = (x1 + x2) / 2 - dy * 0.14
  const cy = (y1 + y2) / 2 + dx * 0.1
  return {
    d: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
    mx: (x1 + 2 * cx + x2) / 4,
    my: (y1 + 2 * cy + y2) / 4,
  }
}

function edgeActive(edge: Edge, activeId: string | null, highlighted: Set<string>) {
  if (!activeId) return true
  return (
    (edge.from === activeId && highlighted.has(edge.to)) ||
    (edge.to === activeId && highlighted.has(edge.from))
  )
}

export function ConnectionLayer({ activeId, highlighted }: Props) {
  const uid = useId().replace(/:/g, '')
  const reduced = usePrefersReducedMotion()

  const pos = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>()
    for (const n of NODES) map.set(n.id, { x: n.x, y: n.y })
    return map
  }, [])

  const computed = useMemo(() => {
    const items: Array<{ edge: Edge; d: string; mx: number; my: number }> = []
    for (const edge of EDGES) {
      const a = pos.get(edge.from)
      const b = pos.get(edge.to)
      if (!a || !b) continue
      const path = curvePath(a.x, a.y, b.x, b.y)
      items.push({ edge, ...path })
    }
    return items
  }, [pos])

  return (
    <>
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          {(['green', 'orange', 'blue', 'purple'] as const).map((tone) => (
            <marker
              key={tone}
              id={`${uid}-arrow-${tone}`}
              markerWidth="5"
              markerHeight="5"
              refX="4.5"
              refY="2.5"
              orient="auto"
            >
              <path d="M0,0 L5,2.5 L0,5 Z" fill={EDGE_COLORS[tone]} />
            </marker>
          ))}
        </defs>

        {computed.map(({ edge, d }) => {
          const active = edgeActive(edge, activeId, highlighted)
          const color = EDGE_COLORS[edge.tone]
          return (
            <g key={edge.id} opacity={active ? 1 : 0.15}>
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={0.28}
                strokeDasharray={edge.dashed ? '1.1 0.85' : undefined}
                markerEnd={`url(#${uid}-arrow-${edge.tone})`}
                vectorEffect="non-scaling-stroke"
                style={{ transition: 'opacity 0.25s ease' }}
              />
              {!reduced && active && (
                <circle r="0.4" fill={color} opacity="0.85">
                  <animateMotion dur="3.4s" repeatCount="indefinite" path={d} />
                </circle>
              )}
            </g>
          )
        })}
      </svg>

      {/* HTML edge labels — avoid SVG foreignObject stretch */}
      {computed.map(({ edge, mx, my }) => {
        const active = edgeActive(edge, activeId, highlighted)
        return (
          <div
            key={`label-${edge.id}`}
            className="pointer-events-none absolute z-[5] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-250"
            style={{
              left: `${mx}%`,
              top: `${my}%`,
              opacity: active ? 1 : 0.2,
            }}
          >
            <span className="rounded-full border border-slate-200/90 bg-surface px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-slate-600 shadow-[0_1px_3px_rgba(15,23,42,0.08)]">
              {edge.label}
            </span>
          </div>
        )
      })}
    </>
  )
}
