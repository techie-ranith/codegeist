import type { Issue, IssueHistoryEvent, IssueStatus, TeamId } from './types'
import { TODAY } from './org'

const STATUS_LABEL: Record<IssueStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  blocked: 'Blocked',
  done: 'Done',
}

function daysBefore(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

type Seed = Omit<Issue, 'history' | 'blocks'> & {
  blocks?: string[]
  extra?: IssueHistoryEvent[]
  reporter?: string
}

/** Builds a plausible, deterministic history: created → current status, plus any extra events. */
function issue(seed: Seed): Issue {
  const { extra = [], reporter = 'grace', blocks = [], ...rest } = seed
  const history: IssueHistoryEvent[] = [
    { date: rest.startDate, kind: 'created', to: 'To Do', by: reporter },
  ]
  if (rest.status !== 'todo') {
    if (rest.status === 'blocked' || rest.status === 'done') {
      history.push({
        date: daysBefore(TODAY, rest.daysInStatus + 6),
        kind: 'status',
        from: 'To Do',
        to: 'In Progress',
        by: rest.assigneeId ?? reporter,
      })
    }
    history.push({
      date: daysBefore(TODAY, rest.daysInStatus),
      kind: 'status',
      from: rest.status === 'in_progress' ? 'To Do' : 'In Progress',
      to: STATUS_LABEL[rest.status],
      by: rest.assigneeId ?? reporter,
    })
  }
  history.push(...extra)
  history.sort((a, b) => a.date.localeCompare(b.date))
  return { ...rest, blocks, history }
}

const t = (teamId: TeamId) => teamId

export const ISSUES: Issue[] = [
  // ── Get the online store ready (SALE-1) ──────────────────────────────────
  issue({
    key: 'SALE-4', title: 'Agree the discount with finance', type: 'Task', status: 'done',
    assigneeId: 'nina', teamId: t('finance'), epicId: 'e-store', startDate: '2026-11-23', dueDate: '2026-12-01',
    daysInStatus: 21, blocks: ['SALE-5'],
  }),
  issue({
    key: 'SALE-5', title: 'Update sale prices in the online store', type: 'Task', status: 'blocked',
    assigneeId: 'dinesh', teamId: t('platform'), epicId: 'e-store', startDate: '2026-12-03', dueDate: '2026-12-11',
    daysInStatus: 13, blocks: ['SALE-6', 'SALE-11'], decisionId: 'd-discount', aiFlagged: true,
    aiFlagReason: 'Waiting for Leo to send the final list of sale products.',
  }),
  issue({
    key: 'SALE-6', title: 'Test checkout with sale prices', type: 'Task', status: 'todo',
    assigneeId: 'dinesh', teamId: t('platform'), epicId: 'e-store', startDate: '2026-12-28', dueDate: '2026-12-29',
    daysInStatus: 0, blocks: ['SALE-7', 'SALE-9'],
  }),
  issue({
    key: 'SALE-7', title: 'Start the sale', type: 'Task', status: 'todo',
    assigneeId: 'grace', teamId: t('platform'), epicId: 'e-store', startDate: '2027-01-01', dueDate: '2027-01-01',
    daysInStatus: 0,
  }),
  // ── Tell customers about the sale (SALE-2) ───────────────────────────────
  issue({
    key: 'SALE-8', title: 'Design the sale banners and email', type: 'Task', status: 'done',
    assigneeId: 'leo', teamId: t('growth'), epicId: 'e-promo', startDate: '2026-12-01', dueDate: '2026-12-11',
    daysInStatus: 11, blocks: ['SALE-9'], reporter: 'leo',
  }),
  issue({
    key: 'SALE-9', title: 'Send the sale email', type: 'Task', status: 'todo',
    assigneeId: 'leo', teamId: t('growth'), epicId: 'e-promo', startDate: '2026-12-31', dueDate: '2026-12-31',
    daysInStatus: 0, decisionId: 'd-emails', reporter: 'leo',
  }),
  // ── Prepare stock and support (SALE-3) ───────────────────────────────────
  issue({
    key: 'SALE-10', title: 'Stock the best-selling products', type: 'Task', status: 'in_progress',
    assigneeId: 'ben', teamId: t('operations'), epicId: 'e-stock', startDate: '2026-12-07', dueDate: '2026-12-30',
    daysInStatus: 15, blocks: ['SALE-7'], decisionId: 'd-stock', reporter: 'ben',
  }),
  issue({
    key: 'SALE-11', title: 'Train support on the sale rules', type: 'Task', status: 'todo',
    assigneeId: 'ben', teamId: t('operations'), epicId: 'e-stock', startDate: '2026-12-28', dueDate: '2026-12-30',
    daysInStatus: 0, blocks: ['SALE-7'], reporter: 'ben',
  }),
]

export const ISSUE_STATUS_LABEL = STATUS_LABEL
