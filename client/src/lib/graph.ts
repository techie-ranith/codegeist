/** Pure assembly of the org graph from raw records. Shared by services and tests. */
import type {
  Decision,
  Epic,
  GraphEntity,
  Goal,
  Health,
  Initiative,
  Issue,
  Milestone,
  Relationship,
  Team,
} from '../data/types'
import type { ImpactEdge, ImpactNode } from './impact'

export type GraphInput = {
  goals: Goal[]
  initiatives: Initiative[]
  epics: Epic[]
  milestones: Milestone[]
  decisions: Decision[]
  teams: Team[]
  issues: Issue[]
  relationships: Relationship[]
  slack: Record<string, number>
}

const DECISION_HEALTH: Record<Decision['status'], Health> = {
  on_track: 'healthy',
  stalled: 'watch',
  changed: 'watch',
  unimplemented: 'attention',
}

const MILESTONE_HEALTH: Record<string, Health> = {
  'm-gateway': 'attention',
  'm-billing': 'watch',
  'm-onboarding': 'healthy',
  'm-erp': 'watch',
}

export function teamEntityId(teamId: string) {
  return `t-${teamId}`
}

export function buildEntities(input: GraphInput): GraphEntity[] {
  const slack = (id: string) => input.slack[id] ?? 0
  const list: GraphEntity[] = [
    ...input.goals.map<GraphEntity>((g) => ({
      id: g.id,
      type: 'goal',
      label: g.title,
      health: g.health,
      grade: g.grade,
      gradeNote: g.health === 'watch' ? 'watch' : undefined,
      ownerId: g.ownerId,
      slackDays: slack(g.id),
      description: `${g.quarter} goal · ${g.progressPct}% progress`,
    })),
    ...input.initiatives.map<GraphEntity>((i) => ({
      id: i.id,
      type: 'initiative',
      label: i.title,
      health: i.health,
      grade: i.grade,
      teamId: i.teamId,
      ownerId: i.ownerId,
      slackDays: slack(i.id),
      description: `${i.portfolio} · ${i.epicIds.length} epics`,
    })),
    ...input.epics.map<GraphEntity>((e) => ({
      id: e.id,
      type: 'epic',
      label: e.title,
      ref: e.key,
      health: e.health,
      grade: e.grade,
      gradeNote: e.health === 'attention' ? undefined : e.health === 'watch' ? 'watch' : undefined,
      teamId: e.teamId,
      ownerId: e.ownerId,
      slackDays: slack(e.id),
      description: `${e.openTickets} open of ${e.totalTickets} tickets · due ${e.dueDate}`,
    })),
    ...input.milestones.map<GraphEntity>((m) => ({
      id: m.id,
      type: 'milestone',
      label: m.title,
      health: MILESTONE_HEALTH[m.id] ?? 'info',
      grade: MILESTONE_HEALTH[m.id] === 'attention' ? 'C' : MILESTONE_HEALTH[m.id] === 'healthy' ? 'A' : 'B',
      slackDays: slack(m.id),
      description: `Milestone · due ${m.dueDate}`,
    })),
    ...input.decisions.map<GraphEntity>((d) => ({
      id: d.id,
      type: 'decision',
      label: d.title,
      ref: d.key,
      health: DECISION_HEALTH[d.status],
      grade: d.status === 'on_track' ? 'A' : 'C',
      gradeNote: d.status === 'stalled' || d.status === 'changed' ? 'watch' : undefined,
      ownerId: d.ownerId,
      slackDays: slack(d.id),
      description: `Decision approved ${d.approvedAt}`,
    })),
    ...input.teams.map<GraphEntity>((t) => ({
      id: teamEntityId(t.id),
      type: 'team',
      label: `${t.name} team`,
      health: t.capacityPct > 100 ? 'attention' : t.capacityPct > 90 ? 'watch' : 'healthy',
      grade: t.capacityPct > 100 ? 'C' : 'B',
      teamId: t.id,
      ownerId: t.leadId,
      slackDays: 0,
      description: `${t.headcount} people · ${t.capacityPct}% capacity`,
    })),
  ]
  return list
}

/** Relationship edges plus Jira-derived issue edges (issue → epic, issue → blocked issue). */
export function buildImpactEdges(relationships: Relationship[], issues: Issue[]): ImpactEdge[] {
  const rel: ImpactEdge[] = relationships.map((r) => ({
    id: r.id,
    from: r.from,
    to: r.to,
    kind: r.kind,
    label: r.label,
    source: r.source,
    confirmed: r.confirmed,
    rejected: r.rejected,
  }))
  const issueEdges: ImpactEdge[] = issues.flatMap((i) => {
    if (i.status === 'done') return []
    return [
      {
        id: `ri-${i.key}`,
        from: i.key,
        to: i.epicId,
        kind: 'rolls-up' as const,
        label: 'rolls up to',
        source: 'jira' as const,
        confirmed: true,
      },
      ...i.blocks.map((b) => ({
        id: `rb-${i.key}-${b}`,
        from: i.key,
        to: b,
        kind: 'blocks' as const,
        label: 'blocks',
        source: 'jira' as const,
        confirmed: true,
      })),
    ]
  })
  return [...rel, ...issueEdges]
}

export function buildImpactNodes(entities: GraphEntity[], issues: Issue[]): ImpactNode[] {
  return [
    ...entities.map((e) => ({ id: e.id, slackDays: e.slackDays })),
    ...issues.map((i) => ({ id: i.key, slackDays: 0 })),
  ]
}
