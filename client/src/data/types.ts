/** Shared domain types for ImpactMesh mock data and services. */
import type { Calculation, SimulationResult } from '../lib/impact'

export type TeamId = 'platform' | 'growth' | 'finance' | 'operations'

export type Health = 'healthy' | 'watch' | 'attention' | 'info'
export type Grade = 'A' | 'B' | 'C' | 'AI'

export type Team = {
  id: TeamId
  name: string
  leadId: string
  capacityPct: number
  headcount: number
}

export type Person = {
  id: string
  name: string
  initials: string
  role: string
  teamId: TeamId
}

export type EntityType =
  | 'goal'
  | 'initiative'
  | 'epic'
  | 'milestone'
  | 'decision'
  | 'team'
  | 'issue'

/** A node in the organisational graph (goals, initiatives, epics, milestones, decisions, teams). */
export type GraphEntity = {
  id: string
  type: EntityType
  label: string
  /** Short reference such as an epic key (SALE-1) or decision key (DEC-01). */
  ref?: string
  health: Health
  grade: Grade
  /** Optional "C · watch" style suffix for degraded items. */
  gradeNote?: string
  teamId?: TeamId
  ownerId?: string
  /** Days of buffer before a slip propagates through this node. */
  slackDays: number
  description: string
}

export type Goal = {
  id: string
  title: string
  ownerId: string
  progressPct: number
  grade: Grade
  health: Health
  quarter: string
  initiativeIds: string[]
}

export type Initiative = {
  id: string
  title: string
  portfolio: 'Delivery Portfolio' | 'Operations Portfolio'
  ownerId: string
  teamId: TeamId
  goalIds: string[]
  epicIds: string[]
  health: Health
  grade: Grade
}

export type Epic = {
  id: string
  key: string
  title: string
  initiativeId: string
  teamId: TeamId
  ownerId: string
  openTickets: number
  totalTickets: number
  health: Health
  grade: Grade
  startDate: string
  dueDate: string
}

export type Milestone = {
  id: string
  title: string
  dueDate: string
  initiativeId: string
}

export type IssueStatus = 'todo' | 'in_progress' | 'blocked' | 'done'

export type IssueHistoryEvent = {
  date: string
  kind: 'status' | 'due' | 'assignee' | 'created'
  from?: string
  to: string
  by: string
}

export type Issue = {
  key: string
  title: string
  type: 'Story' | 'Task' | 'Bug' | 'Spike'
  status: IssueStatus
  assigneeId: string | null
  teamId: TeamId
  epicId: string
  startDate: string
  dueDate: string
  daysInStatus: number
  /** Keys of issues this issue blocks (Jira "blocks" link). */
  blocks: string[]
  decisionId?: string
  aiFlagged?: boolean
  aiFlagReason?: string
  history: IssueHistoryEvent[]
}

export type DecisionStatus = 'on_track' | 'stalled' | 'changed' | 'unimplemented'

export type DecisionChange = {
  date: string
  field: string
  before: string
  after: string
  by: string
}

export type Decision = {
  id: string
  key: string
  title: string
  /** Decision text as extracted from Confluence by AI. */
  text: string
  confluencePage: { title: string; space: string; url: string }
  ownerId: string
  approvedAt: string
  /** Days since the owner last posted an update. */
  daysSinceUpdate: number
  status: DecisionStatus
  progressPct: number
  linkedIssueKeys: string[]
  /** Explicit business input used for the deferred-value formula. */
  valuePerDay: number
  valueBasis: string
  epicIds: string[]
  milestoneId?: string
  changeLog: DecisionChange[]
  escalation?: { recommendation: string; to: string }
}

export type RelationshipSource = 'jira' | 'confluence' | 'ai-inferred'

export type RelationshipKind =
  | 'drives'
  | 'blocks'
  | 'delivers'
  | 'contributes'
  | 'owns'
  | 'depends'

export type Relationship = {
  id: string
  from: string
  to: string
  kind: RelationshipKind
  label: string
  source: RelationshipSource
  confirmed: boolean
  /** Rejected AI suggestions are kept for audit but ignored by the graph. */
  rejected?: boolean
  critical?: boolean
  /** Evidence snippets for AI-inferred links. */
  evidence?: { source: string; snippet: string }[]
  confidence?: number
}

export type FinancialModel = 'cost' | 'revenue' | 'benefit'

export type AuditEntry = {
  date: string
  by: string
  field: string
  before: string
  after: string
}

/** Explicit business inputs that drive every $ figure. Owned and editable by people, never by AI. */
export type FinancialProfile = {
  id: string
  entityId: string
  initiativeId: string
  name: string
  /** Optional plain-English note shown next to the inputs. */
  note?: string
  model: FinancialModel
  expectedAnnualRevenue: number
  dailyCost: number
  marginPct: number
  targetSavings: number
  /** Benefit uplift applied to expectedAnnualRevenue for "benefit" models. */
  upliftPct: number
  benefitStartDate: string
  ownerId: string
  updatedAt: string
  audit: AuditEntry[]
}

export type Insight = {
  id: string
  severity: 'attention' | 'watch' | 'minor'
  title: string
  body: string
  href: string
  relatedNodeId: string
  /** $ value used for ranking in the CFO view. */
  valueAtRisk: number
  /** Formula behind valueAtRisk. */
  calculations?: Calculation[]
  action: { label: string; href: string }
}

export type ActivityItem = {
  id: string
  at: string
  kind: 'decision-approved' | 'ticket-blocked' | 'ai-link' | 'input-updated' | 'report-published'
  text: string
  actorId: string
  relationshipId?: string
  href?: string
}

export type Kpi = {
  id: string
  label: string
  value: number
  format: 'usd' | 'count' | 'pct'
  delta: number
  /** true when a positive delta is good. */
  upIsGood: boolean
  trend: number[]
  focus: ('ceo' | 'cfo' | 'cto' | 'pmo' | 'lead')[]
}

export type Report = {
  id: string
  title: string
  targetId: string
  delayDays: number
  authorId: string
  createdAt: string
  published: boolean
  confluenceUrl?: string
  /** Confluence page id once published for real. */
  publishedPageId?: string
  /** Simulation result frozen at publish time, so a published report's numbers don't drift. */
  snapshot?: SimulationResult
  summary: string
  /** `brief`: an executive brief — the brief leads the page, the simulation is the evidence. */
  kind?: 'simulation' | 'brief'
}

export type DataSource = {
  id: string
  name: string
  /** `planned`: shown for roadmap honesty — not connected and not requested by the app. */
  status: 'connected' | 'syncing' | 'error' | 'planned'
  lastSync: string
  itemsSynced: number
  scopes: string[]
  description: string
}

export type Rules = {
  stallThresholdDays: number
  capacityWarningPct: number
  criticalPathDefinition: 'zero-slack' | 'any-blocker'
  includeAiInferredInSimulation: boolean
  notifyOnStall: boolean
  notifyOnCriticalBlock: boolean
  weeklyDigest: boolean
}

export type Persona = 'ceo' | 'cfo' | 'cto' | 'pmo' | 'lead'
