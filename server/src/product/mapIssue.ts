/**
 * Jira issue JSON → ImpactMesh `Issue`. Pure, so it is unit-tested against
 * recorded API responses.
 */
import type { Issue, IssueHistoryEvent, IssueStatus, TeamId } from '../shared/data/types'
import { daysBetween } from '../shared/lib/format'
import type { JiraHistory, JiraIssueJson } from './jira'

export type IssueMeta = { decisionId?: string; aiFlagged?: boolean; aiFlagReason?: string }

export type MapIssueContext = {
  today: string
  projectTeam: Record<string, TeamId>
  blockedStatusNames: string[]
  fields: { startDate: string; flagged: string }
  /** Jira epic key → ImpactMesh epic id, for epics the app already knows. */
  epicIdByKey: Map<string, string>
  meta: Record<string, IssueMeta>
}

/** Fields the live read asks Jira for. */
export function searchFields(ctx: Pick<MapIssueContext, 'fields'>): string[] {
  return [
    'summary',
    'issuetype',
    'status',
    'assignee',
    'parent',
    'duedate',
    'created',
    'issuelinks',
    'project',
    ...[ctx.fields.startDate, ctx.fields.flagged].filter(Boolean),
  ]
}

const TYPES: Issue['type'][] = ['Story', 'Task', 'Bug', 'Spike']

/** Synthetic epic id for issues whose parent ImpactMesh doesn't know (or that have none). */
export function epicIdFor(parentKey: string | undefined, projectKey: string, ctx: Pick<MapIssueContext, 'epicIdByKey'>): string {
  if (!parentKey) return `epic:${projectKey}`
  return ctx.epicIdByKey.get(parentKey) ?? `epic:${parentKey}`
}

function categoryStatus(categoryKey: string | undefined): IssueStatus {
  if (categoryKey === 'done') return 'done'
  if (categoryKey === 'indeterminate') return 'in_progress'
  return 'todo'
}

/**
 * Jira has no "blocked" status category, so it is derived, in order:
 *  1. the status name is one the admin listed as blocked;
 *  2. the configured "flagged" field is set;
 *  3. an unresolved issue links to this one as "is blocked by".
 * Done issues are never blocked.
 */
function isBlocked(issue: JiraIssueJson, ctx: MapIssueContext): boolean {
  const f = issue.fields
  if (f.status?.statusCategory?.key === 'done') return false
  const name = String(f.status?.name ?? '').toLowerCase()
  if (ctx.blockedStatusNames.some((n) => n.toLowerCase() === name)) return true
  if (ctx.fields.flagged) {
    const flag = f[ctx.fields.flagged]
    if (Array.isArray(flag) ? flag.length > 0 : Boolean(flag)) return true
  }
  return (f.issuelinks ?? []).some(
    (l: any) => l.type?.name === 'Blocks' && l.inwardIssue && l.inwardIssue.fields?.status?.statusCategory?.key !== 'done',
  )
}

const HISTORY_FIELDS: Record<string, IssueHistoryEvent['kind']> = { status: 'status', duedate: 'due', assignee: 'assignee' }

export function mapHistory(created: string, creatorId: string | undefined, histories: JiraHistory[]): IssueHistoryEvent[] {
  const events: IssueHistoryEvent[] = [{ date: created.slice(0, 10), kind: 'created', to: 'Created', by: creatorId ?? 'system' }]
  const ordered = [...histories].sort((a, b) => a.created.localeCompare(b.created))
  for (const h of ordered) {
    for (const item of h.items) {
      const kind = HISTORY_FIELDS[item.fieldId ?? item.field] ?? HISTORY_FIELDS[item.field]
      if (!kind) continue
      // For assignee changes the UI renders `from` through personName(), so it gets
      // the previous assignee's accountId; every other `from`/`to` is display text.
      const from = kind === 'assignee' ? (item.from ?? undefined) : (item.fromString ?? undefined)
      events.push({
        date: h.created.slice(0, 10),
        kind,
        ...(from ? { from } : {}),
        to: item.toString ?? '—',
        by: h.author?.accountId ?? 'system',
      })
    }
  }
  return events
}

export function mapIssue(issue: JiraIssueJson, histories: JiraHistory[], ctx: MapIssueContext): Issue {
  const f = issue.fields
  const projectKey = f.project?.key ?? issue.key.split('-')[0]
  const created = String(f.created ?? `${ctx.today}T00:00:00Z`)
  const startDate = String((ctx.fields.startDate && f[ctx.fields.startDate]) || created).slice(0, 10)
  const lastStatusChange = [...histories]
    .filter((h) => h.items.some((i) => (i.fieldId ?? i.field) === 'status' || i.field === 'status'))
    .map((h) => h.created)
    .sort()
    .at(-1)
  const meta = ctx.meta[issue.key] ?? {}
  const type = TYPES.find((t) => t.toLowerCase() === String(f.issuetype?.name ?? '').toLowerCase()) ?? 'Task'

  return {
    key: issue.key,
    title: String(f.summary ?? issue.key),
    type,
    status: isBlocked(issue, ctx) ? 'blocked' : categoryStatus(f.status?.statusCategory?.key),
    assigneeId: f.assignee?.accountId ?? null,
    teamId: ctx.projectTeam[projectKey] ?? 'platform',
    epicId: epicIdFor(f.parent?.key, projectKey, ctx),
    startDate,
    // No due date in Jira: fall back to the start date rather than invent a deadline.
    dueDate: String(f.duedate ?? startDate).slice(0, 10),
    daysInStatus: Math.max(0, daysBetween(lastStatusChange ?? created, ctx.today)),
    // On issue A, a "Blocks" link carrying `outwardIssue: B` means A blocks B —
    // the same direction as the fixtures' `blocks[]`.
    blocks: (f.issuelinks ?? [])
      .filter((l: any) => l.type?.name === 'Blocks' && l.outwardIssue?.key)
      .map((l: any) => l.outwardIssue.key as string),
    ...(meta.decisionId ? { decisionId: meta.decisionId } : {}),
    ...(meta.aiFlagged ? { aiFlagged: true, aiFlagReason: meta.aiFlagReason } : {}),
    history: mapHistory(created, f.creator?.accountId ?? f.reporter?.accountId, histories),
  }
}

/** Account ids referenced by mapped issues, so their names can be looked up in one batch. */
export function referencedAccounts(issues: Issue[]): string[] {
  const ids = new Set<string>()
  for (const i of issues) {
    if (i.assigneeId) ids.add(i.assigneeId)
    for (const h of i.history) if (h.by && h.by !== 'system') ids.add(h.by)
  }
  return [...ids]
}
