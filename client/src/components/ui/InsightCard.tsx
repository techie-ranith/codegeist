import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import type { Insight } from '../../data/types'
import { StatusBadge } from './Pill'
import { Button } from './primitives'
import type { ReactNode } from 'react'

/** Same visual as the Impact Map context cards: status pill, title, 2-line body, “Details →”. */
export function InsightCard({
  insight,
  active,
  onSelect,
  showAction,
  extra,
}: {
  insight: Pick<Insight, 'id' | 'severity' | 'title' | 'body' | 'href'> & { action?: Insight['action'] }
  active?: boolean
  onSelect?: () => void
  showAction?: boolean
  extra?: ReactNode
  /** Accepted for compatibility; rank numbers are no longer shown. */
  rank?: number
}) {
  return (
    <div
      className={`group rounded-xl border p-3 text-left transition ${
        active ? 'border-emerald-300 bg-emerald-50/60 shadow-sm' : 'border-slate-200/80 bg-surface hover:border-slate-300'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <StatusBadge severity={insight.severity} />
        {extra}
      </div>
      {onSelect ? (
        <button type="button" onClick={onSelect} className="mt-2 block w-full text-left text-[13px] font-semibold text-slate-800 outline-none">
          {insight.title}
        </button>
      ) : (
        <Link to={insight.href} className="mt-2 block text-[13px] font-semibold text-slate-800 hover:text-emerald-700">
          {insight.title}
        </Link>
      )}
      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-500">{insight.body}</p>
      {onSelect && (
        <Link to={insight.href} className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:underline">
          Open
          <ArrowRight size={11} />
        </Link>
      )}
      {showAction && insight.action && (
        <div className="mt-2.5 flex justify-end">
          <Button size="xs" variant={insight.severity === 'attention' ? 'primary' : 'secondary'} to={insight.action.href}>
            {insight.action.label}
          </Button>
        </div>
      )}
    </div>
  )
}
