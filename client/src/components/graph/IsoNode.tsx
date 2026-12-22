import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { LucideIcon } from 'lucide-react'
import { Brain, Flag, FolderKanban, Gavel, Layers, Milestone, Ticket, Users } from 'lucide-react'
import type { EntityType, Grade, Health } from '../../data/types'
import { GradePill, HEALTH_HEX } from '../ui/Pill'

export const ENTITY_ICON: Record<EntityType | 'engine', LucideIcon> = {
  goal: Flag,
  initiative: Layers,
  epic: FolderKanban,
  milestone: Milestone,
  decision: Gavel,
  team: Users,
  issue: Ticket,
  engine: Brain,
}

export type IsoNodeData = {
  label: string
  type: EntityType | 'engine'
  health: Health
  grade: Grade
  gradeNote?: string
  sub?: string
  dimmed?: boolean
  selected?: boolean
  /** Gentle pulse for critical nodes. */
  pulse?: boolean
  /** Simulator cascade: 'target' | 'hit' | 'partial' */
  lit?: 'target' | 'hit' | 'partial'
  /** Delay in days shown as a badge during simulation. */
  delay?: number
  /** Animation delay in ms for sequential cascade. */
  litDelay?: number
  size?: 'md' | 'sm'
  /** Violet floor variant used for teams. */
  floor?: 'violet'
  /** Changing this replays the cascade animation. */
  runId?: string
  /** Handle placement: left/right for LR layouts, top/bottom for TB. */
  direction?: 'LR' | 'TB'
}

export type IsoFlowNode = Node<IsoNodeData, 'iso'>

const VIOLET = { border: '#A78BFA', soft: 'rgba(167,139,250,0.12)' }

/** React Flow version of the Impact Map node: floating tile over an isometric diamond floor. */
function IsoNodeImpl({ data, id }: NodeProps<IsoFlowNode>) {
  const Icon = ENTITY_ICON[data.type]
  const litColor = data.lit === 'target' || data.lit === 'hit' ? HEALTH_HEX.attention : data.lit === 'partial' ? HEALTH_HEX.watch : null
  const colors = litColor ?? (data.floor === 'violet' ? VIOLET : HEALTH_HEX[data.health])
  const sm = data.size === 'sm'
  const w = sm ? 120 : 150
  const tile = sm ? 44 : 56
  return (
    <div
      key={data.runId}
      className={`group relative flex flex-col items-center transition-opacity duration-300 ${data.lit ? 'animate-cascade-in' : ''}`}
      style={{ width: w, opacity: data.dimmed ? 0.35 : 1, animationDelay: data.litDelay ? `${data.litDelay}ms` : undefined }}
    >
      {data.direction === 'TB' ? (
        <>
          <Handle type="target" position={Position.Top} className="!h-1 !w-1 !min-w-0 !border-0 !bg-transparent" />
          <Handle type="source" position={Position.Bottom} className="!h-1 !w-1 !min-w-0 !border-0 !bg-transparent" />
        </>
      ) : (
        <>
          <Handle type="target" position={Position.Left} className="!h-1 !w-1 !min-w-0 !border-0 !bg-transparent" style={{ top: tile / 2 + 6 }} />
          <Handle type="source" position={Position.Right} className="!h-1 !w-1 !min-w-0 !border-0 !bg-transparent" style={{ top: tile / 2 + 6 }} />
        </>
      )}
      {/* Floating tile */}
      <div className="relative z-20 mb-[-16px] transition-transform duration-200 group-hover:-translate-y-1">
        {(data.pulse || data.lit === 'target') && (
          <span className="animate-pulse-ring absolute inset-0 rounded-[18px]" style={{ boxShadow: `0 0 0 2px ${colors.border}` }} aria-hidden />
        )}
        <div
          className="relative flex items-center justify-center rounded-2xl bg-surface"
          style={{
            width: tile,
            height: tile,
            boxShadow: data.selected
              ? `0 14px 32px rgba(15,23,42,0.16), 0 0 0 3px ${colors.border}55`
              : `0 12px 26px rgba(15,23,42,0.13), 0 0 18px ${colors.soft}`,
          }}
        >
          <div className="absolute inset-0 rounded-2xl" style={{ background: `linear-gradient(165deg, ${colors.soft} 0%, transparent 70%)` }} />
          <div className="absolute inset-x-2 -bottom-[5px] h-[5px] rounded-b-xl opacity-25" style={{ background: colors.border }} />
          <Icon size={sm ? 20 : 25} strokeWidth={1.5} style={{ color: colors.border }} className="relative" />
          {data.delay !== undefined && data.delay > 0 && (
            <span className="absolute -top-2 -right-3 rounded-full border border-rose-200 bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-500 shadow-sm">
              +{data.delay}d
            </span>
          )}
        </div>
      </div>
      {/* Isometric floor */}
      <svg viewBox="0 0 160 90" style={{ width: w, height: sm ? 58 : 72 }} className="relative z-10" aria-hidden>
        <defs>
          <linearGradient id={`plat-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--im-surface)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--color-slate-100)' }} />
          </linearGradient>
        </defs>
        <ellipse cx="80" cy="78" rx="48" ry="8" fill="#94a3b8" opacity="0.22" />
        <path
          d="M80 8 L148 42 L80 76 L12 42 Z"
          fill={`url(#plat-${id})`}
          stroke={colors.border}
          strokeWidth="1.75"
          strokeDasharray="5 3.5"
          strokeLinejoin="round"
        />
        <path d="M80 20 L128 42 L80 64 L32 42 Z" fill={colors.soft} opacity="0.85" />
      </svg>
      {/* Label */}
      <div className="relative z-20 mt-[-4px] flex max-w-[180px] flex-col items-center">
        <div className="flex items-center gap-1.5">
          <span className={`text-center leading-tight font-semibold tracking-tight text-slate-900 ${sm ? 'text-[11px]' : 'text-[12.5px]'}`}>
            {data.label}
          </span>
          <GradePill grade={data.grade} note={data.gradeNote} />
        </div>
        {data.sub && <span className="mt-0.5 font-mono text-[10px] text-slate-400">{data.sub}</span>}
      </div>
    </div>
  )
}

export const IsoNode = memo(IsoNodeImpl)

export type LaneNodeData = { label: string; width: number; height: number }
export type LaneFlowNode = Node<LaneNodeData, 'lane'>

/** Background swim-lane used when grouping by team or initiative. */
export function LaneNode({ data }: NodeProps<LaneFlowNode>) {
  return (
    <div
      className="pointer-events-none relative rounded-2xl border border-dashed border-slate-200 bg-surface/40"
      style={{ width: data.width, height: data.height }}
    >
      <span className="absolute top-2 left-3 font-mono text-[10px] tracking-[0.14em] text-slate-400 uppercase">{data.label}</span>
    </div>
  )
}
