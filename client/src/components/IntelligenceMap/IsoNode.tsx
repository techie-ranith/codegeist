import type { LucideIcon } from 'lucide-react'
import {
  Brain,
  Target,
  Gavel,
  FolderKanban,
  Users,
  Ticket,
  Coins,
  TrendingUp,
  Wallet,
  Shield,
  Flag,
} from 'lucide-react'
import { STATUS_COLORS, type MapNode } from './mapData'

const ICON_MAP: Record<MapNode['icon'], LucideIcon> = {
  brain: Brain,
  target: Target,
  gavel: Gavel,
  folder: FolderKanban,
  users: Users,
  ticket: Ticket,
  coins: Coins,
  trending: TrendingUp,
  wallet: Wallet,
  shield: Shield,
  flag: Flag,
}

type IsoNodeProps = {
  node: MapNode
  selected: boolean
  dimmed: boolean
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
}

export function IsoNode({
  node,
  selected,
  dimmed,
  onSelect,
  onHover,
}: IsoNodeProps) {
  const Icon = ICON_MAP[node.icon]
  const colors = STATUS_COLORS[node.status]

  return (
    <button
      type="button"
      className="group absolute -translate-x-1/2 -translate-y-1/2 text-left outline-none transition-opacity duration-300 focus-visible:ring-2 focus-visible:ring-emerald-400/50"
      style={{
        left: `${node.x}%`,
        top: `${node.y}%`,
        opacity: dimmed ? 0.3 : 1,
        zIndex: selected ? 40 : 10,
      }}
      onClick={() => onSelect(node.id)}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
      aria-pressed={selected}
    >
      <div className="relative flex w-[148px] flex-col items-center sm:w-[160px]">
        {/* Floating 3D-style icon */}
        <div className="relative z-20 mb-[-18px] transition-transform duration-300 group-hover:-translate-y-1.5">
          <div
            className="relative flex h-[56px] w-[56px] items-center justify-center rounded-[18px] bg-surface sm:h-[62px] sm:w-[62px]"
            style={{
              boxShadow: selected
                ? `0 14px 32px rgba(15,23,42,0.16), 0 0 0 3px ${colors.border}33`
                : '0 12px 26px rgba(15,23,42,0.13), 0 1px 0 var(--im-surface) inset',
            }}
          >
            <div
              className="absolute inset-0 rounded-[18px]"
              style={{
                background: `linear-gradient(165deg, ${colors.soft} 0%, transparent 70%)`,
              }}
            />
            {/* faux depth lip */}
            <div
              className="absolute inset-x-2 -bottom-[5px] h-[5px] rounded-b-xl opacity-25"
              style={{ background: colors.border }}
            />
            <Icon
              size={26}
              strokeWidth={1.55}
              style={{ color: colors.border }}
              className="relative"
            />
          </div>
        </div>

        {/* Isometric diamond platform (SVG) */}
        <svg
          viewBox="0 0 160 90"
          className="relative z-10 h-[78px] w-[148px] sm:h-[84px] sm:w-[160px]"
          aria-hidden
        >
          <defs>
            <linearGradient id={`plat-${node.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: 'var(--im-surface)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--color-slate-100)' }} />
            </linearGradient>
            <filter id={`sh-${node.id}`} x="-20%" y="-20%" width="140%" height="160%">
              <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#0f172a" floodOpacity="0.12" />
            </filter>
          </defs>
          {/* soft shadow ellipse */}
          <ellipse cx="80" cy="78" rx="48" ry="8" fill="#94a3b8" opacity="0.22" />
          {/* diamond / rhombus platform */}
          <path
            d="M80 8 L148 42 L80 76 L12 42 Z"
            fill={`url(#plat-${node.id})`}
            stroke={colors.border}
            strokeWidth="1.75"
            strokeDasharray="5 3.5"
            strokeLinejoin="round"
            filter={`url(#sh-${node.id})`}
          />
          <path
            d="M80 20 L128 42 L80 64 L32 42 Z"
            fill={colors.soft}
            opacity="0.85"
          />
        </svg>

        {/* Label + badge — Comper-style beside/below */}
        <div className="relative z-20 mt-[-6px] flex items-center gap-1.5">
          <span className="text-[12px] font-semibold tracking-tight text-slate-800 sm:text-[13px]">
            {node.label}
          </span>
          <span
            className="rounded-full bg-surface px-1.5 py-[2px] text-[10px] leading-none font-semibold"
            style={{
              color: colors.border,
              border: `1px solid ${colors.border}`,
              boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
            }}
          >
            {node.badge}
          </span>
        </div>
      </div>
    </button>
  )
}
