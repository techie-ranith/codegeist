import { Sparkles } from 'lucide-react'
import type { IssueView } from '../../services'
import { Avatar, Money, Pill } from '../ui'

export function daysTone(d: number) {
  return d > 14 ? 'text-rose-500' : d > 10 ? 'text-amber-600' : 'text-slate-400'
}

export function TicketCard({ issue, onOpen }: { issue: IssueView; onOpen: (key: string) => void }) {
  const perDay = issue.perDay.totals.total
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(issue.key)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(issue.key))}
      className={`group cursor-pointer rounded-xl border bg-surface p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(15,23,42,0.08)] ${
        issue.critical && issue.status !== 'done' ? 'border-rose-200' : 'border-slate-200'
      }`}
      aria-label={`${issue.key} ${issue.title}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-blue-500">{issue.key}</span>
        <div className="flex items-center gap-1">
          {issue.aiFlagged && (
            <span title={issue.aiFlagReason} className="text-emerald-500" aria-label="AI-flagged">
              <Sparkles size={11} />
            </span>
          )}
          {issue.critical && issue.status !== 'done' && <Pill tone="critical">Critical path</Pill>}
        </div>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug font-medium text-slate-800">{issue.title}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {issue.decision && (
          <Pill tone="violet" title={issue.decision.title}>
            {issue.decision.key}
          </Pill>
        )}
        {perDay > 0 && issue.status !== 'done' && (
          <span onClick={(e) => e.stopPropagation()} className="inline-flex">
            <Pill tone="neutral" className="!py-0">
              <Money value={perDay} calculations={issue.perDay.calculations} short size="sm" suffix={<span className="text-[10px] text-slate-400">/day</span>} />
            </Pill>
          </span>
        )}
      </div>
      <div className="mt-2.5 flex items-center justify-between">
        <span className={`font-mono text-[10.5px] ${daysTone(issue.daysInStatus)}`} title="Days in current status">
          {issue.daysInStatus}d in status
        </span>
        <Avatar initials={issue.assignee?.initials} teamId={issue.assignee?.teamId} title={issue.assignee?.name ?? 'Unassigned'} />
      </div>
    </div>
  )
}
