import type { ActivityItem, DataSource, Report, Rules } from './types'

export type SystemItem = {
  id: string
  label: string
  status?: 'ok' | 'warn' | 'error'
  /** Entity id in the org graph, used for navigation. */
  entityId?: string
  children?: SystemItem[]
}

/** Matches the SYSTEM tree shown on the Impact Map. */
export const SYSTEM_TREE: SystemItem[] = [
  {
    id: 'delivery',
    label: 'Delivery Portfolio',
    status: 'warn',
    children: [
      {
        id: 'platform',
        label: 'Platform Migration',
        status: 'warn',
        entityId: 'i-platform',
        children: [
          { id: 'api', label: 'API Gateway Cutover', status: 'error', entityId: 'e-api' },
          { id: 'auth', label: 'Auth Session Rewrite', status: 'error', entityId: 'e-auth' },
          { id: 'data', label: 'Data Sync Jobs', status: 'warn', entityId: 'e-data' },
        ],
      },
      {
        id: 'growth',
        label: 'Growth Initiatives',
        status: 'ok',
        entityId: 'i-growth',
        children: [
          { id: 'onboarding', label: 'Onboarding Flow', status: 'ok', entityId: 'e-onb' },
          { id: 'billing', label: 'Billing Integration', status: 'ok', entityId: 'e-bill' },
        ],
      },
    ],
  },
]

export const ACTIVITY: ActivityItem[] = [
  {
    id: 'act-1',
    at: '2026-11-09T08:42:00Z',
    kind: 'ai-link',
    text: 'AI suggested a link: Auth Session Rewrite → Onboarding Flow (“shares auth session”).',
    actorId: 'ai',
    relationshipId: 'r13',
  },
  {
    id: 'act-2',
    at: '2026-11-09T07:15:00Z',
    kind: 'ticket-blocked',
    text: 'GRW-62 Checkout via partner API gateway has been blocked 13 days by PLAT-81.',
    actorId: 'jonah',
    href: '/boards?issue=GRW-62',
  },
  {
    id: 'act-3',
    at: '2026-11-08T16:05:00Z',
    kind: 'decision-approved',
    text: 'Ana Souza posted progress on DEC-17 Adopt e-KYC for customer onboarding (70%).',
    actorId: 'ana',
    href: '/dashboards/decisions/d-kyc',
  },
  {
    id: 'act-4',
    at: '2026-11-08T11:30:00Z',
    kind: 'ai-link',
    text: 'AI suggested a link: Data Sync Jobs → Finance Ledger Migration (“feeds ledger”).',
    actorId: 'ai',
    relationshipId: 'r15',
  },
  {
    id: 'act-5',
    at: '2026-11-03T09:12:00Z',
    kind: 'input-updated',
    text: 'Elena Ruiz updated ERP Migration daily cost from $32,000 to $35,000.',
    actorId: 'elena',
    href: '/admin?tab=financials',
  },
  {
    id: 'act-6',
    at: '2026-11-02T14:00:00Z',
    kind: 'report-published',
    text: 'Tom Okafor published “ERP cutover slip — 15 days” to Confluence.',
    actorId: 'tom',
    href: '/reports/rep-erp',
  },
]

export const REPORTS: Report[] = [
  {
    id: 'rep-erp',
    title: 'ERP cutover slip — 15 days',
    targetId: 'e-erp-core',
    delayDays: 15,
    authorId: 'tom',
    createdAt: '2026-11-02',
    published: true,
    confluenceUrl: 'https://thecompany.atlassian.net/wiki/spaces/OPS/pages/ERP+cutover+slip',
    summary: 'Impact of a 15-day slip in the ERP core cutover and the recommended escalation.',
  },
  {
    id: 'rep-auth',
    title: 'Auth Session Rewrite — 2 week slip',
    targetId: 'e-auth',
    delayDays: 14,
    authorId: 'sam',
    createdAt: '2026-11-05',
    published: false,
    summary: 'What breaks downstream of the auth epic if it slips two weeks.',
  },
  {
    id: 'rep-checkout',
    title: 'Digital checkout delay — 30 days',
    targetId: 'e-bill',
    delayDays: 30,
    authorId: 'marcus',
    createdAt: '2026-10-28',
    published: true,
    confluenceUrl: 'https://thecompany.atlassian.net/wiki/spaces/GROW/pages/Checkout+delay',
    summary: 'Revenue timing exposure from a 30-day delay to the billing integration.',
  },
  {
    id: 'rep-onboarding',
    title: 'Onboarding GA moves 6 months',
    targetId: 'e-onb',
    delayDays: 180,
    authorId: 'ana',
    createdAt: '2026-10-19',
    published: false,
    summary: 'Benefits postponed if the new onboarding experience launches six months late.',
  },
]

export const DATA_SOURCES: DataSource[] = [
  {
    id: 'jira',
    name: 'Jira',
    status: 'connected',
    lastSync: '2026-11-09T09:58:00Z',
    itemsSynced: 1284,
    scopes: ['read:jira-work', 'write:jira-work', 'read:jira-user'],
    description: 'Issues, epics, status history and “blocks” links.',
  },
  {
    id: 'confluence',
    name: 'Confluence',
    status: 'connected',
    lastSync: '2026-11-09T09:45:00Z',
    itemsSynced: 342,
    scopes: ['read:confluence-content.all', 'write:confluence-content'],
    description: 'Decision records, ADRs and plans that AI extracts decisions from.',
  },
  {
    id: 'goals',
    name: 'Atlassian Goals',
    // Not available to Forge apps yet, so not requested — listed so the roadmap is honest.
    status: 'planned',
    lastSync: '',
    itemsSynced: 0,
    scopes: [],
    description: 'Strategic goals and progress updates. Planned: this API isn’t available to Forge apps yet.',
  },
  {
    id: 'teams',
    name: 'Teams',
    // Not available to Forge apps yet, so not requested — listed so the roadmap is honest.
    status: 'planned',
    lastSync: '',
    itemsSynced: 0,
    scopes: [],
    description: 'Team membership and capacity. Planned: this API isn’t available to Forge apps yet.',
  },
  {
    id: 'graph',
    name: 'Teamwork Graph',
    // Not available to Forge apps yet, so not requested — listed so the roadmap is honest.
    status: 'planned',
    lastSync: '',
    itemsSynced: 0,
    scopes: [],
    description: 'Cross-product signals for suggesting relationships. Planned: this API isn’t available to Forge apps yet.',
  },
  {
    id: 'rovo',
    name: 'Rovo',
    status: 'connected',
    lastSync: '2026-11-09T09:30:00Z',
    itemsSynced: 96,
    scopes: ['storage:app'],
    description: 'Plain-English explanations. Never produces financial numbers.',
  },
]

export const DEFAULT_RULES: Rules = {
  stallThresholdDays: 14,
  capacityWarningPct: 100,
  criticalPathDefinition: 'zero-slack',
  includeAiInferredInSimulation: true,
  notifyOnStall: true,
  notifyOnCriticalBlock: true,
  weeklyDigest: false,
}

/** Illustrative weekly history for KPI sparklines (oldest → newest). */
export const KPI_TRENDS = {
  valueAtRisk: [2.1, 2.2, 2.35, 2.3, 2.45, 2.5, 2.6, 2.58],
  decisionsStalled: [3, 3, 4, 4, 5, 5, 6, 7],
  criticalBlocked: [2, 2, 3, 3, 4, 4, 4, 5],
  onTrack: [100, 100, 67, 67, 67, 67, 67, 67],
  overCapacity: [0, 0, 1, 1, 1, 1, 1, 1],
}
