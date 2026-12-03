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
  const { extra = [], reporter = 'kate', blocks = [], ...rest } = seed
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
  // ── Auth Session Rewrite (PLAT-100) ──────────────────────────────────────
  issue({
    key: 'PLAT-101', title: 'Migrate session store to JWT issuer', type: 'Story', status: 'blocked',
    assigneeId: 'sara', teamId: t('platform'), epicId: 'e-auth', startDate: '2026-09-20', dueDate: '2026-11-14',
    daysInStatus: 16, blocks: ['PLAT-81', 'PLAT-109'], decisionId: 'd-idp',
    extra: [{ date: '2026-10-28', kind: 'due', from: '2026-10-31', to: '2026-11-14', by: 'sara' }],
  }),
  issue({
    key: 'PLAT-102', title: 'Auth service threat model', type: 'Spike', status: 'done',
    assigneeId: 'sara', teamId: t('platform'), epicId: 'e-auth', startDate: '2026-08-20', dueDate: '2026-09-05',
    daysInStatus: 60,
  }),
  issue({
    key: 'PLAT-104', title: 'Okta tenant contract amendment', type: 'Task', status: 'blocked',
    assigneeId: null, teamId: t('finance'), epicId: 'e-auth', startDate: '2026-09-25', dueDate: '2026-10-24',
    daysInStatus: 21, blocks: ['PLAT-101'], decisionId: 'd-idp', aiFlagged: true,
    aiFlagReason: 'No owner for 21 days and it blocks the critical path (PLAT-101 → PLAT-81).',
    extra: [{ date: '2026-10-19', kind: 'assignee', from: 'raj', to: 'Unassigned', by: 'raj' }],
  }),
  issue({
    key: 'PLAT-105', title: 'Token refresh for mobile clients', type: 'Story', status: 'in_progress',
    assigneeId: 'dev', teamId: t('platform'), epicId: 'e-auth', startDate: '2026-10-12', dueDate: '2026-11-21',
    daysInStatus: 6,
  }),
  issue({
    key: 'PLAT-107', title: 'Session revocation endpoint', type: 'Story', status: 'todo',
    assigneeId: 'sara', teamId: t('platform'), epicId: 'e-auth', startDate: '2026-11-10', dueDate: '2026-11-28',
    daysInStatus: 4,
  }),
  issue({
    key: 'PLAT-109', title: 'Load test new auth service', type: 'Task', status: 'blocked',
    assigneeId: 'li', teamId: t('platform'), epicId: 'e-auth', startDate: '2026-10-20', dueDate: '2026-11-18',
    daysInStatus: 12, decisionId: 'd-idp',
  }),
  issue({
    key: 'PLAT-110', title: 'Deprecate LDAP bind in legacy apps', type: 'Task', status: 'todo',
    assigneeId: 'dev', teamId: t('platform'), epicId: 'e-auth', startDate: '2026-11-16', dueDate: '2026-12-04',
    daysInStatus: 9,
  }),
  // ── API Gateway Cutover (PLAT-80) ────────────────────────────────────────
  issue({
    key: 'PLAT-81', title: 'Cut over partner traffic to Kong', type: 'Story', status: 'blocked',
    assigneeId: 'dev', teamId: t('platform'), epicId: 'e-api', startDate: '2026-10-15', dueDate: '2026-11-27',
    daysInStatus: 11, blocks: ['GRW-62', 'PLAT-121'], decisionId: 'd-gateway',
  }),
  issue({
    key: 'PLAT-83', title: 'Rate-limit policies for public APIs', type: 'Story', status: 'in_progress',
    assigneeId: 'dev', teamId: t('platform'), epicId: 'e-api', startDate: '2026-10-05', dueDate: '2026-11-20',
    daysInStatus: 8, decisionId: 'd-gateway',
  }),
  issue({
    key: 'PLAT-85', title: 'Gateway observability dashboards', type: 'Task', status: 'done',
    assigneeId: 'li', teamId: t('platform'), epicId: 'e-api', startDate: '2026-09-08', dueDate: '2026-10-02',
    daysInStatus: 38,
  }),
  issue({
    key: 'PLAT-86', title: 'Decommission legacy gateway VMs', type: 'Task', status: 'todo',
    assigneeId: 'li', teamId: t('platform'), epicId: 'e-api', startDate: '2026-12-01', dueDate: '2026-12-11',
    daysInStatus: 3, decisionId: 'd-cloud',
  }),
  issue({
    key: 'PLAT-88', title: 'mTLS between gateway and services', type: 'Story', status: 'in_progress',
    assigneeId: 'sara', teamId: t('platform'), epicId: 'e-api', startDate: '2026-10-10', dueDate: '2026-11-25',
    daysInStatus: 15, decisionId: 'd-gateway',
  }),
  // ── Data Sync Jobs (PLAT-120) ────────────────────────────────────────────
  issue({
    key: 'PLAT-121', title: 'Streaming CDC connector for orders', type: 'Story', status: 'in_progress',
    assigneeId: 'li', teamId: t('platform'), epicId: 'e-data', startDate: '2026-10-19', dueDate: '2026-12-04',
    daysInStatus: 11, blocks: ['ERP-17'], decisionId: 'd-datasync',
  }),
  issue({
    key: 'PLAT-123', title: 'Backfill historical ledger events', type: 'Task', status: 'todo',
    assigneeId: null, teamId: t('platform'), epicId: 'e-data', startDate: '2026-11-02', dueDate: '2026-12-11',
    daysInStatus: 18, blocks: ['ERP-22'], decisionId: 'd-datasync', aiFlagged: true,
    aiFlagReason: 'Unowned, and Finance’s ledger import (ERP-22) waits on it.',
  }),
  issue({
    key: 'PLAT-125', title: 'Retire nightly batch job', type: 'Task', status: 'todo',
    assigneeId: 'li', teamId: t('platform'), epicId: 'e-data', startDate: '2026-12-07', dueDate: '2026-12-18',
    daysInStatus: 2, decisionId: 'd-datasync',
  }),
  // ── Onboarding Flow (GRW-40) ─────────────────────────────────────────────
  issue({
    key: 'GRW-41', title: 'e-KYC provider integration', type: 'Story', status: 'in_progress',
    assigneeId: 'jonah', teamId: t('growth'), epicId: 'e-onb', startDate: '2026-10-26', dueDate: '2026-12-11',
    daysInStatus: 5, decisionId: 'd-kyc', reporter: 'ana',
  }),
  issue({
    key: 'GRW-43', title: 'Progressive profile steps', type: 'Story', status: 'done',
    assigneeId: 'ana', teamId: t('growth'), epicId: 'e-onb', startDate: '2026-09-10', dueDate: '2026-10-16',
    daysInStatus: 24, reporter: 'ana',
  }),
  issue({
    key: 'GRW-44', title: 'Onboarding analytics events', type: 'Task', status: 'in_progress',
    assigneeId: 'jonah', teamId: t('growth'), epicId: 'e-onb', startDate: '2026-11-02', dueDate: '2026-11-27',
    daysInStatus: 4, decisionId: 'd-kyc', reporter: 'ana',
  }),
  issue({
    key: 'GRW-46', title: 'Reuse auth session in onboarding', type: 'Story', status: 'blocked',
    assigneeId: 'jonah', teamId: t('growth'), epicId: 'e-onb', startDate: '2026-10-28', dueDate: '2026-12-04',
    daysInStatus: 9, aiFlagged: true, reporter: 'ana',
    aiFlagReason: 'Description references new session tokens from PLAT-101, but no Jira link exists.',
  }),
  issue({
    key: 'GRW-47', title: 'Welcome email journey', type: 'Task', status: 'todo',
    assigneeId: 'ana', teamId: t('growth'), epicId: 'e-onb', startDate: '2026-12-07', dueDate: '2026-12-22',
    daysInStatus: 1, reporter: 'ana',
  }),
  // ── Billing Integration (GRW-60) ─────────────────────────────────────────
  issue({
    key: 'GRW-61', title: 'Stripe customer sync', type: 'Story', status: 'in_progress',
    assigneeId: 'jonah', teamId: t('growth'), epicId: 'e-bill', startDate: '2026-10-19', dueDate: '2026-11-27',
    daysInStatus: 7, decisionId: 'd-billing', reporter: 'marcus',
  }),
  issue({
    key: 'GRW-62', title: 'Checkout via partner API gateway', type: 'Story', status: 'blocked',
    assigneeId: 'jonah', teamId: t('growth'), epicId: 'e-bill', startDate: '2026-11-02', dueDate: '2026-12-08',
    daysInStatus: 13, reporter: 'marcus',
    extra: [{ date: '2026-11-03', kind: 'due', from: '2026-11-30', to: '2026-12-08', by: 'marcus' }],
  }),
  issue({
    key: 'GRW-63', title: 'Invoice PDF rendering', type: 'Task', status: 'done',
    assigneeId: 'jonah', teamId: t('growth'), epicId: 'e-bill', startDate: '2026-10-05', dueDate: '2026-10-23',
    daysInStatus: 17, decisionId: 'd-billing', reporter: 'marcus',
  }),
  issue({
    key: 'GRW-65', title: 'EU VAT rules for checkout', type: 'Story', status: 'todo',
    assigneeId: 'ana', teamId: t('growth'), epicId: 'e-bill', startDate: '2026-11-23', dueDate: '2026-12-14',
    daysInStatus: 12, aiFlagged: true, reporter: 'marcus',
    aiFlagReason: 'Implements unimplemented decision DEC-12 (EU one-page checkout) but is not linked to it.',
  }),
  // ── ERP Core Cutover (ERP-1) ─────────────────────────────────────────────
  issue({
    key: 'ERP-12', title: 'Cutover runbook dry-run', type: 'Task', status: 'blocked',
    assigneeId: 'omar', teamId: t('operations'), epicId: 'e-erp-core', startDate: '2026-10-06', dueDate: '2026-11-13',
    daysInStatus: 15, blocks: ['ERP-14'], decisionId: 'd-erp', reporter: 'omar',
    extra: [{ date: '2026-10-30', kind: 'due', from: '2026-10-30', to: '2026-11-13', by: 'omar' }],
  }),
  issue({
    key: 'ERP-14', title: 'Freeze legacy ERP writes', type: 'Task', status: 'todo',
    assigneeId: 'kate', teamId: t('operations'), epicId: 'e-erp-core', startDate: '2026-11-23', dueDate: '2026-11-28',
    daysInStatus: 6, decisionId: 'd-erp', reporter: 'omar',
  }),
  issue({
    key: 'ERP-17', title: 'Order sync validation', type: 'Story', status: 'blocked',
    assigneeId: 'kate', teamId: t('operations'), epicId: 'e-erp-core', startDate: '2026-10-26', dueDate: '2026-11-25',
    daysInStatus: 10, decisionId: 'd-erp', reporter: 'omar',
  }),
  issue({
    key: 'ERP-19', title: 'Data migration rehearsal #2', type: 'Task', status: 'in_progress',
    assigneeId: 'omar', teamId: t('operations'), epicId: 'e-erp-core', startDate: '2026-11-02', dueDate: '2026-11-20',
    daysInStatus: 4, reporter: 'omar',
  }),
  issue({
    key: 'ERP-21', title: 'Vendor master clean-up', type: 'Task', status: 'done',
    assigneeId: 'kate', teamId: t('operations'), epicId: 'e-erp-core', startDate: '2026-09-01', dueDate: '2026-10-09',
    daysInStatus: 31, reporter: 'omar',
  }),
  // ── Finance Ledger Migration (ERP-2) ─────────────────────────────────────
  issue({
    key: 'ERP-22', title: 'Ledger opening balances import', type: 'Story', status: 'blocked',
    assigneeId: 'raj', teamId: t('finance'), epicId: 'e-erp-fin', startDate: '2026-10-26', dueDate: '2026-12-04',
    daysInStatus: 11, reporter: 'elena',
  }),
  issue({
    key: 'ERP-25', title: 'Chart of accounts mapping', type: 'Task', status: 'in_progress',
    assigneeId: 'raj', teamId: t('finance'), epicId: 'e-erp-fin', startDate: '2026-10-12', dueDate: '2026-11-20',
    daysInStatus: 7, reporter: 'elena',
  }),
  issue({
    key: 'ERP-28', title: 'Finance UAT sign-off', type: 'Task', status: 'todo',
    assigneeId: 'elena', teamId: t('finance'), epicId: 'e-erp-fin', startDate: '2026-12-14', dueDate: '2027-01-06',
    daysInStatus: 0, reporter: 'elena',
  }),
  issue({
    key: 'ERP-30', title: 'Parallel run reconciliation', type: 'Task', status: 'todo',
    assigneeId: 'raj', teamId: t('finance'), epicId: 'e-erp-fin', startDate: '2026-12-21', dueDate: '2027-01-10',
    daysInStatus: 0, reporter: 'elena',
  }),
]

export const ISSUE_STATUS_LABEL = STATUS_LABEL
