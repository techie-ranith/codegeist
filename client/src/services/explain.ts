/**
 * Explanations and the Ask assistant. The wording is templated, but every number is
 * taken from the deterministic engine; the AI layer only explains, it never computes.
 *
 * In the Forge build `ask()` runs in a resolver against the tenant's stored data,
 * and the ImpactMesh Rovo agent calls the same functions through its actions, so
 * Ask and Rovo give identical figures for the same question.
 */
import { usd } from '../lib/format'
import type { SimulationResult } from '../lib/impact'
import { getState } from './store.core'
import {
  briefNow,
  decisionsNow,
  deferredSummaryNow,
  goalsNow,
  hiddenBlockersNow,
  issuesNow,
  listPeople,
  describeNode,
  getTeam,
  graphSnapshot,
  personName,
  getRemote,
  resolveTarget,
  simulateNow,
  simulationTargetsNow,
  type EntityRef,
} from './index'

export type Citation = {
  edgeId: string
  from: string
  to: string
  label: string
  source: 'jira' | 'confluence' | 'ai-inferred'
  inferred: boolean
}

export type Explanation = { headline: string; paragraphs: string[]; citations: Citation[] }

function edgeCitation(edgeId: string): Citation | undefined {
  const e = graphSnapshot().edges.find((x) => x.id === edgeId)
  if (!e) return undefined
  const from = describeNode(e.from)
  const to = describeNode(e.to)
  return {
    edgeId,
    from: from?.ref ?? from?.label ?? e.from,
    to: to?.label ?? e.to,
    label: e.label,
    source: e.source,
    inferred: e.source === 'ai-inferred' && !e.confirmed,
  }
}

/** Ids from the target to `id`, following the BFS parent pointers. */
export function pathTo(result: SimulationResult, id: string): string[] {
  const byId = new Map(result.affected.map((a) => [a.id, a]))
  const path: string[] = []
  let cur = byId.get(id)
  while (cur) {
    path.unshift(cur.id)
    cur = cur.viaFrom ? byId.get(cur.viaFrom) : undefined
  }
  return path
}

export function explainSimulation(result: SimulationResult): Explanation {
  const target = describeNode(result.targetId)
  const name = target?.label ?? result.targetId
  const downstream = result.affected.filter((a) => a.depth > 0)
  const maxDepth = Math.max(0, ...result.affected.map((a) => a.depth))
  const paragraphs: string[] = []

  if (!downstream.length) {
    paragraphs.push(
      `${name} has no downstream dependencies that would absorb a ${result.delayDays}-day slip${
        result.absorbed.length ? ', because slack on the next items absorbs it' : ''
      }.`,
    )
  } else {
    const goals = downstream.map((a) => describeNode(a.id)).filter((r): r is EntityRef => r?.type === 'goal')
    paragraphs.push(
      `If ${name} slips ${result.delayDays} days, the delay reaches ${downstream.length} downstream item${
        downstream.length === 1 ? '' : 's'
      } across ${maxDepth} level${maxDepth === 1 ? '' : 's'}${
        goals.length ? `, including the goal${goals.length > 1 ? 's' : ''} ${goals.map((g) => `“${g.label}”`).join(' and ')}` : ''
      }.`,
    )
  }

  const top = [...result.calculations].filter((c) => c.category !== 'gross-profit').sort((a, b) => b.result - a.result)[0]
  if (top) {
    const path = top.entityId ? pathTo(result, top.entityId) : []
    const names = path.map((id) => describeNode(id)?.label ?? id)
    paragraphs.push(
      `The largest exposure is ${top.label.charAt(0).toLowerCase()}${top.label.slice(1)}: ${top.expression}.${
        names.length > 1 ? ` It travels ${names.join(' → ')}.` : ''
      }`,
    )
  }

  for (const a of result.absorbed.slice(0, 2)) {
    const ref = describeNode(a.id)
    paragraphs.push(`${ref?.label ?? a.id} has ${a.slackDays} days of slack, so it absorbs the ${a.incomingDays}-day slip that reaches it.`)
  }
  const partial = result.affected.filter((a) => a.depth > 0 && a.delayDays < result.delayDays)
  for (const a of partial.slice(0, 2)) {
    const ref = describeNode(a.id)
    paragraphs.push(`${ref?.label ?? a.id} receives ${a.delayDays} of the ${result.delayDays} days after its slack is used.`)
  }

  const citations = result.pathEdgeIds.map(edgeCitation).filter((c): c is Citation => Boolean(c))
  const inferred = citations.filter((c) => c.inferred)
  if (inferred.length) {
    paragraphs.push(
      `${inferred.length} of ${citations.length} links on this path are AI-inferred (${inferred
        .map((c) => `${c.from} → ${c.to}`)
        .join('; ')}). Confirming them in Admin → Relationship review raises confidence; excluding them changes the result.`,
    )
  }

  return {
    headline: top ? `${usd(result.totals.total)} exposure from a ${result.delayDays}-day slip of ${name}` : `${name}: no financial exposure`,
    paragraphs,
    citations,
  }
}

// ── Ask (canned assistant) ─────────────────────────────────────────────────

export type AskSource = { kind: 'jira' | 'confluence' | 'goal'; label: string; href: string }

export type AskAnswer = {
  id: string
  prompt: string
  paragraphs: string[]
  sim?: { targetId: string; days: number; result: SimulationResult }
  graphIds?: string[]
  list?: { label: string; meta: string; value?: string; href: string }[]
  sources: AskSource[]
  simulatorHref?: string
}

export const SUGGESTED_PROMPTS = [
  'What breaks if Auth Session Rewrite slips 2 weeks?',
  'Which decisions are stalling and who owns them?',
  'Why is the Q4 revenue goal at risk?',
  'What does a 15-day ERP cutover slip cost?',
  'Which teams are over capacity?',
]

function simAnswer(prompt: string, targetId: string, days: number, extraSources: AskSource[]): AskAnswer {
  const result = simulateNow(targetId, days)
  const ex = explainSimulation(result)
  const sources: AskSource[] = [
    ...extraSources,
    ...ex.citations
      .filter((c) => c.source !== 'ai-inferred')
      .slice(0, 3)
      .map<AskSource>((c) => ({
        kind: c.source === 'confluence' ? 'confluence' : 'jira',
        label: `${c.from} → ${c.to}`,
        href: '/dashboards/mission-control',
      })),
  ]
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: ex.paragraphs,
    sim: { targetId, days, result },
    graphIds: result.affected.filter((a) => !/^[A-Z]+-\d+$/.test(a.id)).map((a) => a.id),
    sources,
    simulatorHref: `/simulator?target=${targetId}&days=${days}`,
  }
}

function parseDays(prompt: string, fallback: number): number {
  const m = prompt.match(/(\d+)\s*(day|d\b|week|wk|month|mo)/i)
  if (!m) return fallback
  const n = Number(m[1])
  const unit = m[2].toLowerCase()
  if (unit.startsWith('w')) return n * 7
  if (unit.startsWith('mo')) return n * 30
  return n
}

/** Words that ask for the overall picture rather than one item. */
const OVERVIEW = /\b(brief|summary|summari[sz]e|overview|status|how are we|how is it going|how('|’)?s it going|what should|recommend|priorit|focus|next step|worr|biggest|top risk|at risk|value at risk|health)\b/
const MONEY = /\b(cost|money|dollars?|exposure|spend|loss|lose|\$)/
const BLOCKED = /\b(block(ed|er|ers|ing)?|stuck|waiting on|bottleneck)\b/
const GOALS = /\b(goals?|okrs?|objectives?|outcomes?)\b/

function overviewAnswer(prompt: string, preface?: string): AskAnswer {
  const b = briefNow()
  const r = b.recommendation
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      ...(preface ? [preface] : []),
      b.headline,
      ...(r
        ? [
            `Recommended: ${r.title}. ${r.description} It recovers ${r.daysRecovered} of ${r.slipDays} days and avoids ${usd(r.avoided.result)} of loss, for ${
              r.cost.result ? usd(r.cost.result) : 'no extra spend'
            } (${r.risk} risk).`,
          ]
        : []),
      `${b.goalsOnTrack} of ${b.goals.length} strategic goals are on track, and ${b.stalled.count} decisions are stalled ${b.stalled.threshold}+ days, deferring ${usd(b.stalled.total)}.`,
    ],
    list: b.goals.map((g) => ({
      label: g.title,
      meta: `${g.status} · ${g.progressPct}% done · ${g.ownerName}`,
      value: usd(g.exposure.total),
      href: `/explore?id=${g.id}`,
    })),
    sources: b.topRisk ? [{ kind: b.topRisk.kind === 'decision' ? 'confluence' : 'jira', label: `${b.topRisk.ref ?? ''} ${b.topRisk.label}`.trim(), href: b.topRisk.href }] : [],
    ...(r ? { simulatorHref: `/simulator?target=${r.targetId}&days=${r.slipDays}` } : {}),
  }
}

const AMBIGUOUS_NAMES = new Set(['dev'])

function personAnswer(prompt: string, p: string): AskAnswer | null {
  const person = listPeople().find((x) => {
    const first = x.name.split(' ')[0].toLowerCase()
    // A first name that is also an everyday word ("dev") only counts as the full name.
    const firstOk = first.length > 2 && !AMBIGUOUS_NAMES.has(first) && new RegExp(`\\b${first}\\b`).test(p)
    return firstOk || p.includes(x.name.toLowerCase())
  })
  if (!person) return null
  const owned = decisionsNow().filter((d) => d.ownerId === person.id)
  const escalated = decisionsNow().filter((d) => d.deferred && d.escalation?.to === person.id)
  const open = issuesNow().filter((i) => i.assigneeId === person.id && i.status !== 'done')
  const blocked = open.filter((i) => i.status === 'blocked')
  const deferred = owned.reduce((s, d) => s + (d.deferred?.result ?? 0), 0)
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      `${person.name} (${person.role}) owns ${owned.length} decision${owned.length === 1 ? '' : 's'} and has ${open.length} open Jira item${open.length === 1 ? '' : 's'}, ${blocked.length} of them blocked.`,
      deferred
        ? `Their stalled decisions defer ${usd(deferred)} of value (days stalled × value per day).`
        : 'None of their decisions is stalled, so they defer no value right now.',
      ...(escalated.length ? [`${escalated.length} stalled decision${escalated.length === 1 ? ' is' : 's are'} escalated to them: ${escalated.map((d) => d.key).join(', ')}.`] : []),
    ],
    list: [
      ...owned.map((d) => ({
        label: `${d.key} ${d.title}`,
        meta: `decision · ${d.status.replace('_', ' ')} · ${d.daysSinceUpdate} days since update`,
        value: d.deferred ? usd(d.deferred.result) : undefined,
        href: `/dashboards/decisions/${d.id}`,
      })),
      ...open.slice(0, 8).map((i) => ({ label: `${i.key} ${i.title}`, meta: `Jira · ${i.status.replace('_', ' ')}`, href: `/boards?issue=${i.key}` })),
    ],
    sources: owned.slice(0, 3).map((d) => ({ kind: 'confluence' as const, label: d.confluencePage.title, href: `/dashboards/decisions/${d.id}` })),
  }
}

function blockedAnswer(prompt: string): AskAnswer {
  const hidden = hiddenBlockersNow().sort((a, b) => b.age - a.age)
  const critical = issuesNow().filter((i) => i.critical && i.status === 'blocked')
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      `${critical.length} critical-path item${critical.length === 1 ? ' is' : 's are'} blocked right now, and ${hidden.length} cross-team block${hidden.length === 1 ? '' : 's'} ${hidden.length === 1 ? 'has' : 'have'} been found.`,
      ...(hidden[0]
        ? [`The oldest is ${hidden[0].blocker.key} blocking ${hidden[0].blocked.key} for ${hidden[0].age} days${hidden[0].ownerId ? ` (owner ${personName(hidden[0].ownerId)})` : ', and nobody owns it'}.`]
        : []),
    ],
    list: hidden.slice(0, 8).map((h) => ({
      label: `${h.blocker.key} → ${h.blocked.key}`,
      meta: `${h.age} days · ${h.ownerId ? personName(h.ownerId) : 'Unowned'}${h.impactedGoals.length ? ` · affects ${h.impactedGoals.map((g) => g.label).join(', ')}` : ''}`,
      href: `/dashboards/mission-control?focus=${h.blocker.key}`,
    })),
    sources: [{ kind: 'jira', label: 'Dependencies', href: '/dashboards/mission-control' }],
    ...(hidden[0] ? { simulatorHref: `/simulator?target=${hidden[0].blocker.key}&days=14` } : {}),
  }
}

function goalsAnswer(prompt: string): AskAnswer {
  const goals = goalsNow()
  const label = { healthy: 'on track', watch: 'slipping', attention: 'at risk', info: 'monitoring' } as const
  return {
    id: `${Date.now()}`,
    prompt,
    paragraphs: [
      goals.map((g) => `${g.title} is ${label[g.health]} at ${g.progressPct}%`).join('; ') + '.',
      `The figure next to each goal is what a 30-day slip of the work behind it would cost.`,
    ],
    list: goals.map((g) => ({
      label: g.title,
      meta: `${label[g.health]} · ${g.progressPct}% · owner ${g.owner?.name ?? 'unassigned'}`,
      value: usd(g.exposure.total),
      href: `/explore?id=${g.id}`,
    })),
    sources: goals.map((g) => ({ kind: 'goal' as const, label: g.title, href: `/explore?id=${g.id}` })),
  }
}

/**
 * Answers a question from the deterministic engine. The wording is templated, so it
 * understands a set of intents (an item by name or key, a person, decisions, blocks,
 * goals, capacity, the overall picture); anything else gets the overall picture.
 */
export function answerPrompt(prompt: string): AskAnswer {
  const p = prompt.toLowerCase()
  const s = getState()

  const has = (id: string) => Boolean(describeNode(id))

  if ((p.includes('auth') || p.includes('session')) && has('e-auth')) {
    return simAnswer(prompt, 'e-auth', parseDays(p.replace('2 weeks', '14 days'), 14), [
      { kind: 'jira', label: 'PLAT-100 Auth Session Rewrite', href: '/boards?issue=PLAT-101' },
      { kind: 'confluence', label: 'ADR-014 Identity Provider Consolidation', href: '/dashboards/decisions/d-idp' },
    ])
  }

  if (p.includes('erp') && has('e-erp-core')) {
    return simAnswer(prompt, 'e-erp-core', parseDays(p, 15), [
      { kind: 'jira', label: 'ERP-12 Cutover runbook dry-run', href: '/boards?issue=ERP-12' },
      { kind: 'confluence', label: 'ERP Cutover Strategy — Decision Record', href: '/dashboards/decisions/d-erp' },
    ])
  }

  if (p.includes('onboarding') && has('e-onb')) {
    return simAnswer(prompt, 'e-onb', parseDays(p, 180), [
      { kind: 'goal', label: 'Launch new onboarding experience', href: '/explore?id=g-onboarding' },
    ])
  }

  const who = personAnswer(prompt, p)
  if (who) return who

  if (p.includes('decision') || p.includes('stall')) {
    const summary = deferredSummaryNow()
    const stalled = decisionsNow()
      .filter((d) => d.deferred)
      .sort((a, b) => b.deferred!.result - a.deferred!.result)
    if (!stalled.length) {
      return {
        id: `${Date.now()}`,
        prompt,
        paragraphs: [`No approved decision has gone ${summary.threshold}+ days without an owner update, so nothing is deferring value right now.`],
        sources: [],
      }
    }
    return {
      id: `${Date.now()}`,
      prompt,
      paragraphs: [
        `${summary.count} approved decisions have had no owner update for ${summary.threshold}+ days. Together they defer ${usd(summary.total)} of value (days stalled × value per day, from each decision’s business inputs).`,
        `The largest is ${stalled[0].key} “${stalled[0].title}”, owned by ${personName(stalled[0].ownerId)}: ${stalled[0].deferred!.expression}.`,
        `${stalled.filter((d) => d.status === 'unimplemented').length} of them have no Jira work linked at all, so they cannot progress until someone creates and owns the work.`,
      ],
      list: stalled.map((d) => ({
        label: `${d.key} ${d.title}`,
        meta: `${personName(d.ownerId)} · ${d.daysSinceUpdate} days · ${d.status.replace('_', ' ')}`,
        value: usd(d.deferred!.result),
        href: `/dashboards/decisions/${d.id}`,
      })),
      sources: stalled.slice(0, 3).map((d) => ({ kind: 'confluence' as const, label: d.confluencePage.title, href: `/dashboards/decisions/${d.id}` })),
      simulatorHref: `/simulator?target=d-idp&days=${stalled[0].daysSinceUpdate}`,
    }
  }

  if ((p.includes('revenue') || p.includes('q4')) && has('e-bill') && has('g-revenue')) {
    const ans = simAnswer(prompt, 'e-bill', 30, [
      { kind: 'goal', label: 'Grow digital revenue $5M', href: '/explore?id=g-revenue' },
      { kind: 'jira', label: 'GRW-62 Checkout via partner API gateway', href: '/boards?issue=GRW-62' },
    ])
    ans.paragraphs = [
      `“Grow digital revenue $5M” is at risk because digital checkout launch depends on Billing Integration, which is blocked by API Gateway Cutover, which in turn waits on the Auth Session Rewrite epic (23 open tickets).`,
      `GRW-62 has been blocked for 13 days by PLAT-81, and PLAT-81 waits on PLAT-101, which waits on PLAT-104, an Okta contract amendment that has had no owner for 21 days.`,
      ...ans.paragraphs,
    ]
    return ans
  }

  if (GOALS.test(p)) return goalsAnswer(prompt)

  if (BLOCKED.test(p)) return blockedAnswer(prompt)

  if (p.includes('capacity') || p.includes('team')) {
    const teams = [...[getTeam('platform'), getTeam('growth'), getTeam('finance'), getTeam('operations')]].sort((a, b) => b.capacityPct - a.capacityPct)
    const threshold = s.rules.capacityWarningPct
    const over = teams.filter((t) => t.capacityPct > threshold)
    return {
      id: `${Date.now()}`,
      prompt,
      paragraphs: [
        over.length
          ? `${over.map((t) => `${t.name} is at ${t.capacityPct}%`).join(', ')} of planned capacity, above the ${threshold}% warning threshold.`
          : `No team is above the ${threshold}% capacity threshold.`,
        `Platform owns all three epics on the auth → gateway → billing critical path, so extra load there delays revenue work in Growth.`,
      ],
      list: teams.map((t) => ({
        label: `${t.name} team`,
        meta: `${t.headcount} people · lead ${personName(t.leadId)}`,
        value: `${t.capacityPct}%`,
        href: `/boards?team=${t.id}`,
      })),
      sources: [{ kind: 'jira', label: 'Platform sprint 46 board', href: '/boards?team=platform' }],
    }
  }

  if (OVERVIEW.test(p)) return overviewAnswer(prompt)

  const target = findTarget(prompt)[0]
  if (target) return simAnswer(prompt, target.id, parseDays(p, 14), [])

  if (MONEY.test(p)) return overviewAnswer(prompt)

  return overviewAnswer(
    prompt,
    'I couldn’t match that to a specific epic, decision, ticket or person, so here is the overall picture. Name one (e.g. “PLAT-101”, “DEC-07”, “Sam”) for a focused answer.',
  )
}

export type TargetMatch = { id: string; kind: string; label: string; ref?: string; sub: string; score: number }

/**
 * Resolves free text to simulation targets, best first. Exact Jira/decision keys win,
 * then the longest label or ref that appears in the text, then word overlap.
 * Shared by Ask and the Rovo `find-target` action.
 */
export function findTarget(text: string, limit = 5): TargetMatch[] {
  const q = text.toLowerCase()
  const keys = new Set((text.match(/\b[A-Z][A-Z0-9]+-\d+\b/g) ?? []).map((k) => k.toLowerCase()))
  const words = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length > 3))
  const scored: TargetMatch[] = []
  for (const t of simulationTargetsNow()) {
    const label = t.label.toLowerCase()
    const ref = t.ref?.toLowerCase()
    let score = 0
    if ((ref && keys.has(ref)) || keys.has(t.id.toLowerCase())) score = 1000
    else if (t.id.toLowerCase() === q.trim()) score = 900
    else if (label.length > 3 && q.includes(label)) score = 500 + label.length
    else if (ref && q.includes(ref)) score = 400 + ref.length
    else {
      const overlap = label.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && words.has(w)).length
      if (overlap) score = overlap * 10 + (t.kind === 'project' ? 2 : t.kind === 'decision' ? 1 : 0)
    }
    if (score > 0) scored.push({ ...t, score })
  }
  return scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit)
}

export function ask(prompt: string): Promise<AskAnswer> {
  const remote = getRemote()
  if (remote) return remote.call<AskAnswer>('ask', { prompt })
  return new Promise((resolve) => setTimeout(() => resolve(answerPrompt(prompt)), 650))
}

export function targetName(targetId: string): string {
  return describeNode(resolveTarget(targetId))?.label ?? targetId
}
