/**
 * Service layer. Every component reads data through these functions.
 *
 * Reads are synchronous selectors over the workspace store (`*Now`), with async
 * `get*` wrappers for the pages that load through `useAsync`. In the Forge build
 * the store is hydrated once per mount from the `snapshot.get` resolver, so reads
 * never leave the browser — that is what keeps the simulator slider instant.
 *
 * Writes go through `configureServices({ remote })`: when a remote is set (Forge),
 * each mutation is applied optimistically, sent to its resolver, and reconciled
 * with the authoritative patch the resolver returns. With no remote (the web
 * demo), the same `mutations.*` state transitions run locally.
 *
 * This module is pure — no React, no browser APIs — so the Forge resolver bundle
 * runs it too: it hydrates the store from Forge Storage and calls the very same
 * functions, which is why a Rovo answer and the on-screen figure always agree.
 */
import { EPICS, GOALS, INITIATIVES, MILESTONES, PEOPLE, SLACK_DAYS, TEAMS, TODAY, setOrg, type Org } from '../data/org'
import { DATA_SOURCES, DEMO_TARGETS, KPI_TRENDS, SYSTEM_TREE } from '../data/workspace'
import type {
  ActivityItem,
  Decision,
  Epic,
  FinancialProfile,
  GraphEntity,
  Health,
  Initiative,
  Issue,
  Kpi,
  Person,
  Relationship,
  Report,
  Rules,
  Team,
  TeamId,
  DataSource,
  Insight,
  Goal,
  Milestone,
} from '../data/types'
import {
  decisionDeferredValue,
  engineerCost,
  evaluateInterventions,
  profileCalculations,
  simulateDelay,
  sumCalculations,
  zeroCost,
  type Calculation,
  type EvaluatedIntervention,
  type ImpactEdge,
  type ImpactNode,
  type InterventionSpec,
  type SimulationResult,
} from '../lib/impact'
import { buildEntities, buildImpactEdges, buildImpactNodes, teamEntityId } from '../lib/graph'
import { usd, usdShort } from '../lib/format'
import { getState, getVersion, replaceState, touch, update, type CreatedJiraIssue } from './store.core'

export type { SimulationResult, Calculation, EvaluatedIntervention } from '../lib/impact'
export { TODAY }
/** "Now" on the app clock. The demo freezes it, so relative times stay stable. */
export let NOW_ISO = `${TODAY}T10:05:00Z`

// ── Transport ──────────────────────────────────────────────────────────────

/** Calls a Forge resolver. The client bridge applies any returned `patch`. */
export type Remote = { call<T = unknown>(key: string, payload?: unknown): Promise<T> }
export type Actor = { id: string; name: string }

let latency = 240
let remote: Remote | null = null
let actor: Actor = { id: 'you', name: 'You' }
let siteUrl = 'https://thecompany.atlassian.net'
/** accountId → display name, for actors who are not in the org's people list. */
let directory: Record<string, string> = {}

export function configureServices(opts: {
  latency?: number
  remote?: Remote | null
  actor?: Actor
  siteUrl?: string
  directory?: Record<string, string>
}) {
  if (opts.latency !== undefined) latency = opts.latency
  if (opts.remote !== undefined) remote = opts.remote
  if (opts.actor) actor = opts.actor
  if (opts.siteUrl) siteUrl = opts.siteUrl.replace(/\/$/, '')
  // Replaced, never merged: the resolver reuses warm containers across invocations.
  if (opts.directory) directory = { ...opts.directory }
}

export function isRemote(): boolean {
  return remote !== null
}
export function getRemote(): Remote | null {
  return remote
}
export function currentActor(): Actor {
  return actor
}
/** Base URL of the Atlassian site this app is installed on. */
export function siteBaseUrl(): string {
  return siteUrl
}

function respond<T>(fn: () => T, ms = 240): Promise<T> {
  const delay = latency === 0 ? 0 : ms
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(fn())
      } catch (e) {
        reject(e)
      }
    }, delay)
  })
}

/** Applies a write locally first so the UI responds instantly; rolls back if the resolver refuses. */
async function optimistic<T>(apply: () => void, send: () => Promise<T>): Promise<T> {
  const before = getState()
  apply()
  try {
    return await send()
  } catch (e) {
    replaceState(before)
    throw e
  }
}

export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} could not be found.`)
    this.name = 'NotFoundError'
  }
}

/** A request the user can fix (bad value, missing field) — as opposed to a bug. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

// ── People & teams ─────────────────────────────────────────────────────────

let peopleById = new Map(PEOPLE.map((p) => [p.id, p]))
let teamById = new Map(TEAMS.map((t) => [t.id, t]))

/**
 * Swaps in a tenant's org (teams, people, epics, clock …). `data/org` exports live
 * bindings, so every importer sees the new values; the indexes here are rebuilt.
 */
export function applyOrg(org: Org) {
  setOrg(org)
  peopleById = new Map(PEOPLE.map((p) => [p.id, p]))
  teamById = new Map(TEAMS.map((t) => [t.id, t]))
  NOW_ISO = `${TODAY}T10:05:00Z`
  snapshot = null
  touch()
}

export function getPerson(id: string | null | undefined): Person | undefined {
  return id ? peopleById.get(id) : undefined
}
export function personName(id: string | null | undefined): string {
  if (!id) return 'Unassigned'
  if (id === 'ai') return 'ImpactMesh AI'
  if (id === 'system') return 'ImpactMesh'
  if (id === actor.id) return actor.name
  if (id === 'you') return 'You'
  return getPerson(id)?.name ?? directory[id] ?? 'Unknown user'
}
export function getTeam(id: TeamId): Team {
  return teamById.get(id)!
}
export function listPeople(): Person[] {
  return PEOPLE
}
export function listTeams(): Team[] {
  return TEAMS
}

// ── Graph snapshot (memoised per store version) ────────────────────────────

type Snapshot = {
  version: number
  entities: GraphEntity[]
  entityById: Map<string, GraphEntity>
  edges: ImpactEdge[]
  nodes: ImpactNode[]
  labels: Record<string, string>
  critical: Set<string>
}

let snapshot: Snapshot | null = null

export function graphSnapshot(): Snapshot {
  const v = getVersion()
  if (snapshot && snapshot.version === v) return snapshot
  const s = getState()
  const entities = buildEntities({
    goals: GOALS,
    initiatives: INITIATIVES,
    epics: EPICS,
    milestones: MILESTONES,
    decisions: s.decisions,
    teams: TEAMS,
    issues: s.issues,
    relationships: s.relationships,
    slack: SLACK_DAYS,
  })
  const labels: Record<string, string> = {}
  for (const e of entities) labels[e.id] = e.label
  for (const i of s.issues) labels[i.key] = `${i.key} ${i.title}`
  const critical = new Set<string>()
  for (const r of s.relationships) {
    if (r.critical && !r.rejected) {
      critical.add(r.from)
      critical.add(r.to)
    }
  }
  if (s.rules.criticalPathDefinition === 'any-blocker') {
    for (const i of s.issues) if (i.status === 'blocked') critical.add(i.epicId)
  }
  snapshot = {
    version: v,
    entities,
    entityById: new Map(entities.map((e) => [e.id, e])),
    edges: buildImpactEdges(s.relationships, s.issues),
    nodes: buildImpactNodes(entities, s.issues),
    labels,
    critical,
  }
  return snapshot
}

export type EntityRef = {
  id: string
  type: GraphEntity['type']
  label: string
  ref?: string
  health: Health
  grade: GraphEntity['grade']
  gradeNote?: string
  teamId?: TeamId
  ownerId?: string | null
  href: string
}

const ISSUE_HEALTH: Record<Issue['status'], Health> = {
  blocked: 'attention',
  in_progress: 'info',
  todo: 'info',
  done: 'healthy',
}

export function entityHref(id: string, type: GraphEntity['type']): string {
  switch (type) {
    case 'decision':
      return `/dashboards/decisions/${id}`
    case 'issue':
      return `/boards?issue=${id}`
    case 'epic':
      return `/dashboards/mission-control?focus=${id}`
    case 'team':
      return `/boards?team=${id.replace(/^t-/, '')}`
    default:
      return `/explore?id=${id}`
  }
}

/** Resolves any graph id (entity id or Jira issue key) to a display reference. */
export function describeNode(id: string): EntityRef | undefined {
  const e = graphSnapshot().entityById.get(id)
  if (e) {
    return {
      id: e.id,
      type: e.type,
      label: e.label,
      ref: e.ref,
      health: e.health,
      grade: e.grade,
      gradeNote: e.gradeNote,
      teamId: e.teamId,
      ownerId: e.ownerId,
      href: entityHref(e.id, e.type),
    }
  }
  const issue = getState().issues.find((i) => i.key === id)
  if (issue) {
    return {
      id: issue.key,
      type: 'issue',
      label: issue.title,
      ref: issue.key,
      health: ISSUE_HEALTH[issue.status],
      grade: issue.status === 'blocked' ? 'C' : issue.status === 'done' ? 'A' : 'B',
      teamId: issue.teamId,
      ownerId: issue.assigneeId,
      href: entityHref(issue.key, 'issue'),
    }
  }
  return undefined
}

export function isCritical(id: string): boolean {
  return graphSnapshot().critical.has(id)
}

/** Entities and relationships for graph views (issue-level edges excluded). */
export function graphViewNow(): { entities: GraphEntity[]; relationships: Relationship[] } {
  const snap = graphSnapshot()
  return {
    entities: snap.entities,
    relationships: getState().relationships.filter((r) => !r.rejected),
  }
}

export function getDependencyGraph() {
  return respond(graphViewNow)
}

// ── Simulation ─────────────────────────────────────────────────────────────

/** "dep:<relationshipId>" targets simulate the dependent side of a dependency. */
export function resolveTarget(targetId: string): string {
  if (targetId.startsWith('dep:')) {
    const rel = getState().relationships.find((r) => r.id === targetId.slice(4))
    return rel?.to ?? targetId
  }
  return targetId
}

export function simulateNow(targetId: string, days: number, includeAiInferred?: boolean): SimulationResult {
  const snap = graphSnapshot()
  const s = getState()
  return simulateDelay({
    targetId: resolveTarget(targetId),
    delayDays: days,
    nodes: snap.nodes,
    edges: snap.edges,
    profiles: s.profiles,
    labels: snap.labels,
    opts: { includeAiInferred: includeAiInferred ?? s.rules.includeAiInferredInSimulation },
  })
}

export function simulateImpact(targetId: string, days: number, includeAiInferred?: boolean) {
  return respond(() => {
    if (!describeNode(resolveTarget(targetId))) throw new NotFoundError(`Target “${targetId}”`)
    return simulateNow(targetId, days, includeAiInferred)
  }, 420)
}

function upstreamDecision(targetId: string): Decision | undefined {
  const s = getState()
  const direct = s.decisions.find((d) => d.id === targetId)
  if (direct) return direct
  const edges = graphSnapshot().edges
  const seen = new Set<string>([targetId])
  let frontier = [targetId]
  for (let hop = 0; hop < 4 && frontier.length; hop++) {
    const next: string[] = []
    for (const id of frontier) {
      for (const e of edges) {
        if (e.to !== id || e.kind === 'owns' || e.rejected) continue
        const d = s.decisions.find((x) => x.id === e.from)
        if (d && d.status !== 'on_track') return d
        if (!seen.has(e.from)) {
          seen.add(e.from)
          next.push(e.from)
        }
      }
    }
    // Also climb from issues to their epic.
    for (const id of frontier) {
      const issue = s.issues.find((i) => i.key === id)
      if (issue && !seen.has(issue.epicId)) {
        seen.add(issue.epicId)
        next.push(issue.epicId)
      }
    }
    frontier = next
  }
  return undefined
}

function contextFor(targetId: string): { epic?: Epic; initiative?: Initiative; teamId: TeamId; ref: string; project: string } {
  const s = getState()
  const id = resolveTarget(targetId)
  const issue = s.issues.find((i) => i.key === id)
  let epic = EPICS.find((e) => e.id === (issue ? issue.epicId : id))
  const decision = s.decisions.find((d) => d.id === id)
  if (!epic && decision) epic = EPICS.find((e) => e.id === decision.epicIds[0])
  const milestone = MILESTONES.find((m) => m.id === id)
  let initiative = INITIATIVES.find((i) => i.id === (epic?.initiativeId ?? milestone?.initiativeId ?? id))
  if (!initiative && GOALS.some((g) => g.id === id)) {
    initiative = INITIATIVES.find((i) => i.id === GOALS.find((g) => g.id === id)!.initiativeIds[0])
  }
  if (!epic && initiative) epic = EPICS.find((e) => e.id === initiative!.epicIds[0])
  const ref = issue?.key ?? describeNode(id)?.ref ?? epic?.key ?? id
  const project = (issue?.key ?? epic?.key ?? 'SALE-0').split('-')[0]
  return { epic, initiative, teamId: issue?.teamId ?? epic?.teamId ?? initiative?.teamId ?? 'platform', ref, project }
}

/** Deterministic intervention options for a slip. */
export function interventionSpecsNow(targetId: string, days: number): InterventionSpec[] {
  const { epic, initiative, teamId, ref, project } = contextFor(targetId)
  const label = describeNode(resolveTarget(targetId))?.label ?? targetId
  const decision = upstreamDecision(resolveTarget(targetId))
  const specs: InterventionSpec[] = []

  if (decision) {
    specs.push({
      id: 'escalate',
      title: `Escalate ${decision.key} to ${personName(decision.ownerId)}`,
      description:
        decision.escalation?.recommendation ??
        `Escalate ${decision.key} “${decision.title}” to ${personName(decision.ownerId)} and ask for an owner update within 2 days.`,
      daysRecovered: Math.round((days * 2) / 3),
      cost: zeroCost('decision owner time'),
      risk: 'low',
      riskNote: 'Relies on the owner responding this week.',
      jira: {
        project,
        issueType: 'Task',
        summary: `Escalation: ${decision.key} ${decision.title} — unblock ${label}`,
        assigneeId: decision.ownerId,
        links: [
          { type: 'relates to', key: ref },
          ...decision.linkedIssueKeys.slice(0, 2).map((k) => ({ type: 'relates to', key: k })),
        ],
        labels: ['impactmesh', 'escalation'],
      },
    })
  } else if (initiative) {
    specs.push({
      id: 'escalate',
      title: 'Escalate to initiative owner',
      description: `Escalate the slip on ${label} to ${personName(initiative.ownerId)}, owner of ${initiative.title}.`,
      daysRecovered: Math.round((days * 2) / 3),
      cost: zeroCost('owner time'),
      risk: 'low',
      riskNote: 'Relies on the owner re-prioritising this sprint.',
      jira: {
        project,
        issueType: 'Task',
        summary: `Escalation: ${label} is slipping ${days} days`,
        assigneeId: initiative.ownerId,
        links: [{ type: 'relates to', key: ref }],
        labels: ['impactmesh', 'escalation'],
      },
    })
  }

  const donor: TeamId = teamId === 'growth' ? 'operations' : 'growth'
  const donorTeam = getTeam(donor)
  specs.push({
    id: 'add-engineer',
    title: `Borrow 1 person from ${donorTeam.name}`,
    description: `Move one person from ${donorTeam.name} onto ${label} until it is back on track.`,
    daysRecovered: Math.round(days * 0.4),
    cost: engineerCost(days),
    risk: 'medium',
    riskNote: `${donorTeam.name} loses one person for ${days + 10} days.`,
    jira: {
      project,
      issueType: 'Task',
      summary: `Temporary help: 1 person from ${donorTeam.name} on ${label}`,
      assigneeId: donorTeam.leadId,
      links: [{ type: 'relates to', key: ref }],
      labels: ['impactmesh', 'capacity'],
    },
  })

  const siblings = initiative ? EPICS.filter((e) => e.initiativeId === initiative.id && e.id !== epic?.id) : []
  const descope = siblings.find((e) => e.health !== 'attention') ?? siblings[0]
  specs.push({
    id: 'descope',
    title: descope ? `Postpone ${descope.title}` : 'Do a smaller first version',
    description: descope
      ? `Move ${descope.title} (${descope.key}) to later to free people for ${label}.`
      : `Cut the nice-to-haves from ${label} and do only what the deadline needs.`,
    daysRecovered: Math.round(days * 0.5),
    cost: zeroCost('scope deferred, no spend'),
    risk: 'high',
    riskNote: descope ? `Delays the benefits of ${descope.title} and needs a decision.` : 'The rest has to be done later.',
    jira: {
      project,
      issueType: 'Task',
      summary: descope ? `Postpone ${descope.key} ${descope.title}` : `Agree a smaller first version of ${label}`,
      assigneeId: initiative?.ownerId ?? epic?.ownerId ?? getTeam(teamId).leadId,
      links: [{ type: 'relates to', key: descope?.key ?? ref }],
      labels: ['impactmesh', 'scope'],
    },
  })
  return specs
}

export function interventionsNow(targetId: string, days: number, includeAiInferred?: boolean): EvaluatedIntervention[] {
  const base = simulateNow(targetId, days, includeAiInferred)
  return evaluateInterventions(base, interventionSpecsNow(targetId, days), (d) =>
    simulateNow(targetId, d, includeAiInferred),
  )
}

export type SimulationTarget = {
  id: string
  kind: 'decision' | 'project' | 'dependency' | 'ticket'
  label: string
  ref?: string
  sub: string
}

export function simulationTargetsNow(): SimulationTarget[] {
  const s = getState()
  const label = (id: string) => describeNode(id)?.label ?? id
  return [
    ...s.decisions.map<SimulationTarget>((d) => ({ id: d.id, kind: 'decision', label: d.title, ref: d.key, sub: `Owner ${personName(d.ownerId)}` })),
    ...INITIATIVES.map<SimulationTarget>((i) => ({ id: i.id, kind: 'project', label: i.title, sub: `Initiative · ${i.portfolio}` })),
    ...EPICS.map<SimulationTarget>((e) => ({ id: e.id, kind: 'project', label: e.title, ref: e.key, sub: `Epic · ${getTeam(e.teamId).name}` })),
    ...MILESTONES.map<SimulationTarget>((m) => ({ id: m.id, kind: 'project', label: m.title, sub: `Milestone · ${m.dueDate}` })),
    ...s.relationships
      .filter((r) => (r.kind === 'blocks' || r.kind === 'depends') && !r.rejected)
      .map<SimulationTarget>((r) => ({
        id: `dep:${r.id}`,
        kind: 'dependency',
        label: `${label(r.from)} → ${label(r.to)}`,
        sub: `${r.label} · ${r.source === 'ai-inferred' && !r.confirmed ? 'AI-inferred' : 'confirmed'}`,
      })),
    ...s.issues
      .filter((i) => i.status !== 'done')
      .map<SimulationTarget>((i) => ({ id: i.key, kind: 'ticket', label: i.title, ref: i.key, sub: `${getTeam(i.teamId).name} · ${personName(i.assigneeId)}` })),
  ]
}

export function getSimulationTargets() {
  return respond(simulationTargetsNow, 120)
}

// ── Jira / Confluence write-back (always behind an Approve step) ───────────

export type JiraDraft = InterventionSpec['jira']

/** Demo-only key allocation; a real Jira returns the key itself. */
function nextDemoKey(project: string): string {
  const s = getState()
  const numbers = [...s.issues.map((i) => i.key), ...s.created.map((c) => c.key), ...EPICS.map((e) => e.key)]
    .filter((k) => k.startsWith(`${project}-`))
    .map((k) => Number(k.split('-')[1]))
  return `${project}-${Math.max(0, ...numbers) + 1}`
}

export function createJiraIssue(draft: JiraDraft): Promise<CreatedJiraIssue> {
  if (remote) {
    return remote
      .call<{ created: CreatedJiraIssue; notes?: string[] }>('jira.createIssue', { draft })
      .then((r) => ({ ...r.created, notes: r.notes ?? [] }))
  }
  return respond(() => mutations.recordCreatedIssue(draft, nextDemoKey(draft.project)), 650)
}

// ── Decisions ──────────────────────────────────────────────────────────────

export type DecisionView = Decision & {
  owner?: Person
  deferred: Calculation | null
  stalledByRule: boolean
}

function decisionView(d: Decision): DecisionView {
  const threshold = getState().rules.stallThresholdDays
  const stalledByRule = d.status !== 'on_track' && d.daysSinceUpdate >= threshold
  return {
    ...d,
    owner: getPerson(d.ownerId),
    deferred: stalledByRule ? decisionDeferredValue(d.daysSinceUpdate, d.valuePerDay, d.key) : null,
    stalledByRule,
  }
}

export function decisionsNow(): DecisionView[] {
  return getState().decisions.map(decisionView)
}

export function getDecisions() {
  return respond(decisionsNow)
}

export function deferredSummaryNow() {
  const stalled = decisionsNow().filter((d) => d.deferred)
  const calcs = stalled.map((d) => d.deferred!)
  const total = calcs.reduce((s, c) => s + c.result, 0)
  return { count: stalled.length, total, calcs, threshold: getState().rules.stallThresholdDays }
}

export type DecisionTimelineEvent = {
  date: string
  label: string
  kind: 'approved' | 'task' | 'change' | 'milestone' | 'today'
  status?: Issue['status']
  href?: string
}

export function getDecision(id: string) {
  return respond(() => {
    const d = getState().decisions.find((x) => x.id === id)
    if (!d) throw new NotFoundError(`Decision “${id}”`)
    const view = decisionView(d)
    const issues = getState().issues.filter((i) => d.linkedIssueKeys.includes(i.key))
    const epics = EPICS.filter((e) => d.epicIds.includes(e.id))
    const milestone = MILESTONES.find((m) => m.id === d.milestoneId)
    const timeline: DecisionTimelineEvent[] = [
      { date: d.approvedAt, label: `Approved in Confluence`, kind: 'approved' as const },
      ...issues.map((i) => ({
        date: i.startDate,
        label: `${i.key} ${i.title}`,
        kind: 'task' as const,
        status: i.status,
        href: `/boards?issue=${i.key}`,
      })),
      ...d.changeLog.map((c) => ({ date: c.date, label: `${c.field} changed after approval`, kind: 'change' as const })),
      { date: TODAY, label: 'Today', kind: 'today' as const },
      ...(milestone ? [{ date: milestone.dueDate, label: milestone.title, kind: 'milestone' as const }] : []),
    ].sort((a, b) => a.date.localeCompare(b.date))
    const aiLinks = getState().relationships.filter((r) => r.from === d.id && r.source === 'ai-inferred' && !r.rejected)
    return { decision: view, issues, epics, milestone, timeline, aiLinks }
  })
}

// ── Issues / Boards ────────────────────────────────────────────────────────

export type IssueView = Issue & {
  assignee?: Person
  epic: Epic
  initiative: Initiative
  decision?: Decision
  blockedBy: string[]
  critical: boolean
  perDay: SimulationResult
}

function issueView(i: Issue, all: Issue[]): IssueView {
  const epic = EPICS.find((e) => e.id === i.epicId)!
  return {
    ...i,
    assignee: getPerson(i.assigneeId),
    epic,
    initiative: INITIATIVES.find((x) => x.id === epic.initiativeId)!,
    decision: getState().decisions.find((d) => d.id === i.decisionId),
    blockedBy: all.filter((o) => o.blocks.includes(i.key)).map((o) => o.key),
    critical: isCritical(i.epicId),
    perDay: simulateNow(i.key, 1),
  }
}

export function issuesNow(): IssueView[] {
  const all = getState().issues
  return all.map((i) => issueView(i, all))
}

export function getIssues() {
  return respond(issuesNow)
}

export function getIssue(key: string) {
  return respond(() => {
    const all = getState().issues
    const i = all.find((x) => x.key === key)
    if (!i) throw new NotFoundError(`Issue ${key}`)
    return issueView(i, all)
  }, 180)
}

export function getEpics(): Epic[] {
  return EPICS
}
export function getInitiativesNow(): Initiative[] {
  return INITIATIVES
}
export function getMilestones(): Milestone[] {
  return MILESTONES
}
export function getGoalsRaw(): Goal[] {
  return GOALS
}

export type HiddenBlocker = {
  blocker: Issue
  blocked: Issue
  ownerId: string | null
  age: number
  impactedGoals: EntityRef[]
  reason: string
}

export function hiddenBlockersNow(): HiddenBlocker[] {
  const all = getState().issues
  const out: HiddenBlocker[] = []
  for (const i of all) {
    if (i.status === 'done') continue
    for (const key of i.blocks) {
      const j = all.find((x) => x.key === key)
      if (!j || j.teamId === i.teamId) continue
      if (i.assigneeId && i.status !== 'blocked') continue
      const goals = simulateNow(i.key, 1)
        .affected.map((a) => describeNode(a.id))
        .filter((r): r is EntityRef => r?.type === 'goal')
      out.push({
        blocker: i,
        blocked: j,
        ownerId: i.assigneeId,
        age: i.daysInStatus,
        impactedGoals: goals,
        reason: i.assigneeId
          ? `${getTeam(i.teamId).name} item is itself blocked; ${getTeam(j.teamId).name} has no visibility.`
          : `No owner. ${getTeam(j.teamId).name} is waiting on ${getTeam(i.teamId).name}.`,
      })
    }
  }
  return out.sort((a, b) => b.age - a.age)
}

export function getHiddenBlockers() {
  return respond(hiddenBlockersNow)
}

// ── Financial inputs ───────────────────────────────────────────────────────

export function profilesNow(): FinancialProfile[] {
  return getState().profiles
}

export function getFinancialProfiles() {
  return respond(profilesNow)
}

export type EditableProfileField = 'expectedAnnualRevenue' | 'dailyCost' | 'marginPct' | 'targetSavings' | 'upliftPct' | 'benefitStartDate'

export const PROFILE_FIELD_LABEL: Record<EditableProfileField, string> = {
  expectedAnnualRevenue: 'Expected annual revenue',
  dailyCost: 'Daily cost',
  marginPct: 'Margin %',
  targetSavings: 'Target savings',
  upliftPct: 'Uplift %',
  benefitStartDate: 'Benefit start date',
}

function fmtField(field: EditableProfileField, v: number | string): string {
  if (field === 'benefitStartDate') return String(v)
  if (field === 'marginPct' || field === 'upliftPct') return `${v}%`
  return usd(Number(v))
}

export function updateFinancialInput(id: string, field: EditableProfileField, value: number | string): Promise<void> {
  if (remote) {
    const r = remote
    return optimistic(
      () => mutations.updateFinancialInput(id, field, value),
      () => r.call('financials.update', { id, field, value }).then(() => undefined),
    )
  }
  return respond(() => mutations.updateFinancialInput(id, field, value), 200)
}

/** Sets what one day of delay on a decision is worth. CFO only; recorded in the decision's change log. */
export function updateDecisionValue(id: string, valuePerDay: number, valueBasis?: string): Promise<void> {
  if (remote) {
    const r = remote
    return optimistic(
      () => mutations.updateDecisionValue(id, valuePerDay, valueBasis),
      () => r.call('decisions.setValue', { id, valuePerDay, valueBasis }).then(() => undefined),
    )
  }
  return respond(() => mutations.updateDecisionValue(id, valuePerDay, valueBasis), 200)
}

/** Exposure of every profile at a uniform slip, for the ImpactChain summary cards. */
export function exposureSummaryNow(days: number) {
  const calcs = profilesNow().flatMap((p) => profileCalculations(p, days, graphSnapshot().labels[p.entityId]))
  return { days, calcs, totals: sumCalculations(calcs) }
}

// ── Relationships ──────────────────────────────────────────────────────────

export function relationshipsNow(): Relationship[] {
  return getState().relationships
}

export function getRelationships() {
  return respond(relationshipsNow)
}

function relationshipWrite(key: string, payload: unknown, apply: () => void): Promise<void> {
  if (remote) {
    const r = remote
    return optimistic(apply, () => r.call(key, payload).then(() => undefined))
  }
  return respond(apply, 160)
}

export function acceptRelationship(id: string) {
  return relationshipWrite('relationships.accept', { id }, () => mutations.acceptRelationship(id))
}

export function rejectRelationship(id: string) {
  return relationshipWrite('relationships.reject', { id }, () => mutations.rejectRelationship(id))
}

export function editRelationship(id: string, patch: Pick<Relationship, 'label' | 'kind'>) {
  return relationshipWrite('relationships.edit', { id, patch }, () => mutations.editRelationship(id, patch))
}

// ── Goals, KPIs, insights, activity ────────────────────────────────────────

export type GoalView = Goal & {
  owner?: Person
  initiatives: Initiative[]
  exposure: { calcs: Calculation[]; total: number; days: number }
}

export function goalsNow(days = 30): GoalView[] {
  const profiles = profilesNow()
  return GOALS.map((g) => {
    const calcs = profiles
      .filter((p) => simulateNow(p.entityId, 1).affected.some((a) => a.id === g.id))
      .flatMap((p) => profileCalculations(p, days, graphSnapshot().labels[p.entityId]))
      .filter((c) => c.category !== 'gross-profit')
    return {
      ...g,
      owner: getPerson(g.ownerId),
      initiatives: INITIATIVES.filter((i) => g.initiativeIds.includes(i.id)),
      exposure: { calcs, total: calcs.reduce((s, c) => s + c.result, 0), days },
    }
  })
}

export function getGoals() {
  return respond(() => goalsNow())
}

export type KpiView = Kpi & { calculations?: Calculation[]; formulaNote?: string; href: string }

export function kpisNow(): KpiView[] {
  const s = getState()
  const deferred = deferredSummaryNow()
  const slipTarget = DEMO_TARGETS.criticalSlip
  const slipName = describeNode(slipTarget)?.label ?? slipTarget
  const auth = simulateNow(slipTarget, BRIEF_SLIP_DAYS)
  const criticalSlip: Calculation = {
    id: 'kpi-critical-slip',
    label: `Critical-path slip exposure (${slipName}, ${BRIEF_SLIP_DAYS} days)`,
    category: 'cost',
    expression: `Simulated ${BRIEF_SLIP_DAYS}-day slip of ${slipName} = ${usd(auth.totals.total)}`,
    result: auth.totals.total,
    inputs: auth.calculations.filter((c) => c.category !== 'gross-profit').map((c) => ({ label: c.label, value: usd(c.result) })),
  }
  const deferredCalc: Calculation = {
    id: 'kpi-deferred',
    label: `Value deferred by ${deferred.count} stalled decisions`,
    category: 'deferred',
    expression: deferred.calcs.map((c) => usdShort(c.result)).join(' + ') + ` = ${usd(deferred.total)}`,
    result: deferred.total,
    inputs: deferred.calcs.map((c) => ({ label: c.label, value: c.expression })),
  }
  const issues = issuesNow()
  const criticalBlocked = issues.filter((i) => i.critical && i.status === 'blocked').length
  const onTrack = INITIATIVES.filter((i) => i.health !== 'attention').length
  const over = TEAMS.filter((t) => t.capacityPct > s.rules.capacityWarningPct).length
  return [
    {
      id: 'value-at-risk',
      label: 'Total value at risk',
      value: deferred.total + auth.totals.total,
      format: 'usd',
      delta: 23,
      upIsGood: false,
      trend: KPI_TRENDS.valueAtRisk,
      focus: ['ceo', 'cfo'],
      calculations: [deferredCalc, criticalSlip],
      formulaNote: `${usd(deferred.total)} deferred + ${usd(auth.totals.total)} critical-path exposure = ${usd(deferred.total + auth.totals.total)}`,
      href: '/dashboards/impact-chain',
    },
    {
      id: 'decisions-stalled',
      label: `Decisions stalled ${s.rules.stallThresholdDays}+ days`,
      value: deferred.count,
      format: 'count',
      delta: 0,
      upIsGood: false,
      trend: KPI_TRENDS.decisionsStalled,
      focus: ['ceo', 'pmo'],
      href: '/dashboards/decisions',
    },
    {
      id: 'critical-blocked',
      label: 'Critical-path items blocked',
      value: criticalBlocked,
      format: 'count',
      delta: 0,
      upIsGood: false,
      trend: KPI_TRENDS.criticalBlocked,
      focus: ['cto', 'lead', 'pmo'],
      href: '/boards?critical=1&blocked=1',
    },
    {
      id: 'on-track',
      label: 'On-track initiatives',
      value: Math.round((onTrack / INITIATIVES.length) * 100),
      format: 'pct',
      delta: 0,
      upIsGood: true,
      trend: KPI_TRENDS.onTrack,
      focus: ['ceo', 'pmo'],
      href: '/dashboards/impact-chain',
    },
    {
      id: 'over-capacity',
      label: 'Teams over capacity',
      value: over,
      format: 'count',
      delta: 0,
      upIsGood: false,
      trend: KPI_TRENDS.overCapacity,
      focus: ['cto', 'lead'],
      href: '/boards?team=all',
    },
  ]
}

export function insightsNow(): Insight[] {
  const deferred = deferredSummaryNow()
  const slipTarget = DEMO_TARGETS.criticalSlip
  const slip = describeNode(slipTarget)
  const slip30 = simulateNow(slipTarget, BRIEF_SLIP_DAYS)
  const tight = describeNode(DEMO_TARGETS.tightSpot)
  const tight7 = simulateNow(DEMO_TARGETS.tightSpot, 7)
  const topStalled = decisionsNow()
    .filter((d) => d.deferred)
    .sort((a, b) => b.deferred!.result - a.deferred!.result)[0]
  const busiest = [...TEAMS].sort((a, b) => b.capacityPct - a.capacityPct)[0]
  return [
    {
      id: 'a1',
      severity: 'attention',
      title: 'The critical path is blocked',
      body: slip
        ? `${slip.ref ?? slip.id} “${slip.label}” is blocked, and everything after it waits. A ${BRIEF_SLIP_DAYS}-day delay would cost ${usdShort(slip30.totals.total)}.`
        : 'Nothing on the critical path is blocked right now.',
      href: slip?.href ?? '/dashboards/mission-control',
      relatedNodeId: 'projects',
      valueAtRisk: slip30.totals.total,
      calculations: slip30.calculations,
      action: { label: 'Simulate', href: `/simulator?target=${slipTarget}&days=${BRIEF_SLIP_DAYS}` },
    },
    {
      id: 'a2',
      severity: 'watch',
      title: 'Approved decisions are stalling',
      body: `${deferred.count} decision${deferred.count === 1 ? ' has' : 's have'} had no owner update for ${deferred.threshold}+ days, deferring an estimated ${usdShort(deferred.total)} in value.`,
      href: '/dashboards/decisions?tab=stalled',
      relatedNodeId: 'decisions',
      valueAtRisk: deferred.total,
      calculations: deferred.calcs,
      action: { label: 'Escalate', href: topStalled ? `/dashboards/decisions/${topStalled.id}` : '/dashboards/decisions' },
    },
    {
      id: 'a3',
      severity: 'watch',
      title: 'No spare time before the start date',
      body: tight
        ? `${tight.ref ?? tight.id} “${tight.label}” has no slack. If it slips a week, the start date moves a week too.`
        : 'Every task on the way to the start date is on time.',
      href: tight?.href ?? '/dashboards/impact-chain',
      relatedNodeId: 'revenue',
      valueAtRisk: tight7.totals.total,
      calculations: tight7.calculations,
      action: { label: 'Simulate', href: `/simulator?target=${DEMO_TARGETS.tightSpot}&days=7` },
    },
    {
      id: 'a4',
      severity: 'minor',
      title: 'Team workload',
      body: `${busiest.name} is the busiest team, at ${busiest.capacityPct}% of planned capacity.`,
      href: `/boards?team=${busiest.id}`,
      relatedNodeId: 'teams',
      valueAtRisk: 0,
      action: { label: 'Open', href: `/boards?team=${busiest.id}` },
    },
  ]
}

export function getInsights() {
  return respond(insightsNow)
}

export function activityNow(): ActivityItem[] {
  return getState().activity
}

export function getHome() {
  return respond(() => ({
    kpis: kpisNow(),
    insights: insightsNow(),
    goals: goalsNow(),
    activity: activityNow(),
    deferred: deferredSummaryNow(),
    decisions: decisionsNow(),
    issues: issuesNow(),
  }))
}

// ── Executive brief ────────────────────────────────────────────────────────

/** Slip horizon the brief costs against — the same 30 days the value-at-risk KPI uses. */
export const BRIEF_SLIP_DAYS = 30

export type BriefRisk = {
  targetId: string
  kind: 'decision' | 'critical-path'
  label: string
  ref?: string
  ownerId?: string
  ownerName: string
  /** Plain-language sentence explaining why this is the top risk. */
  reason: string
  /** For blocked work: the stalled decision it is really waiting on. */
  waitingOn?: { id: string; key: string; title: string; ownerName: string; daysSinceUpdate: number }
  value: number
  calculations: Calculation[]
  href: string
}

export type BriefGoal = {
  id: string
  title: string
  health: Health
  progressPct: number
  ownerName: string
  quarter: string
  /** One line an executive can read aloud. */
  status: string
  exposure: { total: number; calcs: Calculation[]; days: number }
}

export type BriefView = {
  /** One sentence, plain text. Rovo quotes it verbatim. */
  headline: string
  valueAtRisk: { total: number; calculations: Calculation[]; note?: string }
  stalled: { count: number; total: number; threshold: number }
  goals: BriefGoal[]
  goalsOnTrack: number
  topRisk: BriefRisk | null
  recommendation: (EvaluatedIntervention & { targetId: string; targetLabel: string; slipDays: number }) | null
  /** Stalled decisions whose escalation goes to `forPersonId`. */
  awaitingYou: { id: string; key: string; title: string; ownerName: string; deferred: number }[]
}

const GOAL_STATUS: Record<Health, string> = {
  healthy: 'On track',
  watch: 'Slipping — keep an eye on it',
  attention: 'At risk — needs a decision',
  info: 'Monitoring',
}

/**
 * The one-screen answer for executives: how much value is at risk, the biggest
 * single cause, and the one action worth approving. Every figure comes from the
 * same selectors as Home and the simulator, so the brief can't disagree with them.
 */
export function briefNow(forPersonId?: string): BriefView {
  const kpis = kpisNow()
  const risk = kpis.find((k) => k.id === 'value-at-risk')!
  const deferred = deferredSummaryNow()
  const decisions = decisionsNow()

  // Candidate causes: each stalled decision, and the critical-path slip that the
  // value-at-risk KPI already counts. The biggest single one leads the brief.
  const candidates: BriefRisk[] = decisions
    .filter((d) => d.deferred)
    .map((d) => ({
      targetId: d.id,
      kind: 'decision' as const,
      label: d.title,
      ref: d.key,
      ownerId: d.ownerId,
      ownerName: personName(d.ownerId),
      reason: `It was approved, but ${personName(d.ownerId)} hasn't updated it in ${d.daysSinceUpdate} days, which defers ${usdShort(d.deferred!.result)} of value.`,
      value: d.deferred!.result,
      calculations: [d.deferred!],
      href: `/dashboards/decisions/${d.id}`,
    }))
  const critical = risk.calculations?.find((c) => c.id === 'kpi-critical-slip')
  const slipNode = describeNode(DEMO_TARGETS.criticalSlip)
  if (critical && critical.result > 0 && slipNode) {
    const blocker = upstreamDecision(slipNode.id)
    const blockerView = blocker && decisions.find((d) => d.id === blocker.id)
    const slipOwner = slipNode.ownerId ?? (slipNode.teamId ? getTeam(slipNode.teamId).leadId : undefined)
    candidates.push({
      targetId: slipNode.id,
      kind: 'critical-path',
      label: slipNode.label,
      ref: slipNode.ref,
      ownerId: slipOwner ?? undefined,
      ownerName: personName(slipOwner),
      reason: `It is blocked on the critical path, and a ${BRIEF_SLIP_DAYS}-day slip would cost ${usdShort(critical.result)}.${
        blockerView
          ? ` It is waiting on ${blockerView.key} “${blockerView.title}”, which has had no update in ${blockerView.daysSinceUpdate} days.`
          : ''
      }`,
      waitingOn: blockerView
        ? {
            id: blockerView.id,
            key: blockerView.key,
            title: blockerView.title,
            ownerName: personName(blockerView.ownerId),
            daysSinceUpdate: blockerView.daysSinceUpdate,
          }
        : undefined,
      value: critical.result,
      calculations: [critical],
      href: `/simulator?target=${slipNode.id}&days=${BRIEF_SLIP_DAYS}`,
    })
  }
  const topRisk = candidates.sort((a, b) => b.value - a.value)[0] ?? null

  let recommendation: BriefView['recommendation'] = null
  if (topRisk) {
    const options = interventionsNow(topRisk.targetId, BRIEF_SLIP_DAYS)
    const best = options.find((o) => o.recommended)
    if (best) recommendation = { ...best, targetId: topRisk.targetId, targetLabel: topRisk.label, slipDays: BRIEF_SLIP_DAYS }
  }

  const goals: BriefGoal[] = goalsNow().map((g) => ({
    id: g.id,
    title: g.title,
    health: g.health,
    progressPct: g.progressPct,
    ownerName: g.owner?.name ?? 'Unassigned',
    quarter: g.quarter,
    status: GOAL_STATUS[g.health],
    exposure: g.exposure,
  }))
  const goalsOnTrack = goals.filter((g) => g.health === 'healthy').length

  const awaitingYou = forPersonId
    ? decisions
        .filter((d) => d.deferred && d.escalation?.to === forPersonId)
        .map((d) => ({ id: d.id, key: d.key, title: d.title, ownerName: personName(d.ownerId), deferred: d.deferred!.result }))
    : []

  const headline = topRisk
    ? `${usdShort(risk.value)} of planned value is at risk. The biggest single cause is ${topRisk.label}${
        topRisk.ref ? ` (${topRisk.ref})` : ''
      }. ${topRisk.reason}`
    : `${usdShort(risk.value)} of planned value is at risk, and no single cause stands out.`

  return {
    headline,
    valueAtRisk: { total: risk.value, calculations: risk.calculations ?? [], note: risk.formulaNote },
    stalled: { count: deferred.count, total: deferred.total, threshold: deferred.threshold },
    goals,
    goalsOnTrack,
    topRisk,
    recommendation,
    awaitingYou,
  }
}

export function getBrief(forPersonId?: string) {
  return respond(() => briefNow(forPersonId))
}

export function getSystemTree() {
  return SYSTEM_TREE
}

// ── Reports ────────────────────────────────────────────────────────────────

export type ReportView = Report & { result: SimulationResult; target?: EntityRef; author?: Person }

/** Published reports show the numbers frozen at publish time; drafts re-simulate live. */
export function reportView(r: Report): ReportView {
  return {
    ...r,
    result: r.snapshot ?? simulateNow(r.targetId, r.delayDays),
    target: describeNode(resolveTarget(r.targetId)),
    author: getPerson(r.authorId),
  }
}

export function getReports() {
  return respond(() => getState().reports.map(reportView))
}

export function getReport(id: string) {
  return respond(() => {
    const r = getState().reports.find((x) => x.id === id)
    if (!r) throw new NotFoundError(`Report “${id}”`)
    return { report: reportView(r), interventions: interventionsNow(r.targetId, r.delayDays) }
  })
}

export type CreateReportInput = { title: string; targetId: string; delayDays: number; kind?: 'simulation' | 'brief' }

export function createReport(input: CreateReportInput): Promise<Report> {
  if (remote) return remote.call<{ report: Report }>('reports.create', input).then((r) => r.report)
  return respond(() => mutations.createReport(input))
}

export function publishReport(id: string): Promise<{ url: string }> {
  if (remote) return remote.call<{ url: string }>('reports.publish', { id }).then((r) => ({ url: r.url }))
  return respond(() => {
    const r = getState().reports.find((x) => x.id === id)
    if (!r) throw new NotFoundError(`Report “${id}”`)
    // Demo build: no Confluence, so the URL is illustrative.
    const url = `${siteUrl}/wiki/spaces/PMO/pages/${encodeURIComponent(r.title)}`
    mutations.recordPublished(id, { url })
    return { url }
  }, 700)
}

// ── Admin ──────────────────────────────────────────────────────────────────

export function getDataSources(): Promise<DataSource[]> {
  if (remote) return remote.call<DataSource[]>('sources.get')
  return respond(() => DATA_SOURCES)
}

export function rulesNow(): Rules {
  return getState().rules
}

export function getRules() {
  return respond(rulesNow, 150)
}

export function updateRules(patch: Partial<Rules>): Promise<void> {
  if (remote) {
    const r = remote
    return optimistic(
      () => mutations.updateRules(patch),
      () => r.call('rules.update', { patch }).then(() => undefined),
    )
  }
  return respond(() => mutations.updateRules(patch), 150)
}

// ── Search & explore ───────────────────────────────────────────────────────

export type SearchType = 'goal' | 'decision' | 'project' | 'issue' | 'team' | 'person'

export type SearchResult = {
  id: string
  type: SearchType
  title: string
  subtitle: string
  ref?: string
  href: string
  health?: Health
}

export function searchIndexNow(): SearchResult[] {
  const s = getState()
  return [
    ...GOALS.map<SearchResult>((g) => ({ id: g.id, type: 'goal', title: g.title, subtitle: `Goal · ${g.quarter} · ${g.progressPct}%`, href: `/explore?id=${g.id}`, health: g.health })),
    ...s.decisions.map<SearchResult>((d) => ({ id: d.id, type: 'decision', title: d.title, ref: d.key, subtitle: `Decision · ${personName(d.ownerId)}`, href: `/dashboards/decisions/${d.id}` })),
    ...INITIATIVES.map<SearchResult>((i) => ({ id: i.id, type: 'project', title: i.title, subtitle: `Initiative · ${i.portfolio}`, href: `/explore?id=${i.id}`, health: i.health })),
    ...EPICS.map<SearchResult>((e) => ({ id: e.id, type: 'project', title: e.title, ref: e.key, subtitle: `Epic · ${getTeam(e.teamId).name}`, href: `/explore?id=${e.id}`, health: e.health })),
    ...MILESTONES.map<SearchResult>((m) => ({ id: m.id, type: 'project', title: m.title, subtitle: `Milestone · due ${m.dueDate}`, href: `/explore?id=${m.id}` })),
    ...s.issues.map<SearchResult>((i) => ({ id: i.key, type: 'issue', title: i.title, ref: i.key, subtitle: `Issue · ${personName(i.assigneeId)}`, href: `/explore?id=${i.key}`, health: ISSUE_HEALTH[i.status] })),
    ...TEAMS.map<SearchResult>((t) => ({ id: teamEntityId(t.id), type: 'team', title: `${t.name} team`, subtitle: `${t.headcount} people · ${t.capacityPct}% capacity`, href: `/explore?id=${teamEntityId(t.id)}` })),
    ...PEOPLE.map<SearchResult>((p) => ({ id: `p:${p.id}`, type: 'person', title: p.name, subtitle: `${p.role} · ${getTeam(p.teamId).name}`, href: `/explore?id=p:${p.id}` })),
  ]
}

export function searchNow(q: string, type?: SearchType | 'all'): SearchResult[] {
  const query = q.trim().toLowerCase()
  return searchIndexNow().filter((r) => {
    if (type && type !== 'all' && r.type !== type) return false
    if (!query) return true
    return `${r.title} ${r.ref ?? ''} ${r.subtitle}`.toLowerCase().includes(query)
  })
}

export function search(q: string, type?: SearchType | 'all') {
  return respond(() => searchNow(q, type), 160)
}

export type RelLite = Pick<Relationship, 'id' | 'label' | 'source' | 'confirmed'> & { kind: string; critical?: boolean }

export type EntityDetail = {
  ref: EntityRef | { id: string; type: 'person'; label: string; href: string; health: Health; grade: 'B' }
  description: string
  incoming: { rel: RelLite; other: EntityRef }[]
  outgoing: { rel: RelLite; other: EntityRef }[]
  facts: { label: string; value: string }[]
  person?: Person
}

export function getEntityDetail(id: string) {
  return respond((): EntityDetail => {
    const s = getState()
    if (id.startsWith('p:')) {
      const p = getPerson(id.slice(2))
      if (!p) throw new NotFoundError(`Person “${id}”`)
      const owned = [
        ...s.issues.filter((i) => i.assigneeId === p.id).map((i) => describeNode(i.key)!),
        ...s.decisions.filter((d) => d.ownerId === p.id).map((d) => describeNode(d.id)!),
        ...EPICS.filter((e) => e.ownerId === p.id).map((e) => describeNode(e.id)!),
      ]
      return {
        ref: { id, type: 'person', label: p.name, href: `/explore?id=${id}`, health: 'info', grade: 'B' },
        description: `${p.role} · ${getTeam(p.teamId).name} team`,
        incoming: [],
        outgoing: owned.map((o) => ({ rel: { id: `own-${o.id}`, label: 'owns', source: 'jira', confirmed: true, kind: 'owns' }, other: o })),
        facts: [
          { label: 'Team', value: getTeam(p.teamId).name },
          { label: 'Assigned work', value: String(owned.length) },
        ],
        person: p,
      }
    }
    const ref = describeNode(id)
    if (!ref) throw new NotFoundError(`“${id}”`)
    const rels = s.relationships.filter((r) => !r.rejected)
    const incoming: EntityDetail['incoming'] = rels
      .filter((r) => r.to === id)
      .map((r) => ({ rel: r as RelLite, other: describeNode(r.from)! }))
      .filter((x) => x.other)
    const outgoing: EntityDetail['outgoing'] = rels
      .filter((r) => r.from === id)
      .map((r) => ({ rel: r as RelLite, other: describeNode(r.to)! }))
      .filter((x) => x.other)
    const facts: { label: string; value: string }[] = []
    let description = graphSnapshot().entityById.get(id)?.description ?? ''
    const issue = s.issues.find((i) => i.key === id)
    if (issue) {
      description = `${issue.type} · ${getTeam(issue.teamId).name} · due ${issue.dueDate}`
      const jiraRel = (label: string) => ({ id: `${label}-${issue.key}`, label, source: 'jira' as const, confirmed: true as const, kind: 'blocks' })
      incoming.push(...s.issues.filter((o) => o.blocks.includes(id)).map((o) => ({ rel: jiraRel('blocks'), other: describeNode(o.key)! })))
      outgoing.push(...issue.blocks.map((k) => ({ rel: jiraRel('blocks'), other: describeNode(k)! })).filter((x) => x.other))
      outgoing.push({ rel: jiraRel('rolls up to'), other: describeNode(issue.epicId)! })
      facts.push({ label: 'Status', value: issue.status.replace('_', ' ') }, { label: 'Assignee', value: personName(issue.assigneeId) })
    }
    const epic = EPICS.find((e) => e.id === id)
    if (epic) {
      facts.push(
        { label: 'Open tickets', value: `${epic.openTickets} / ${epic.totalTickets}` },
        { label: 'Owner', value: personName(epic.ownerId) },
        { label: 'Due', value: epic.dueDate },
      )
    }
    const sim = simulateNow(id, 30)
    facts.push({ label: '30-day slip exposure', value: usd(sim.totals.total) })
    return { ref, description, incoming, outgoing, facts }
  })
}

// ── Personas ───────────────────────────────────────────────────────────────

export const PERSONA_PERSON: Record<string, string> = { ceo: 'grace', cfo: 'nina', cto: 'dinesh', pmo: 'ben', lead: 'dinesh' }

// ── Mutations ──────────────────────────────────────────────────────────────
//
// Pure state transitions over the workspace store. The web demo runs them
// directly; the Forge build runs them optimistically in the browser AND
// authoritatively in the resolver (after authorization), so the persisted
// result is computed by the same code the user just saw.

function activityItem(item: Omit<ActivityItem, 'at' | 'actorId'>): ActivityItem {
  return { ...item, at: NOW_ISO, actorId: actor.id }
}

export const mutations = {
  acceptRelationship(id: string) {
    requireRelationship(id)
    update((s) => ({
      ...s,
      relationships: s.relationships.map((r) => (r.id === id ? { ...r, confirmed: true, rejected: false } : r)),
    }))
  },

  rejectRelationship(id: string) {
    requireRelationship(id)
    update((s) => ({
      ...s,
      relationships: s.relationships.map((r) => (r.id === id ? { ...r, confirmed: false, rejected: true } : r)),
    }))
  },

  editRelationship(id: string, patch: Pick<Relationship, 'label' | 'kind'>) {
    requireRelationship(id)
    update((s) => ({
      ...s,
      relationships: s.relationships.map((r) => (r.id === id ? { ...r, ...patch, confirmed: true, rejected: false } : r)),
    }))
  },

  updateDecisionValue(id: string, valuePerDay: number, valueBasis?: string) {
    const value = Number(valuePerDay)
    if (!Number.isFinite(value) || value < 0) throw new ValidationError(`“${valuePerDay}” is not a valid value per day.`)
    const rounded = Math.round(value)
    const basis = valueBasis?.trim()
    update((s) => {
      const decision = s.decisions.find((d) => d.id === id)
      if (!decision) throw new NotFoundError(`Decision “${id}”`)
      const before = usd(decision.valuePerDay)
      const after = usd(rounded)
      if (before === after && (!basis || basis === decision.valueBasis)) return s
      return {
        ...s,
        decisions: s.decisions.map((d) =>
          d.id !== id
            ? d
            : {
                ...d,
                valuePerDay: rounded,
                valueBasis: basis || (before === after ? d.valueBasis : `Entered by ${actor.name} on ${TODAY}`),
                changeLog: before === after ? d.changeLog : [...d.changeLog, { date: TODAY, field: 'Value per day', before, after, by: actor.id }],
              },
        ),
        activity: [
          activityItem({
            id: `act-dv-${Date.now().toString(36)}`,
            kind: 'input-updated',
            text: `${actor.name} set the value per day of ${decision.key} to ${after}.`,
            href: `/dashboards/decisions/${id}`,
          }),
          ...s.activity,
        ],
      }
    })
  },

  updateFinancialInput(id: string, field: EditableProfileField, value: number | string) {
    if (!(field in PROFILE_FIELD_LABEL)) throw new ValidationError(`“${field}” is not an editable financial input.`)
    if (field === 'benefitStartDate' ? !/^\d{4}-\d{2}-\d{2}$/.test(String(value)) : !Number.isFinite(Number(value))) {
      throw new ValidationError(`“${value}” is not a valid ${PROFILE_FIELD_LABEL[field].toLowerCase()}.`)
    }
    const coerced = field === 'benefitStartDate' ? String(value) : Number(value)
    update((s) => {
      const profile = s.profiles.find((p) => p.id === id)
      if (!profile) throw new NotFoundError(`Financial profile “${id}”`)
      const before = fmtField(field, profile[field])
      const after = fmtField(field, coerced)
      if (before === after) return s
      return {
        ...s,
        profiles: s.profiles.map((p) =>
          p.id !== id
            ? p
            : {
                ...p,
                [field]: coerced,
                updatedAt: TODAY,
                audit: [...p.audit, { date: TODAY, by: actor.id, field: PROFILE_FIELD_LABEL[field], before, after }],
              },
        ),
        activity: [
          activityItem({
            id: `act-in-${Date.now().toString(36)}`,
            kind: 'input-updated',
            text: `${actor.name} updated ${PROFILE_FIELD_LABEL[field].toLowerCase()} on ${profile.name}.`,
            href: '/admin?tab=financials',
          }),
          ...s.activity,
        ],
      }
    })
  },

  updateRules(patch: Partial<Rules>) {
    update((s) => ({ ...s, rules: { ...s.rules, ...pickRules(patch) } }))
  },

  createReport(input: CreateReportInput): Report {
    const title = String(input.title ?? '').trim()
    const delayDays = Math.round(Number(input.delayDays))
    if (!title) throw new ValidationError('A report needs a title.')
    if (!Number.isFinite(delayDays) || delayDays < 0) throw new ValidationError('Delay must be a whole number of days.')
    if (!describeNode(resolveTarget(input.targetId))) throw new NotFoundError(`Target “${input.targetId}”`)
    const report: Report = {
      id: `rep-${Date.now().toString(36)}`,
      title,
      targetId: input.targetId,
      delayDays,
      authorId: actor.id,
      createdAt: TODAY,
      published: false,
      summary: input.kind === 'brief' ? briefNow().headline : 'Generated from the Impact Simulator.',
      ...(input.kind === 'brief' ? { kind: 'brief' as const } : {}),
    }
    update((s) => ({ ...s, reports: [report, ...s.reports] }))
    return report
  },

  /** Marks a report published and freezes its numbers at this moment. */
  recordPublished(id: string, page: { url: string; pageId?: string }) {
    update((s) => {
      const r = s.reports.find((x) => x.id === id)
      if (!r) throw new NotFoundError(`Report “${id}”`)
      const snapshot = simulateNow(r.targetId, r.delayDays)
      return {
        ...s,
        reports: s.reports.map((x) =>
          x.id === id
            ? { ...x, published: true, confluenceUrl: page.url, ...(page.pageId ? { publishedPageId: page.pageId } : {}), snapshot }
            : x,
        ),
        activity: [
          activityItem({
            id: `act-pub-${id}-${Date.now().toString(36)}`,
            kind: 'report-published',
            text: `${actor.name} published “${r.title}” to Confluence.`,
            href: `/reports/${id}`,
          }),
          ...s.activity,
        ],
      }
    })
  },

  recordCreatedIssue(draft: JiraDraft, key: string, url?: string): CreatedJiraIssue {
    const created: CreatedJiraIssue = {
      key,
      issueType: draft.issueType,
      summary: draft.summary,
      assigneeId: draft.assigneeId,
      links: draft.links,
      createdAt: NOW_ISO,
      ...(url ? { url } : {}),
    }
    update((s) => ({
      ...s,
      created: [...s.created, created],
      activity: [
        activityItem({
          id: `act-${key}`,
          kind: 'decision-approved',
          text: `${actor.name} approved ${key} “${draft.summary}” in Jira.`,
        }),
        ...s.activity,
      ],
    }))
    return created
  },
}

function requireRelationship(id: string) {
  if (!getState().relationships.some((r) => r.id === id)) throw new NotFoundError(`Relationship “${id}”`)
}

const RULE_KEYS: (keyof Rules)[] = [
  'stallThresholdDays',
  'capacityWarningPct',
  'criticalPathDefinition',
  'includeAiInferredInSimulation',
  'notifyOnStall',
  'notifyOnCriticalBlock',
  'weeklyDigest',
]

/** Drops unknown keys and rejects wrongly-typed values, so a payload can't smuggle fields into Rules. */
function pickRules(patch: Partial<Rules>): Partial<Rules> {
  const out: Partial<Rules> = {}
  for (const k of RULE_KEYS) {
    if (!(k in patch)) continue
    const v = patch[k]
    const current = getState().rules[k]
    if (typeof v !== typeof current) throw new ValidationError(`Rule “${k}” must be a ${typeof current}.`)
    if (k === 'criticalPathDefinition' && v !== 'zero-slack' && v !== 'any-blocker') {
      throw new ValidationError('Critical path definition must be “zero-slack” or “any-blocker”.')
    }
    if ((k === 'stallThresholdDays' || k === 'capacityWarningPct') && (!Number.isFinite(v) || (v as number) < 0)) {
      throw new ValidationError(`Rule “${k}” must be a non-negative number.`)
    }
    ;(out as Record<string, unknown>)[k] = v
  }
  return out
}
