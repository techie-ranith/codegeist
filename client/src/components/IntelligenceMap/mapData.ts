import { SYSTEM_TREE, type SystemItem } from '../../data/workspace'

export type { SystemItem }

export type NodeStatus = 'healthy' | 'watch' | 'attention' | 'info'

export type MapNode = {
  id: string
  label: string
  badge: string
  status: NodeStatus
  description: string
  insight: string
  impact: string
  connections: string[]
  x: number
  y: number
  icon:
    | 'brain'
    | 'target'
    | 'gavel'
    | 'folder'
    | 'users'
    | 'ticket'
    | 'coins'
    | 'trending'
    | 'wallet'
    | 'shield'
    | 'flag'
  systemTree?: SystemItem[]
}

export type Edge = {
  id: string
  from: string
  to: string
  label: string
  tone: 'green' | 'orange' | 'blue' | 'purple'
  dashed?: boolean
}

export const STATUS_COLORS: Record<
  NodeStatus,
  { border: string; soft: string; label: string }
> = {
  healthy: { border: '#34D399', soft: 'rgba(52,211,153,0.12)', label: 'Healthy' },
  watch: { border: '#F59E0B', soft: 'rgba(245,158,11,0.12)', label: 'Watch' },
  attention: { border: '#F87171', soft: 'rgba(248,113,113,0.12)', label: 'Needs attention' },
  info: { border: '#60A5FA', soft: 'rgba(96,165,250,0.12)', label: 'Monitor' },
}

export const EDGE_COLORS: Record<Edge['tone'], string> = {
  green: '#22C55E',
  orange: '#F59E0B',
  blue: '#3B82F6',
  purple: '#8B5CF6',
}

export const NODES: MapNode[] = [
  {
    id: 'projects',
    label: 'Projects',
    badge: 'B',
    status: 'watch',
    description:
      'Active delivery programs with cross-team dependencies and milestone pressure.',
    insight: '4 projects share a critical path bottleneck on the platform migration.',
    impact: '$1.2M timing exposure if delayed 30 days',
    connections: ['engine', 'teams', 'jira', 'decisions', 'risk'],
    x: 48,
    y: 44,
    icon: 'folder',
    systemTree: SYSTEM_TREE,
  },
  {
    id: 'strategy',
    label: 'Business Strategy',
    badge: 'A',
    status: 'healthy',
    description:
      'Top-level strategic priorities and market bets cascading into initiatives.',
    insight: '3 strategic pillars linked to 18 active initiatives.',
    impact: 'Guides capital allocation',
    connections: ['engine', 'goals', 'decisions'],
    x: 14,
    y: 26,
    icon: 'target',
  },
  {
    id: 'decisions',
    label: 'Executive Decisions',
    badge: 'C · watch',
    status: 'watch',
    description:
      'High-stakes choices awaiting ownership, follow-through, or reassessment.',
    insight: '7 decisions stalled more than 14 days.',
    impact: '$2.1M deferred value at risk',
    connections: ['engine', 'strategy', 'projects'],
    x: 36,
    y: 14,
    icon: 'gavel',
  },
  {
    id: 'goals',
    label: 'Business Goals',
    badge: 'A',
    status: 'healthy',
    description:
      'OKRs and outcome targets that define success for the planning cycle.',
    insight: '2 Q4 goals depend on the delayed platform migration.',
    impact: 'Outcome alignment layer',
    connections: ['engine', 'strategy', 'revenue'],
    x: 66,
    y: 14,
    icon: 'flag',
  },
  {
    id: 'engine',
    label: 'AI Intelligence',
    badge: 'AI',
    status: 'healthy',
    description:
      'Central graph intelligence mapping decisions, work, and outcomes.',
    insight: 'Correlating 1,240 live signals across strategy, delivery, and finance.',
    impact: 'Single source of organizational truth',
    connections: [
      'strategy',
      'decisions',
      'projects',
      'teams',
      'jira',
      'financial',
      'revenue',
      'costs',
      'risk',
      'goals',
    ],
    x: 16,
    y: 52,
    icon: 'brain',
  },
  {
    id: 'teams',
    label: 'Teams',
    badge: 'B',
    status: 'healthy',
    description:
      'Squads and functions responsible for delivering work across the graph.',
    insight: 'Platform team capacity at 118% this sprint.',
    impact: 'Capacity & ownership map',
    connections: ['engine', 'projects', 'jira'],
    x: 84,
    y: 32,
    icon: 'users',
  },
  {
    id: 'jira',
    label: 'Jira Work Items',
    badge: 'C',
    status: 'attention',
    description:
      'Granular tickets and epics that reveal where execution is stuck.',
    insight: '23 blocked tickets on the auth redesign epic.',
    impact: 'Ground-truth delivery signal',
    connections: ['engine', 'projects', 'teams', 'risk'],
    x: 86,
    y: 58,
    icon: 'ticket',
  },
  {
    id: 'risk',
    label: 'Risk Analysis',
    badge: 'C · watch',
    status: 'watch',
    description:
      'AI-scored operational and delivery risks with predicted blast radius.',
    insight: 'High-severity dependency risk on the Settlement path.',
    impact: 'Early-warning layer',
    connections: ['engine', 'jira', 'costs', 'projects'],
    x: 64,
    y: 76,
    icon: 'shield',
  },
  {
    id: 'costs',
    label: 'Operational Costs',
    badge: 'B',
    status: 'info',
    description:
      'Avoidable spend from rework, idle capacity, and prolonged cycles.',
    insight: '$12K avoidable cost exposure per delay day.',
    impact: 'Cost leakage visibility',
    connections: ['engine', 'risk', 'financial'],
    x: 38,
    y: 80,
    icon: 'wallet',
  },
  {
    id: 'financial',
    label: 'Financial Outcomes',
    badge: 'A',
    status: 'info',
    description:
      'Aggregated P&L consequences of organizational friction and delay.',
    insight: 'Finance layer linked to 9 risk-weighted initiatives.',
    impact: 'Outcome ledger',
    connections: ['engine', 'revenue', 'costs'],
    x: 14,
    y: 76,
    icon: 'coins',
  },
  {
    id: 'revenue',
    label: 'Revenue Impact',
    badge: 'B',
    status: 'watch',
    description:
      'Timing and magnitude of revenue exposure tied to delayed releases.',
    insight: '$40K revenue timing exposure per delay day.',
    impact: 'Top-line sensitivity',
    connections: ['engine', 'goals', 'financial'],
    x: 82,
    y: 80,
    icon: 'trending',
  },
]

export const EDGES: Edge[] = [
  { id: 'e1', from: 'strategy', to: 'decisions', label: 'informs', tone: 'green' },
  { id: 'e2', from: 'decisions', to: 'projects', label: 'drives execution', tone: 'orange', dashed: true },
  { id: 'e3', from: 'strategy', to: 'engine', label: 'aligns', tone: 'green' },
  { id: 'e4', from: 'engine', to: 'projects', label: 'maps dependencies', tone: 'green' },
  { id: 'e5', from: 'goals', to: 'projects', label: 'success criteria', tone: 'green' },
  { id: 'e6', from: 'projects', to: 'teams', label: 'owns delivery', tone: 'green' },
  { id: 'e7', from: 'teams', to: 'jira', label: 'breaks down work', tone: 'blue', dashed: true },
  { id: 'e8', from: 'projects', to: 'jira', label: 'epics & tickets', tone: 'blue' },
  { id: 'e9', from: 'jira', to: 'risk', label: 'surfaces blockers', tone: 'orange', dashed: true },
  { id: 'e10', from: 'projects', to: 'risk', label: 'critical path', tone: 'orange', dashed: true },
  { id: 'e11', from: 'risk', to: 'costs', label: 'cost exposure', tone: 'blue', dashed: true },
  { id: 'e12', from: 'costs', to: 'financial', label: 'P&L impact', tone: 'purple' },
  { id: 'e13', from: 'goals', to: 'revenue', label: 'ties to revenue', tone: 'orange', dashed: true },
  { id: 'e14', from: 'financial', to: 'engine', label: 'outcome signals', tone: 'purple' },
  { id: 'e15', from: 'revenue', to: 'risk', label: 'timing risk', tone: 'orange', dashed: true },
]

export type ContextAlert = {
  id: string
  severity: 'attention' | 'watch' | 'minor'
  title: string
  body: string
  relatedNodeId: string
}

export const CONTEXT_ALERTS: ContextAlert[] = [
  {
    id: 'a1',
    severity: 'attention',
    title: 'Critical project path is fragile',
    body: 'Platform migration shares a blocked auth epic with 23 open tickets — delay cascades into Q4 goals.',
    relatedNodeId: 'projects',
  },
  {
    id: 'a2',
    severity: 'watch',
    title: 'Executive decisions are stalling',
    body: '7 decisions have had no owner update for 14+ days, deferring an estimated $2.1M in value.',
    relatedNodeId: 'decisions',
  },
  {
    id: 'a3',
    severity: 'watch',
    title: 'Revenue timing can slip',
    body: 'Two strategic goals depend on releases currently sitting on the critical path.',
    relatedNodeId: 'revenue',
  },
  {
    id: 'a4',
    severity: 'minor',
    title: 'Team capacity is elevated',
    body: 'Platform team is at 118% planned capacity for the current sprint.',
    relatedNodeId: 'teams',
  },
]

export function getNode(id: string): MapNode | undefined {
  return NODES.find((n) => n.id === id)
}
