import type { ReactNode } from 'react'
import { Sparkles } from 'lucide-react'
import type { Grade, Health } from '../../data/types'

export type Tone = 'critical' | 'watch' | 'minor' | 'healthy' | 'info' | 'neutral' | 'ai' | 'violet'

export const TONE_CLASS: Record<Tone, string> = {
  critical: 'bg-rose-50 text-rose-600 border-rose-200',
  watch: 'bg-amber-50 text-amber-700 border-amber-200',
  minor: 'bg-slate-100 text-slate-500 border-slate-200',
  healthy: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  info: 'bg-blue-50 text-blue-600 border-blue-200',
  neutral: 'bg-surface text-slate-600 border-slate-200',
  ai: 'bg-emerald-50/70 text-emerald-700 border-emerald-200 border-dashed',
  violet: 'bg-violet-50 text-violet-600 border-violet-200',
}

export const HEALTH_TONE: Record<Health, Tone> = {
  attention: 'critical',
  watch: 'watch',
  healthy: 'healthy',
  info: 'info',
}

export const HEALTH_LABEL: Record<Health, string> = {
  attention: 'Needs attention',
  watch: 'Watch',
  healthy: 'Healthy',
  info: 'Monitor',
}

/** Hex colours matching the existing map (STATUS_COLORS). */
export const HEALTH_HEX: Record<Health, { border: string; soft: string }> = {
  healthy: { border: '#34D399', soft: 'rgba(52,211,153,0.12)' },
  watch: { border: '#F59E0B', soft: 'rgba(245,158,11,0.12)' },
  attention: { border: '#F87171', soft: 'rgba(248,113,113,0.12)' },
  info: { border: '#60A5FA', soft: 'rgba(96,165,250,0.12)' },
}

type PillProps = {
  tone?: Tone
  children: ReactNode
  icon?: ReactNode
  className?: string
  title?: string
}

export function Pill({ tone = 'neutral', children, icon, className = '', title }: PillProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] leading-none font-medium whitespace-nowrap ${TONE_CLASS[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  )
}

const SEVERITY: Record<'attention' | 'watch' | 'minor', { tone: Tone; label: string }> = {
  attention: { tone: 'critical', label: 'Needs attention' },
  watch: { tone: 'watch', label: 'Watch' },
  minor: { tone: 'minor', label: 'Minor' },
}

/** Colour is always paired with a text label. */
export function StatusBadge({
  health,
  severity,
  label,
  className,
}: {
  health?: Health
  severity?: 'attention' | 'watch' | 'minor'
  label?: string
  className?: string
}) {
  if (severity) {
    const s = SEVERITY[severity]
    return (
      <Pill tone={s.tone} className={className}>
        {label ?? s.label}
      </Pill>
    )
  }
  const h = health ?? 'info'
  return (
    <Pill tone={HEALTH_TONE[h]} className={className}>
      {label ?? HEALTH_LABEL[h]}
    </Pill>
  )
}

const GRADE_COLOR: Record<Grade, string> = {
  A: '#10B981',
  B: '#F59E0B',
  C: '#F87171',
  AI: '#10B981',
}

/** Tiny outline pill shown after a title: A / B / C / AI, or "C · watch". */
export function GradePill({ grade, note }: { grade: Grade; note?: string }) {
  const color = GRADE_COLOR[grade]
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-1.5 py-[2px] font-mono text-[10px] leading-none font-semibold"
      style={{
        color,
        border: `1px solid ${color}`,
        background: grade === 'AI' ? 'rgba(16,185,129,0.1)' : 'var(--im-surface)',
        boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
      }}
      aria-label={`Health grade ${grade}${note ? `, ${note}` : ''}`}
    >
      {grade}
      {note ? ` · ${note}` : ''}
    </span>
  )
}

export function AiTag({ label = 'AI-inferred', className = '' }: { label?: string; className?: string }) {
  return (
    <Pill tone="ai" icon={<Sparkles size={10} strokeWidth={1.75} />} className={className}>
      {label}
    </Pill>
  )
}
