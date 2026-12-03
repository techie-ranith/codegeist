import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import type { Insight } from '../../data/types'
import { StatusBadge } from './Pill'
import { Button } from './primitives'
import type { ReactNode } from 'react'

/** Same visual as the Impact Map context cards: status pill, title, 2-line body, “Go To Dashboard ↗”. */
export function InsightCard({
  insight,
  active,
  onSelect,
  showAction,
  extra,
  rank,
}: {
  insight: Pick<Insight, 'id' | 'severity' | 'title' | 'body' | 'href'> & { action?: Insight['action'] }
  active?: boolean
  onSelect?: () => void
  showAction?: boolean
  extra?: ReactNode
  rank?: number
}) {
  return (
    <div
      className={`group rounded-xl border p-3 text-left transition ${
        active ? 'border-emerald-300 bg-emerald-50/60 shadow-sm' : 'border-slate-200/80 bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {rank !== undefined && <span className="font-mono text-[10px] text-slate-400">#{rank}</span>}
          <StatusBadge severity={insight.severity} />
        </div>
        {extra}
      </div>
      <button
        type="button"
        onClick={onSelect}
        className="mt-2 block w-full text-left text-[13px] font-semibold text-slate-800 outline-none"
        tabIndex={onSelect ? 0 : -1}
      >
        {insight.title}
      </button>
      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-slate-500">{insight.body}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Link
          to={insight.href}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:text-emerald-700 hover:underline"
        >
          Go To Dashboard
          <ExternalLink size={11} />
        </Link>
        {showAction && insight.action && (
          <Button size="xs" variant={insight.severity === 'attention' ? 'primary' : 'secondary'} to={insight.action.href}>
            {insight.action.label}
          </Button>
        )}
      </div>
    </div>
  )
}
