import type { Epic, Goal, Initiative, Milestone, Person, Team } from './types'

/** Demo "today" so ages and timelines stay stable. */
const SEED_TODAY = '2026-12-22'

// Team ids are fixed by the data model; only the names describe the shop.
const SEED_TEAMS: Team[] = [
  { id: 'platform', name: 'Online Store', leadId: 'dinesh', capacityPct: 95, headcount: 4 },
  { id: 'growth', name: 'Marketing', leadId: 'leo', capacityPct: 80, headcount: 3 },
  { id: 'finance', name: 'Finance', leadId: 'nina', capacityPct: 60, headcount: 2 },
  { id: 'operations', name: 'Warehouse and Support', leadId: 'ben', capacityPct: 90, headcount: 6 },
]

const SEED_PEOPLE: Person[] = [
  { id: 'grace', name: 'Grace Miller', initials: 'GM', role: 'CEO', teamId: 'operations' },
  { id: 'dinesh', name: 'Dinesh Perera', initials: 'DP', role: 'Online Store lead', teamId: 'platform' },
  { id: 'leo', name: 'Leo Martin', initials: 'LM', role: 'Marketing lead', teamId: 'growth' },
  { id: 'nina', name: 'Nina Shah', initials: 'NS', role: 'Finance lead', teamId: 'finance' },
  { id: 'ben', name: 'Ben Carter', initials: 'BC', role: 'Warehouse and Support lead', teamId: 'operations' },
]

const SEED_GOALS: Goal[] = [
  {
    id: 'g-sale-start',
    title: 'Start the New Year Sale on 1 Jan 2027',
    ownerId: 'grace',
    progressPct: 40,
    grade: 'C',
    health: 'attention',
    quarter: 'Jan 2027',
    initiativeIds: ['i-sale'],
  },
  {
    id: 'g-sale-revenue',
    title: 'Earn $300,000 in extra sales in January',
    ownerId: 'nina',
    progressPct: 0,
    grade: 'B',
    health: 'watch',
    quarter: 'Jan 2027',
    initiativeIds: ['i-sale'],
  },
  {
    id: 'g-sale-stock',
    title: 'Have sale stock ready by 30 Dec 2026',
    ownerId: 'ben',
    progressPct: 60,
    grade: 'A',
    health: 'healthy',
    quarter: 'Dec 2026',
    initiativeIds: ['i-sale'],
  },
]

const SEED_INITIATIVES: Initiative[] = [
  {
    id: 'i-sale',
    title: 'New Year Sale',
    portfolio: 'Delivery Portfolio',
    ownerId: 'grace',
    teamId: 'platform',
    goalIds: ['g-sale-start', 'g-sale-revenue', 'g-sale-stock'],
    epicIds: ['e-store', 'e-promo', 'e-stock'],
    health: 'attention',
    grade: 'C',
  },
]

const SEED_EPICS: Epic[] = [
  {
    id: 'e-store',
    key: 'SALE-1',
    title: 'Get the online store ready',
    initiativeId: 'i-sale',
    teamId: 'platform',
    ownerId: 'dinesh',
    openTickets: 3,
    totalTickets: 4,
    health: 'attention',
    grade: 'C',
    startDate: '2026-11-23',
    dueDate: '2027-01-01',
  },
  {
    id: 'e-promo',
    key: 'SALE-2',
    title: 'Tell customers about the sale',
    initiativeId: 'i-sale',
    teamId: 'growth',
    ownerId: 'leo',
    openTickets: 1,
    totalTickets: 2,
    health: 'watch',
    grade: 'B',
    startDate: '2026-12-01',
    dueDate: '2026-12-31',
  },
  {
    id: 'e-stock',
    key: 'SALE-3',
    title: 'Prepare stock and support',
    initiativeId: 'i-sale',
    teamId: 'operations',
    ownerId: 'ben',
    openTickets: 2,
    totalTickets: 2,
    health: 'healthy',
    grade: 'B',
    startDate: '2026-12-07',
    dueDate: '2026-12-30',
  },
]

const SEED_MILESTONES: Milestone[] = [
  { id: 'm-sale-start', title: 'Sale starts', dueDate: '2027-01-01', initiativeId: 'i-sale' },
  { id: 'm-stock-ready', title: 'Sale stock ready', dueDate: '2026-12-30', initiativeId: 'i-sale' },
]

/** Buffer (days) before an incoming slip propagates through a node. None in this story: every day counts. */
const SEED_SLACK_DAYS: Record<string, number> = {}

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
