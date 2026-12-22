import type { IssueView } from '../../services'
import { shortDate } from '../../lib/format'
import { Avatar } from '../ui'

export function daysTone(d: number) {
  return d > 14 ? 'text-rose-500' : d > 10 ? 'text-amber-600' : 'text-slate-400'
}

/** A task: key, title, who has it, and the one thing worth knowing (blocked for how long, or when it is due). */
export function TicketCard({ issue, onOpen }: { issue: IssueView; onOpen: (key: string) => void }) {
  const critical = issue.critical && issue.status !== 'done'
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(issue.key)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(issue.key))}
      className={`cursor-pointer rounded-xl border bg-surface p-3 transition hover:border-slate-300 ${
        critical ? 'border-l-4 border-slate-200 border-l-rose-400' : 'border-slate-200'
      }`}
      aria-label={`${issue.key} ${issue.title}${critical ? ', on the critical path' : ''}`}
      title={critical ? 'On the critical path: a delay here delays the sale' : undefined}
    >
      <p className="text-[13px] leading-snug font-medium text-slate-800">{issue.title}</p>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px]">
        <span className="text-slate-400">
          {issue.key}
          {issue.status === 'blocked' ? (
            <span className="text-rose-500"> · blocked {issue.daysInStatus} days</span>
          ) : issue.status !== 'done' ? (
            <span> · due {shortDate(issue.dueDate)}</span>
          ) : null}
        </span>
        <Avatar initials={issue.assignee?.initials} teamId={issue.assignee?.teamId} title={issue.assignee?.name ?? 'Unassigned'} />
      </div>
    </div>
  )
}
