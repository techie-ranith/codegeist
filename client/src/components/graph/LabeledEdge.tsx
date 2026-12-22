import { memo, useState } from 'react'
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type Edge, type EdgeProps } from '@xyflow/react'
import { Check, Sparkles, X } from 'lucide-react'

export const EDGE_TONE = {
  green: '#22C55E',
  orange: '#F59E0B',
  blue: '#3B82F6',
  purple: '#8B5CF6',
  red: '#F87171',
  slate: '#94A3B8',
} as const

export type EdgeTone = keyof typeof EDGE_TONE

export type LabeledEdgeData = {
  label: string
  tone: EdgeTone
  /** AI-inferred and not yet confirmed → dashed + “AI-inferred” chip + Accept/Reject. */
  inferred?: boolean
  /** AI-inferred but accepted by a human. */
  aiAccepted?: boolean
  dimmed?: boolean
  highlighted?: boolean
  onAccept?: () => void
  onReject?: () => void
  hideLabel?: boolean
}

export type LabeledFlowEdge = Edge<LabeledEdgeData, 'labeled'>

function LabeledEdgeImpl({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<LabeledFlowEdge>) {
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.3 })
  const [hover, setHover] = useState(false)
  const d = data!
  const color = EDGE_TONE[d.tone]
  const opacity = d.dimmed ? 0.16 : 1
  const canReview = d.inferred && (d.onAccept || d.onReject)

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke: color,
          strokeWidth: d.highlighted ? 2.2 : 1.4,
          strokeDasharray: d.inferred ? '5 4' : undefined,
          opacity,
          transition: 'opacity .25s ease, stroke-width .2s ease',
        }}
        markerEnd={`url(#im-arrow-${d.tone})`}
      />
      <circle cx={labelX} cy={labelY} r={3} fill={color} opacity={opacity} />
      {!d.hideLabel && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan absolute"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY + 14}px)`,
              opacity: d.dimmed ? 0.25 : 1,
              pointerEvents: 'all',
              transition: 'opacity .25s ease',
              zIndex: hover ? 30 : 5,
            }}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            onFocus={() => setHover(true)}
            onBlur={() => setHover(false)}
          >
            <span
              className={`inline-flex items-center gap-1 rounded-full border bg-surface px-2 py-0.5 text-[10px] font-medium whitespace-nowrap shadow-[0_1px_3px_rgba(15,23,42,0.08)] ${
                d.inferred ? 'border-dashed border-emerald-300 text-slate-600' : 'border-slate-200/90 text-slate-600'
              }`}
            >
              {(d.inferred || d.aiAccepted) && <Sparkles size={9} className="text-emerald-500" aria-hidden />}
              {d.label}
              {d.inferred && <span className="text-emerald-600">· AI-inferred</span>}
              {canReview && (
                <span className={`ml-0.5 inline-flex items-center gap-0.5 ${hover ? '' : 'sr-only'}`}>
                  <button
                    type="button"
                    aria-label={`Accept AI-inferred link: ${d.label}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      d.onAccept?.()
                    }}
                    className="rounded-full p-0.5 text-emerald-600 hover:bg-emerald-50"
                  >
                    <Check size={10} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Reject AI-inferred link: ${d.label}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      d.onReject?.()
                    }}
                    className="rounded-full p-0.5 text-rose-500 hover:bg-rose-50"
                  >
                    <X size={10} />
                  </button>
                </span>
              )}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

export const LabeledEdge = memo(LabeledEdgeImpl)

/** SVG arrow markers shared by all labelled edges. */
export function EdgeMarkers() {
  return (
    <svg style={{ position: 'absolute', width: 0, height: 0 }} aria-hidden>
      <defs>
        {(Object.keys(EDGE_TONE) as EdgeTone[]).map((t) => (
          <marker key={t} id={`im-arrow-${t}`} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M0,0 L8,4 L0,8 Z" fill={EDGE_TONE[t]} />
          </marker>
        ))}
      </defs>
    </svg>
  )
}
