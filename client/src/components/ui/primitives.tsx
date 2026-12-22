import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'
import type { TeamId } from '../../data/types'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle'
type Size = 'xs' | 'sm' | 'md'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-emerald-600 text-white hover:bg-emerald-700 border border-emerald-600 shadow-sm',
  secondary: 'bg-surface text-slate-700 border border-slate-200 hover:border-slate-300 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100 border border-transparent',
  danger: 'bg-surface text-rose-600 border border-rose-200 hover:bg-rose-50',
  subtle: 'bg-emerald-50 text-emerald-700 border border-emerald-100 hover:bg-emerald-100',
}

const SIZE: Record<Size, string> = {
  xs: 'h-6 px-2 text-[11px] gap-1 rounded-md',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-9 px-4 text-[13px] gap-2 rounded-lg',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  icon?: ReactNode
  to?: string
}

export function Button({ variant = 'secondary', size = 'sm', icon, to, className = '', children, ...rest }: ButtonProps) {
  const cls = `inline-flex items-center justify-center font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT[variant]} ${SIZE[size]} ${className}`
  if (to) {
    return (
      <Link to={to} className={cls}>
        {icon}
        {children}
      </Link>
    )
  }
  return (
    <button type="button" className={cls} {...rest}>
      {icon}
      {children}
    </button>
  )
}

export function IconButton({
  label,
  children,
  className = '',
  active,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition ${
        active ? 'bg-emerald-50 text-emerald-600' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

const TEAM_COLOR: Record<TeamId, string> = {
  platform: 'bg-emerald-500',
  growth: 'bg-blue-400',
  finance: 'bg-violet-400',
  operations: 'bg-amber-500',
}

export function Avatar({
  initials,
  teamId,
  size = 22,
  title,
}: {
  initials?: string
  teamId?: TeamId
  size?: number
  title?: string
}) {
  if (!initials) {
    return (
      <span
        title={title ?? 'Unassigned'}
        aria-label={title ?? 'Unassigned'}
        className="inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-surface text-[9px] text-slate-400"
        style={{ width: size, height: size }}
      >
        ?
      </span>
    )
  }
  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${
        teamId ? TEAM_COLOR[teamId] : 'bg-slate-400'
      }`}
      style={{ width: size, height: size, fontSize: Math.max(8, size * 0.4) }}
    >
      {initials}
    </span>
  )
}

export function ProgressBar({
  value,
  tone = 'emerald',
  label,
  className = '',
}: {
  value: number
  tone?: 'emerald' | 'amber' | 'rose' | 'slate'
  label?: string
  className?: string
}) {
  const color = { emerald: 'bg-emerald-500', amber: 'bg-amber-400', rose: 'bg-rose-400', slate: 'bg-slate-300' }[tone]
  const v = Math.max(0, Math.min(100, value))
  return (
    <div
      className={`h-1.5 w-full overflow-hidden rounded-full bg-slate-100 ${className}`}
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${v}%` }} />
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'sm',
}: {
  options: { value: T; label: ReactNode; count?: number }[]
  value: T
  onChange: (v: T) => void
  label: string
  size?: 'xs' | 'sm'
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 p-0.5">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center gap-1.5 rounded-full font-medium transition ${
              size === 'xs' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } ${active ? 'bg-surface text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`font-mono text-[10px] ${active ? 'text-slate-500' : 'text-slate-400'}`}>{o.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function IllustrativeNote({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] text-slate-400 ${className}`}>
      <Info size={11} strokeWidth={1.75} />
      Illustrative — demo assumptions
    </span>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}) {
  return (
    <label className={`flex items-start gap-2.5 select-none ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-4 w-7 shrink-0 rounded-full transition disabled:cursor-not-allowed ${checked ? 'bg-emerald-500' : 'bg-slate-300'}`}
      >
        <span
          className={`absolute top-0.5 h-3 w-3 rounded-full bg-surface shadow transition-transform ${
            checked ? 'translate-x-3.5' : 'translate-x-0.5'
          }`}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-700">{label}</span>
        {description && <span className="block text-[11px] text-slate-500">{description}</span>}
      </span>
    </label>
  )
}

export function ConfidenceBar({ confirmed, inferred }: { confirmed: number; inferred: number }) {
  const total = confirmed + inferred
  const pct = total ? Math.round((confirmed / total) * 100) : 100
  return (
    <div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-600">Path confidence</span>
        <span className="font-mono text-slate-500">
          {pct}% confirmed · {100 - pct}% AI-inferred
        </span>
      </div>
      <div
        className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-slate-100"
        role="img"
        aria-label={`${confirmed} confirmed links and ${inferred} AI-inferred links`}
      >
        <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
        <div
          className="h-full"
          style={{
            width: `${100 - pct}%`,
            backgroundImage: 'repeating-linear-gradient(90deg,#6ee7b7 0 4px,transparent 4px 7px)',
          }}
        />
      </div>
      <div className="mt-1 flex gap-3 text-[10px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <span className="h-0.5 w-3 bg-emerald-500" /> {confirmed} confirmed (Jira / Confluence)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-0.5 w-3 border-t border-dashed border-emerald-400" /> {inferred} AI-inferred
        </span>
      </div>
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-surface px-1 py-0.5 font-mono text-[10px] text-slate-400">
      {children}
    </kbd>
  )
}
