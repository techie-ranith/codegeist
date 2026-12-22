import type { Issue } from '../../data/types'
import { ISSUE_STATUS_LABEL } from '../../data/issues'
import { getPerson } from '../../services'
import { Avatar, ListRow, Pill } from '../ui'

/** A Jira status as a pill: blocked is red, done is green, anything else neutral. */
export function IssueStatusPill({ status }: { status: Issue['status'] }) {
  return <Pill tone={status === 'blocked' ? 'critical' : status === 'done' ? 'healthy' : 'neutral'}>{ISSUE_STATUS_LABEL[status]}</Pill>
}

/**
 * One Jira item in a list: key, title, status and who has it. Opens the ticket on
 * the boards. For rows inside a padded Card (no horizontal inset).
 */
export function IssueRow({
  issue,
  critical,
  assignee = 'avatar',
}: {
  issue: Pick<Issue, 'key' | 'title' | 'status' | 'assigneeId'>
  /** Show the "Critical path" pill. */
  critical?: boolean
  /** The assignee as an avatar, or as their name. */
  assignee?: 'avatar' | 'name'
}) {
  const person = getPerson(issue.assigneeId)
  return (
    <ListRow
      to={`/boards?issue=${issue.key}`}
      inset={false}
      leading={<span className="w-16 shrink-0 font-mono text-[11px] text-blue-500">{issue.key}</span>}
      label={issue.title}
      trailing={
        <>
          {critical && <Pill tone="critical">Critical path</Pill>}
          <IssueStatusPill status={issue.status} />
          {assignee === 'avatar' ? (
            <Avatar initials={person?.initials} teamId={person?.teamId} title={person?.name ?? 'Unassigned'} />
          ) : (
            <span className="w-28 truncate text-right text-[12px] text-slate-500">{person?.name ?? 'Unassigned'}</span>
          )}
        </>
      }
    />
  )
}
