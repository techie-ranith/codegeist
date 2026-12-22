/**
 * Deterministic impact engine. Pure functions only: no randomness, no I/O, no AI.
 * AI explains results elsewhere; it never produces the numbers computed here.
 */
import type { FinancialProfile, RelationshipKind, RelationshipSource } from '../data/types'
import { usd } from './format'

export type ImpactEdge = {
  id: string
  from: string
  to: string
  kind: RelationshipKind | 'rolls-up'
  label: string
  source: RelationshipSource
  confirmed: boolean
  rejected?: boolean
}

export type ImpactNode = { id: string; slackDays: number }

export type AffectedItem = {
  id: string
  /** Hops from the target (target = 0). */
  depth: number
  /** Days of slip that reach this item after upstream slack is absorbed. */
  delayDays: number
  viaEdgeId: string | null
  viaFrom: string | null
}

export type AbsorbedItem = { id: string; depth: number; slackDays: number; incomingDays: number; viaEdgeId: string }

export type CalculationCategory = 'cost' | 'revenue' | 'gross-profit' | 'benefit' | 'deferred' | 'intervention'

export type Calculation = {
  id: string
  label: string
  category: CalculationCategory
  /** Human-readable formula with the inputs substituted. */
  expression: string
  result: number
  inputs: { label: string; value: string }[]
  entityId?: string
  profileId?: string
}

export type SimulationOptions = { includeAiInferred: boolean }

export type SimulationResult = {
  targetId: string
  delayDays: number
  affected: AffectedItem[]
  absorbed: AbsorbedItem[]
  pathEdgeIds: string[]
  calculations: Calculation[]
  totals: { cost: number; revenue: number; grossProfit: number; benefit: number; total: number }
  confidence: { confirmed: number; inferred: number; confirmedPct: number }
}

/** An edge carries delay unless it is purely structural or a rejected AI suggestion. */
export function propagates(edge: ImpactEdge, opts: SimulationOptions): boolean {
  if (edge.kind === 'owns' || edge.rejected) return false
  if (edge.source === 'ai-inferred' && !edge.confirmed) return opts.includeAiInferred
  return true
}

export function isInferred(edge: ImpactEdge): boolean {
  return edge.source === 'ai-inferred' && !edge.confirmed
}

/**
 * Breadth-first traversal downstream of `targetId`.
 * A node receives max(0, upstreamDelay − its slack). Delays only ever increase and are
 * bounded by `delayDays`, so the walk terminates even if the graph contains a cycle.
 */
export function traverseDownstream(
  targetId: string,
  delayDays: number,
  nodes: ImpactNode[],
  edges: ImpactEdge[],
  opts: SimulationOptions,
): { affected: AffectedItem[]; absorbed: AbsorbedItem[] } {
  const slack = new Map(nodes.map((n) => [n.id, n.slackDays]))
  const out = new Map<string, ImpactEdge[]>()
  for (const e of edges) {
    if (!propagates(e, opts)) continue
    const list = out.get(e.from) ?? []
    list.push(e)
    out.set(e.from, list)
  }

  const delay = Math.max(0, Math.floor(delayDays))
  const found = new Map<string, AffectedItem>()
  found.set(targetId, { id: targetId, depth: 0, delayDays: delay, viaEdgeId: null, viaFrom: null })
  const absorbed = new Map<string, AbsorbedItem>()
  const queue: string[] = [targetId]

  while (queue.length) {
    const id = queue.shift()!
    const current = found.get(id)!
    for (const edge of out.get(id) ?? []) {
      const s = slack.get(edge.to) ?? 0
      const incoming = current.delayDays - s
      const existing = found.get(edge.to)
      if (incoming <= 0) {
        if (!existing && !absorbed.has(edge.to) && edge.to !== targetId) {
          absorbed.set(edge.to, {
            id: edge.to,
            depth: current.depth + 1,
            slackDays: s,
            incomingDays: current.delayDays,
            viaEdgeId: edge.id,
          })
        }
        continue
      }
      if (!existing) {
        absorbed.delete(edge.to)
        found.set(edge.to, {
          id: edge.to,
          depth: current.depth + 1,
          delayDays: incoming,
          viaEdgeId: edge.id,
          viaFrom: id,
        })
        queue.push(edge.to)
      } else if (incoming > existing.delayDays && edge.to !== targetId) {
        found.set(edge.to, { ...existing, delayDays: incoming, viaEdgeId: edge.id, viaFrom: id })
        queue.push(edge.to)
      }
    }
  }

  const affected = [...found.values()].sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id))
  return { affected, absorbed: [...absorbed.values()] }
}

// ── Formulas ───────────────────────────────────────────────────────────────

const dayWord = (n: number) => `${n} day${n === 1 ? '' : 's'}`

/** Cost exposure: days × daily cost. */
export function costExposure(days: number, dailyCost: number, label = 'Cost exposure'): Calculation {
  const result = Math.round(days * dailyCost)
  return {
    id: `cost-${days}-${dailyCost}`,
    label,
    category: 'cost',
    expression: `${dayWord(days)} × ${usd(dailyCost)}/day = ${usd(result)}`,
    result,
    inputs: [
      { label: 'Delay', value: `${days} days` },
      { label: 'Daily cost', value: usd(dailyCost) },
    ],
  }
}

/** Revenue timing exposure: annual ÷ 365 × days, plus gross-profit exposure at margin %. */
export function revenueTimingExposure(
  days: number,
  annualRevenue: number,
  marginPct: number,
): { revenue: Calculation; grossProfit: Calculation } {
  const exact = (annualRevenue * days) / 365
  const perDay = Math.round(annualRevenue / 365)
  const revenue: Calculation = {
    id: `rev-${days}-${annualRevenue}`,
    label: 'Revenue timing exposure',
    category: 'revenue',
    expression: `${usd(annualRevenue)} ÷ 365 ≈ ${usd(perDay)}/day × ${dayWord(days)} = ${usd(exact)}`,
    result: Math.round(exact),
    inputs: [
      { label: 'Expected annual revenue', value: usd(annualRevenue) },
      { label: 'Delay', value: `${days} days` },
    ],
  }
  const gp = exact * (marginPct / 100)
  const grossProfit: Calculation = {
    id: `gp-${days}-${annualRevenue}-${marginPct}`,
    label: 'Gross-profit exposure',
    category: 'gross-profit',
    expression: `${usd(exact)} × ${marginPct}% margin ≈ ${usd(gp)}`,
    result: Math.round(gp),
    inputs: [
      { label: 'Delayed revenue', value: usd(exact) },
      { label: 'Margin', value: `${marginPct}%` },
    ],
  }
  return { revenue, grossProfit }
}

/** Delayed benefit: (base × uplift %) per year, postponed by days ÷ 30 months. */
export function delayedBenefit(days: number, base: number, upliftPct: number): Calculation {
  const annual = base * (upliftPct / 100)
  const months = days / 30
  const result = Math.round((annual * months) / 12)
  return {
    id: `ben-${days}-${base}-${upliftPct}`,
    label: 'Delayed benefits',
    category: 'benefit',
    expression: `${usd(base)} × ${upliftPct}% = ${usd(annual)}/yr · ${usd(annual)} × ${fmtMonths(months)} mo ÷ 12 = ${usd(result)}`,
    result,
    inputs: [
      { label: 'Benefit base', value: usd(base) },
      { label: 'Uplift', value: `${upliftPct}%` },
      { label: 'Delay', value: `${days} days (${fmtMonths(months)} months)` },
    ],
  }
}

function fmtMonths(m: number): string {
  return Number.isInteger(m) ? String(m) : m.toFixed(1)
}

/** Value deferred by a stalled decision: days without progress × value per day. */
export function decisionDeferredValue(daysStalled: number, valuePerDay: number, key: string): Calculation {
  const result = Math.round(daysStalled * valuePerDay)
  return {
    id: `def-${key}`,
    label: `${key} deferred value`,
    category: 'deferred',
    expression: `${daysStalled} days stalled × ${usd(valuePerDay)}/day = ${usd(result)}`,
    result,
    inputs: [
      { label: 'Days without owner update', value: `${daysStalled}` },
      { label: 'Value at stake per day', value: usd(valuePerDay) },
    ],
  }
}

/** Financial calculations for one profile at a given delay. */
export function profileCalculations(profile: FinancialProfile, days: number, entityLabel?: string): Calculation[] {
  const tag = (c: Calculation): Calculation => ({
    ...c,
    id: `${profile.id}-${c.category}`,
    entityId: profile.entityId,
    profileId: profile.id,
    label: entityLabel ? `${c.label} · ${entityLabel}` : c.label,
  })
  if (days <= 0) return []
  switch (profile.model) {
    case 'cost':
      return [tag(costExposure(days, profile.dailyCost))]
    case 'revenue': {
      const { revenue, grossProfit } = revenueTimingExposure(days, profile.expectedAnnualRevenue, profile.marginPct)
      return [tag(revenue), tag(grossProfit)]
    }
    case 'benefit':
      return [tag(delayedBenefit(days, profile.expectedAnnualRevenue, profile.upliftPct))]
  }
}

export function sumCalculations(calcs: Calculation[]) {
  const by = (cat: CalculationCategory) => calcs.filter((c) => c.category === cat).reduce((s, c) => s + c.result, 0)
  const cost = by('cost')
  const revenue = by('revenue')
  const benefit = by('benefit')
  const grossProfit = by('gross-profit')
  return { cost, revenue, grossProfit, benefit, total: cost + revenue + benefit }
}

export function simulateDelay(params: {
  targetId: string
  delayDays: number
  nodes: ImpactNode[]
  edges: ImpactEdge[]
  profiles: FinancialProfile[]
  labels?: Record<string, string>
  opts: SimulationOptions
}): SimulationResult {
  const { targetId, delayDays, nodes, edges, profiles, labels = {}, opts } = params
  const { affected, absorbed } = traverseDownstream(targetId, delayDays, nodes, edges, opts)
  const delayById = new Map(affected.map((a) => [a.id, a.delayDays]))

  const calculations = profiles
    .filter((p) => delayById.has(p.entityId))
    .flatMap((p) => profileCalculations(p, delayById.get(p.entityId)!, labels[p.entityId]))

  const pathEdgeIds = affected.filter((a) => a.viaEdgeId).map((a) => a.viaEdgeId!)
  const edgeById = new Map(edges.map((e) => [e.id, e]))
  const inferred = pathEdgeIds.filter((id) => {
    const e = edgeById.get(id)
    return e ? isInferred(e) : false
  }).length
  const confirmed = pathEdgeIds.length - inferred

  return {
    targetId,
    delayDays: Math.max(0, Math.floor(delayDays)),
    affected,
    absorbed,
    pathEdgeIds,
    calculations,
    totals: sumCalculations(calculations),
    confidence: {
      confirmed,
      inferred,
      confirmedPct: pathEdgeIds.length ? Math.round((confirmed / pathEdgeIds.length) * 100) : 100,
    },
  }
}

// ── Interventions ──────────────────────────────────────────────────────────

export type InterventionSpec = {
  id: string
  title: string
  description: string
  /** Days of the slip this action recovers (capped at the slip). */
  daysRecovered: number
  cost: Calculation
  risk: 'low' | 'medium' | 'high'
  riskNote: string
  jira: {
    project: string
    issueType: 'Task' | 'Story' | 'Epic'
    summary: string
    assigneeId: string
    links: { type: string; key: string }[]
    labels: string[]
  }
}

export type EvaluatedIntervention = InterventionSpec & {
  daysRecovered: number
  residualDays: number
  avoided: Calculation
  net: number
  recommended: boolean
}

const RISK_RANK = { low: 0, medium: 1, high: 2 } as const

/** $ avoided = exposure(slip) − exposure(slip − recovered). Recommends the best net value, then lowest risk. */
export function evaluateInterventions(
  base: SimulationResult,
  specs: InterventionSpec[],
  rerun: (days: number) => SimulationResult,
): EvaluatedIntervention[] {
  const evaluated = specs.map((spec) => {
    const recovered = Math.min(base.delayDays, Math.max(0, Math.floor(spec.daysRecovered)))
    const residualDays = base.delayDays - recovered
    const residual = rerun(residualDays)
    const avoidedValue = base.totals.total - residual.totals.total
    const avoided: Calculation = {
      id: `${spec.id}-avoided`,
      label: '$ avoided',
      category: 'intervention',
      expression: `${usd(base.totals.total)} (${base.delayDays} d) − ${usd(residual.totals.total)} (${residualDays} d) = ${usd(avoidedValue)}`,
      result: avoidedValue,
      inputs: [
        { label: 'Exposure at full slip', value: usd(base.totals.total) },
        { label: 'Days recovered', value: `${recovered}` },
        { label: 'Exposure after action', value: usd(residual.totals.total) },
      ],
    }
    return {
      ...spec,
      daysRecovered: recovered,
      residualDays,
      avoided,
      net: avoidedValue - spec.cost.result,
      recommended: false,
    }
  })
  const best = [...evaluated].sort((a, b) => b.net - a.net || RISK_RANK[a.risk] - RISK_RANK[b.risk])[0]
  if (best && best.net > 0) best.recommended = true
  return evaluated
}

/** Loaded engineer cost used for "add capacity" interventions. */
export const ENGINEER_DAILY_COST = 1000

export function engineerCost(days: number, rampDays = 10): Calculation {
  const total = days + rampDays
  const result = total * ENGINEER_DAILY_COST
  return {
    id: `eng-${days}`,
    label: 'Intervention cost',
    category: 'intervention',
    expression: `1 person × (${days} + ${rampDays} settling-in) days × ${usd(ENGINEER_DAILY_COST)}/day = ${usd(result)}`,
    result,
    inputs: [
      { label: 'People', value: '1' },
      { label: 'Days incl. settling-in', value: `${total}` },
      { label: 'Loaded cost / day', value: usd(ENGINEER_DAILY_COST) },
    ],
  }
}

export function zeroCost(note: string): Calculation {
  return {
    id: `zero-${note}`,
    label: 'Intervention cost',
    category: 'intervention',
    expression: `No direct spend (${note}) = ${usd(0)}`,
    result: 0,
    inputs: [{ label: 'Direct spend', value: usd(0) }],
  }
}
