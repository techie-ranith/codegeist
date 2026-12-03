import { describe, expect, it } from 'vitest'
import {
  costExposure,
  decisionDeferredValue,
  delayedBenefit,
  evaluateInterventions,
  revenueTimingExposure,
  simulateDelay,
  traverseDownstream,
  zeroCost,
  type ImpactEdge,
  type InterventionSpec,
} from './impact'
import { buildEntities, buildImpactEdges, buildImpactNodes } from './graph'
import { DECISIONS } from '../data/decisions'
import { ISSUES } from '../data/issues'
import { RELATIONSHIPS } from '../data/relationships'
import { FINANCIAL_PROFILES } from '../data/financials'
import { EPICS, GOALS, INITIATIVES, MILESTONES, SLACK_DAYS, TEAMS } from '../data/org'

const entities = buildEntities({
  goals: GOALS,
  initiatives: INITIATIVES,
  epics: EPICS,
  milestones: MILESTONES,
  decisions: DECISIONS,
  teams: TEAMS,
  issues: ISSUES,
  relationships: RELATIONSHIPS,
  slack: SLACK_DAYS,
})
const nodes = buildImpactNodes(entities, ISSUES)
const edges = buildImpactEdges(RELATIONSHIPS, ISSUES)

const sim = (targetId: string, delayDays: number, includeAiInferred = true) =>
  simulateDelay({ targetId, delayDays, nodes, edges, profiles: FINANCIAL_PROFILES, opts: { includeAiInferred } })

describe('formulas', () => {
  it('cost exposure: 15 days × $35,000/day = $525,000', () => {
    const c = costExposure(15, 35000)
    expect(c.result).toBe(525000)
    expect(c.expression).toBe('15 days × $35,000/day = $525,000')
  })

  it('revenue timing: $5M ÷ 365 × 30 = $410,959 and 30% margin ≈ $123,288', () => {
    const { revenue, grossProfit } = revenueTimingExposure(30, 5_000_000, 30)
    expect(revenue.result).toBe(410959)
    expect(revenue.expression).toContain('$13,699/day')
    expect(grossProfit.result).toBe(123288)
  })

  it('delayed benefit: $2M × 20% = $400K/yr; 6 months postpones $200,000', () => {
    const b = delayedBenefit(180, 2_000_000, 20)
    expect(b.result).toBe(200000)
    expect(b.expression).toContain('$400,000/yr')
  })

  it('decision deferred value is days × value per day', () => {
    expect(decisionDeferredValue(26, 20000, 'DEC-07').result).toBe(520000)
  })

  it('stalled decisions defer exactly $2.1M at a 14-day threshold', () => {
    const total = DECISIONS.filter((d) => d.status !== 'on_track' && d.daysSinceUpdate >= 14).reduce(
      (s, d) => s + decisionDeferredValue(d.daysSinceUpdate, d.valuePerDay, d.key).result,
      0,
    )
    expect(total).toBe(2_100_000)
  })
})

describe('traverseDownstream', () => {
  const tiny: ImpactEdge[] = [
    { id: 'a-b', from: 'a', to: 'b', kind: 'blocks', label: '', source: 'jira', confirmed: true },
    { id: 'b-c', from: 'b', to: 'c', kind: 'blocks', label: '', source: 'jira', confirmed: true },
    { id: 'a-d', from: 'a', to: 'd', kind: 'depends', label: '', source: 'ai-inferred', confirmed: false },
    { id: 'c-a', from: 'c', to: 'a', kind: 'blocks', label: '', source: 'jira', confirmed: true },
    { id: 't-a', from: 't', to: 'a', kind: 'owns', label: '', source: 'jira', confirmed: true },
  ]
  const tinyNodes = [
    { id: 'a', slackDays: 0 },
    { id: 'b', slackDays: 3 },
    { id: 'c', slackDays: 0 },
    { id: 'd', slackDays: 0 },
  ]

  it('assigns BFS depth and subtracts slack', () => {
    const { affected } = traverseDownstream('a', 10, tinyNodes, tiny, { includeAiInferred: true })
    const byId = Object.fromEntries(affected.map((x) => [x.id, x]))
    expect(byId.a.depth).toBe(0)
    expect(byId.b).toMatchObject({ depth: 1, delayDays: 7 })
    expect(byId.c).toMatchObject({ depth: 2, delayDays: 7 })
    expect(byId.d).toMatchObject({ depth: 1, delayDays: 10 })
  })

  it('terminates on cycles and ignores structural edges', () => {
    const { affected } = traverseDownstream('a', 10, tinyNodes, tiny, { includeAiInferred: true })
    expect(affected.map((x) => x.id).sort()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('can exclude unconfirmed AI-inferred links', () => {
    const { affected } = traverseDownstream('a', 10, tinyNodes, tiny, { includeAiInferred: false })
    expect(affected.some((x) => x.id === 'd')).toBe(false)
  })

  it('records items whose slack absorbs the slip', () => {
    const { affected, absorbed } = traverseDownstream('a', 2, tinyNodes, tiny, { includeAiInferred: false })
    expect(affected.map((x) => x.id)).toEqual(['a'])
    expect(absorbed[0]).toMatchObject({ id: 'b', slackDays: 3 })
  })

  it('is deterministic', () => {
    expect(sim('e-auth', 14)).toEqual(sim('e-auth', 14))
  })
})

describe('demo scenarios on mock data', () => {
  it('ERP: 15-day slip of the core cutover costs $525,000', () => {
    const r = sim('e-erp-core', 15)
    expect(r.totals.cost).toBe(525000)
    expect(r.totals.total).toBe(525000)
    expect(r.affected.map((a) => a.id)).toEqual(
      expect.arrayContaining(['e-erp-fin', 'm-erp', 'i-erp', 'g-cost']),
    )
  })

  it('ERP: escalating the decision recovers 10 days and avoids $350,000', () => {
    const base = sim('e-erp-core', 15)
    const spec: InterventionSpec = {
      id: 'escalate',
      title: 'Escalate',
      description: '',
      daysRecovered: 10,
      cost: zeroCost('owner time'),
      risk: 'low',
      riskNote: '',
      jira: { project: 'ERP', issueType: 'Task', summary: '', assigneeId: 'tom', links: [], labels: [] },
    }
    const [ev] = evaluateInterventions(base, [spec], (d) => sim('e-erp-core', d))
    expect(ev.avoided.result).toBe(350000)
    expect(ev.recommended).toBe(true)
  })

  it('E-commerce: 30-day billing slip delays $410,959 revenue ($123,288 gross profit)', () => {
    const r = sim('e-bill', 30)
    expect(r.totals.revenue).toBe(410959)
    expect(r.totals.grossProfit).toBe(123288)
  })

  it('Onboarding: a 6-month delay postpones $200,000 of benefit', () => {
    expect(sim('e-onb', 180).totals.benefit).toBe(200000)
  })

  it('Auth slip cascades through the critical path to billing and the revenue goal', () => {
    const r = sim('e-auth', 14)
    const ids = r.affected.map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining(['e-api', 'e-bill', 'm-billing', 'g-revenue']))
    expect(r.affected.find((a) => a.id === 'e-data')?.delayDays).toBe(9)
    expect(r.confidence.inferred).toBeGreaterThan(0)
  })

  it('a ticket slip rolls up into its epic', () => {
    const r = sim('ERP-12', 15)
    expect(r.affected.some((a) => a.id === 'e-erp-core')).toBe(true)
    expect(r.totals.cost).toBe(525000)
  })
})
