import { useId } from 'react'
import { NODES } from './mapData'
import { MAP_STOPS } from '../../guide/story'
import { useStoreVersion } from '../../services/store'

type Props = {
  /** Current guide step, used to highlight the matching stop. */
  activeStep: number | null
  onSelect: (node: string, step: number) => void
}

function curve(a: { x: number; y: number }, b: { x: number; y: number }) {
  const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.18
  const my = (a.y + b.y) / 2 + (b.x - a.x) * 0.12
  return `Q ${mx} ${my} ${b.x} ${b.y}`
}

/**
 * Draws the guided example on the Impact Map: an animated route through the story's tiles
 * plus a numbered caption above each one.
 */
export function StoryOverlay({ activeStep, onSelect }: Props) {
  useStoreVersion()
  const uid = useId().replace(/:/g, '')
  const points = MAP_STOPS.map((s) => NODES.find((n) => n.id === s.node)).filter(Boolean) as typeof NODES
  const d = points.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : curve(points[i - 1], p))).join(' ')

  return (
    <>
      <svg className="pointer-events-none absolute inset-0 z-[6] h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={`${uid}-route`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <path d={d} fill="none" stroke="#10B981" strokeOpacity={0.12} strokeWidth={10} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
        <path
          d={d}
          fill="none"
          stroke={`url(#${uid}-route)`}
          strokeWidth={1.8}
          strokeDasharray="7 6"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          className="animate-route-dash"
        />
      </svg>

      {MAP_STOPS.map((s, i) => {
        const n = NODES.find((x) => x.id === s.node)
        if (!n) return null
        const current = activeStep !== null && s.step === activeStep
        return (
          <button
            key={s.node}
            type="button"
            onClick={() => onSelect(s.node, s.step)}
            className="absolute z-[45] rounded-full"
            style={{ left: `${n.x}%`, top: `${n.y}%`, transform: 'translate(-50%, -112px)' }}
            aria-label={`Example step ${i + 1}: ${s.caption()}`}
          >
            <span
              className={`flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-[11px] font-medium whitespace-nowrap shadow-[0_4px_14px_rgba(15,23,42,0.12)] transition ${
                current
                  ? 'scale-105 border-emerald-500 bg-emerald-600 text-white ring-4 ring-emerald-200'
                  : 'border-emerald-200 bg-surface text-slate-700 hover:border-emerald-400'
              }`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10.5px] font-semibold ${
                  current ? 'bg-surface text-emerald-700' : 'bg-emerald-500 text-white'
                }`}
              >
                {i + 1}
              </span>
              {s.caption()}
            </span>
          </button>
        )
      })}
    </>
  )
}
