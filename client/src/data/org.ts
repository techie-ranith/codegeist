import type { Epic, Goal, Initiative, Milestone, Person, Team } from './types'

/** Demo "today" so ages and timelines stay stable. */
const SEED_TODAY = '2026-11-09'

const SEED_TEAMS: Team[] = [
  { id: 'platform', name: 'Platform', leadId: 'priya', capacityPct: 118, headcount: 9 },
  { id: 'growth', name: 'Growth', leadId: 'marcus', capacityPct: 86, headcount: 7 },
  { id: 'finance', name: 'Finance', leadId: 'elena', capacityPct: 72, headcount: 5 },
  { id: 'operations', name: 'Operations', leadId: 'tom', capacityPct: 94, headcount: 6 },
]

const SEED_PEOPLE: Person[] = [
  { id: 'nina', name: 'Nina Hart', initials: 'NH', role: 'CEO', teamId: 'operations' },
  { id: 'sam', name: 'Sam Adeyemi', initials: 'SA', role: 'CTO', teamId: 'platform' },
  { id: 'elena', name: 'Elena Ruiz', initials: 'ER', role: 'CFO · Finance lead', teamId: 'finance' },
  { id: 'tom', name: 'Tom Okafor', initials: 'TO', role: 'COO · Operations lead', teamId: 'operations' },
  { id: 'priya', name: 'Priya Nair', initials: 'PN', role: 'Platform engineering lead', teamId: 'platform' },
  { id: 'dev', name: 'Dev Patel', initials: 'DP', role: 'Senior engineer', teamId: 'platform' },
  { id: 'sara', name: 'Sara Kim', initials: 'SK', role: 'Staff engineer', teamId: 'platform' },
  { id: 'li', name: 'Li Wei', initials: 'LW', role: 'Site reliability engineer', teamId: 'platform' },
  { id: 'marcus', name: 'Marcus Chen', initials: 'MC', role: 'Growth lead', teamId: 'growth' },
  { id: 'ana', name: 'Ana Souza', initials: 'AS', role: 'Product manager', teamId: 'growth' },
  { id: 'jonah', name: 'Jonah Weiss', initials: 'JW', role: 'Engineer', teamId: 'growth' },
  { id: 'raj', name: 'Raj Mehta', initials: 'RM', role: 'Finance systems analyst', teamId: 'finance' },
  { id: 'kate', name: 'Kate Lindqvist', initials: 'KL', role: 'Program manager', teamId: 'operations' },
  { id: 'omar', name: 'Omar Haddad', initials: 'OH', role: 'ERP program lead', teamId: 'operations' },
]

const SEED_GOALS: Goal[] = [
  {
    id: 'g-cost',
    title: 'Cut operating cost 20%',
    ownerId: 'elena',
    progressPct: 46,
    grade: 'B',
    health: 'watch',
    quarter: 'FY26 · Q4',
    initiativeIds: ['i-platform', 'i-erp'],
  },
  {
    id: 'g-revenue',
    title: 'Grow digital revenue $5M',
    ownerId: 'marcus',
    progressPct: 38,
    grade: 'C',
    health: 'attention',
    quarter: 'FY26 · Q4',
    initiativeIds: ['i-growth', 'i-platform'],
  },
  {
    id: 'g-onboarding',
    title: 'Launch new onboarding experience',
    ownerId: 'ana',
    progressPct: 61,
    grade: 'B',
    health: 'watch',
    quarter: 'FY27 · Q1',
    initiativeIds: ['i-growth'],
  },
]

const SEED_INITIATIVES: Initiative[] = [
  {
    id: 'i-platform',
    title: 'Platform Migration',
    portfolio: 'Delivery Portfolio',
    ownerId: 'priya',
    teamId: 'platform',
    goalIds: ['g-cost', 'g-revenue'],
    epicIds: ['e-api', 'e-auth', 'e-data'],
    health: 'attention',
    grade: 'C',
  },
  {
    id: 'i-growth',
    title: 'Growth Initiatives',
    portfolio: 'Delivery Portfolio',
    ownerId: 'marcus',
    teamId: 'growth',
    goalIds: ['g-revenue', 'g-onboarding'],
    epicIds: ['e-onb', 'e-bill'],
    health: 'healthy',
    grade: 'B',
  },
  {
    id: 'i-erp',
    title: 'ERP Migration',
    portfolio: 'Operations Portfolio',
    ownerId: 'omar',
    teamId: 'operations',
    goalIds: ['g-cost'],
    epicIds: ['e-erp-core', 'e-erp-fin'],
    health: 'watch',
    grade: 'B',
  },
]

const SEED_EPICS: Epic[] = [
  {
    id: 'e-api',
    key: 'PLAT-80',
    title: 'API Gateway Cutover',
    initiativeId: 'i-platform',
    teamId: 'platform',
    ownerId: 'dev',
    openTickets: 14,
    totalTickets: 31,
    health: 'attention',
    grade: 'C',
    startDate: '2026-09-01',
    dueDate: '2026-12-04',
  },
  {
    id: 'e-auth',
    key: 'PLAT-100',
    title: 'Auth Session Rewrite',
    initiativeId: 'i-platform',
    teamId: 'platform',
    ownerId: 'sara',
    openTickets: 23,
    totalTickets: 38,
    health: 'attention',
    grade: 'C',
    startDate: '2026-08-18',
    dueDate: '2026-11-20',
  },
  {
    id: 'e-data',
    key: 'PLAT-120',
    title: 'Data Sync Jobs',
    initiativeId: 'i-platform',
    teamId: 'platform',
    ownerId: 'li',
    openTickets: 9,
    totalTickets: 20,
    health: 'watch',
    grade: 'B',
    startDate: '2026-09-15',
    dueDate: '2026-12-18',
  },
  {
    id: 'e-onb',
    key: 'GRW-40',
    title: 'Onboarding Flow',
    initiativeId: 'i-growth',
    teamId: 'growth',
    ownerId: 'ana',
    openTickets: 11,
    totalTickets: 27,
    health: 'healthy',
    grade: 'A',
    startDate: '2026-09-08',
    dueDate: '2027-01-15',
  },
  {
    id: 'e-bill',
    key: 'GRW-60',
    title: 'Billing Integration',
    initiativeId: 'i-growth',
    teamId: 'growth',
    ownerId: 'jonah',
    openTickets: 8,
    totalTickets: 22,
    health: 'watch',
    grade: 'B',
    startDate: '2026-10-01',
    dueDate: '2026-12-15',
  },
  {
    id: 'e-erp-core',
    key: 'ERP-1',
    title: 'ERP Core Cutover',
    initiativeId: 'i-erp',
    teamId: 'operations',
    ownerId: 'omar',
    openTickets: 12,
    totalTickets: 30,
    health: 'watch',
    grade: 'B',
    startDate: '2026-08-25',
    dueDate: '2026-12-01',
  },
  {
    id: 'e-erp-fin',
    key: 'ERP-2',
    title: 'Finance Ledger Migration',
    initiativeId: 'i-erp',
    teamId: 'finance',
    ownerId: 'raj',
    openTickets: 7,
    totalTickets: 16,
    health: 'healthy',
    grade: 'B',
    startDate: '2026-10-05',
    dueDate: '2027-01-10',
  },
]

const SEED_MILESTONES: Milestone[] = [
  { id: 'm-gateway', title: 'Gateway go-live', dueDate: '2026-12-07', initiativeId: 'i-platform' },
  { id: 'm-billing', title: 'Digital checkout launch', dueDate: '2026-12-18', initiativeId: 'i-growth' },
  { id: 'm-onboarding', title: 'Onboarding GA', dueDate: '2027-01-20', initiativeId: 'i-growth' },
  { id: 'm-erp', title: 'ERP go-live', dueDate: '2026-12-05', initiativeId: 'i-erp' },
]

/** Buffer (days) before an incoming slip propagates through a node. */
const SEED_SLACK_DAYS: Record<string, number> = {
  'e-data': 5,
  'e-erp-fin': 10,
}

// ── Runtime org ────────────────────────────────────────────────────────────
//
// The constants above are the seeded demo org. Everything else imports the
// `let` bindings below, which ES modules export *live*: when setOrg() swaps in a
// tenant's org (the Forge snapshot, or live Jira people), every importer sees the
// new values without changing a single import. The impact tests import these
// too and, since nothing calls setOrg() there, keep running against the seed.

export type Org = {
  today: string
  teams: Team[]
  people: Person[]
  goals: Goal[]
  initiatives: Initiative[]
  epics: Epic[]
  milestones: Milestone[]
  slack: Record<string, number>
}

export const SEED_ORG: Org = {
  today: SEED_TODAY,
  teams: SEED_TEAMS,
  people: SEED_PEOPLE,
  goals: SEED_GOALS,
  initiatives: SEED_INITIATIVES,
  epics: SEED_EPICS,
  milestones: SEED_MILESTONES,
  slack: SEED_SLACK_DAYS,
}

export let TODAY = SEED_TODAY
export let TEAMS = SEED_TEAMS
export let PEOPLE = SEED_PEOPLE
export let GOALS = SEED_GOALS
export let INITIATIVES = SEED_INITIATIVES
export let EPICS = SEED_EPICS
export let MILESTONES = SEED_MILESTONES
export let SLACK_DAYS = SEED_SLACK_DAYS

/** Bumped by setOrg() so derived indexes (people/team maps) know to rebuild. */
export let ORG_REVISION = 0

export function setOrg(org: Org) {
  TODAY = org.today
  TEAMS = org.teams
  PEOPLE = org.people
  GOALS = org.goals
  INITIATIVES = org.initiatives
  EPICS = org.epics
  MILESTONES = org.milestones
  SLACK_DAYS = org.slack
  ORG_REVISION += 1
}

export function currentOrg(): Org {
  return { today: TODAY, teams: TEAMS, people: PEOPLE, goals: GOALS, initiatives: INITIATIVES, epics: EPICS, milestones: MILESTONES, slack: SLACK_DAYS }
}
