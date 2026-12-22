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
        id: 'sale',
        label: 'New Year Sale',
        status: 'warn',
        entityId: 'i-sale',
        children: [
          { id: 'store', label: 'Get the online store ready', status: 'error', entityId: 'e-store' },
          { id: 'promo', label: 'Tell customers about the sale', status: 'warn', entityId: 'e-promo' },
          { id: 'stock', label: 'Prepare stock and support', status: 'ok', entityId: 'e-stock' },
        ],
      },
    ],
  },
]

export const ACTIVITY: ActivityItem[] = [
  {
    id: 'act-1',
    at: '2026-12-22T08:40:00Z',
    kind: 'ai-link',
    text: 'AI suggested a link: DEC-01 Give 20% off → Tell customers about the sale (“banners show the discount”).',
    actorId: 'ai',
    relationshipId: 'r15',
  },
  {
    id: 'act-2',
    at: '2026-12-21T16:10:00Z',
    kind: 'ticket-blocked',
    text: 'SALE-5 Update sale prices in the online store has been blocked 13 days, waiting for the sale product list.',
    actorId: 'dinesh',
    href: '/boards?issue=SALE-5',
  },
  {
    id: 'act-3',
    at: '2026-12-21T11:30:00Z',
    kind: 'report-published',
    text: 'Nina Shah published “Sale product list late — 30 days” to Confluence.',
    actorId: 'nina',
    href: '/reports/rep-sale',
  },
  {
    id: 'act-4',
    at: '2026-12-18T15:05:00Z',
    kind: 'decision-approved',
    text: 'Ben Carter posted an update on DEC-02 Stock up on our 50 best-selling products (60%).',
    actorId: 'ben',
    href: '/dashboards/decisions/d-stock',
  },
  {
    id: 'act-5',
    at: '2026-12-07T09:12:00Z',
    kind: 'input-updated',
    text: 'Ben Carter changed the daily storage cost for sale stock from $150 to $200.',
    actorId: 'ben',
    href: '/admin?tab=financials',
  },
  {
    id: 'act-6',
    at: '2026-12-01T14:00:00Z',
    kind: 'input-updated',
    text: 'Nina Shah changed the margin on extra sales from 35% to 30%.',
    actorId: 'nina',
    href: '/admin?tab=financials',
  },
]

export const REPORTS: Report[] = [
  {
    id: 'rep-sale',
    title: 'Sale product list late — 30 days',
    targetId: 'SALE-5',
    delayDays: 30,
    authorId: 'nina',
    createdAt: '2026-12-21',
    published: true,
    confluenceUrl: 'https://thecompany.atlassian.net/wiki/spaces/IMPACT/pages/Sale+product+list+late',
    summary: 'What it costs if the sale prices go into the store 30 days late, and the fix to approve.',
  },
  {
    id: 'rep-checkout',
    title: 'Checkout test late — 1 week',
    targetId: 'SALE-6',
    delayDays: 7,
    authorId: 'dinesh',
    createdAt: '2026-12-20',
    published: false,
    summary: 'What happens to the sale start and the sale email if checkout testing slips a week.',
  },
  {
    id: 'rep-stock',
    title: 'Sale stock late — 5 days',
    targetId: 'SALE-10',
    delayDays: 5,
    authorId: 'ben',
    createdAt: '2026-12-19',
    published: false,
    summary: 'The cost of the sale starting late because best-selling stock arrives late.',
  },
]

export const DATA_SOURCES: DataSource[] = [
  {
    id: 'jira',
    name: 'Jira',
    status: 'connected',
    lastSync: '2026-12-22T09:58:00Z',
    itemsSynced: 11,
    scopes: ['read:jira-work', 'write:jira-work', 'read:jira-user'],
    description: 'Issues, epics, status history and “blocks” links.',
  },
  {
    id: 'confluence',
    name: 'Confluence',
    status: 'connected',
    lastSync: '2026-12-22T09:45:00Z',
    itemsSynced: 3,
    scopes: ['read:confluence-content.all', 'write:confluence-content'],
    description: 'Decision pages that AI reads decisions from.',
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
    lastSync: '2026-12-22T09:30:00Z',
    itemsSynced: 12,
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

/** Illustrative weekly history for KPI sparklines (oldest → newest). Only the shape is drawn. */
export const KPI_TRENDS = {
  valueAtRisk: [0, 0, 0, 0.05, 0.12, 0.2, 0.3, 0.37],
  decisionsStalled: [0, 0, 0, 0, 0, 0, 1, 1],
  criticalBlocked: [0, 0, 0, 1, 1, 1, 1, 1],
  onTrack: [100, 100, 100, 100, 0, 0, 0, 0],
  overCapacity: [0, 0, 0, 0, 0, 0, 0, 0],
}

/**
 * The demo story's focal items: the blocked task on the critical path that the
 * value-at-risk KPI and the brief cost a 30-day slip of, and a tight spot the
 * Home insights call out. Ids that don't exist (e.g. on a live site) cost $0.
 */
export const DEMO_TARGETS = { criticalSlip: 'SALE-5', tightSpot: 'SALE-6' }
