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
    expect(decisionDeferredValue(21, 3200, 'DEC-01').result).toBe(67200)
  })

  it('only DEC-01 is stalled at a 14-day threshold: 21 days × $3,200 = $67,200', () => {
    const stalled = DECISIONS.filter((d) => d.status !== 'on_track' && d.daysSinceUpdate >= 14)
    expect(stalled.map((d) => d.key)).toEqual(['DEC-01'])
    const total = stalled.reduce((s, d) => s + decisionDeferredValue(d.daysSinceUpdate, d.valuePerDay, d.key).result, 0)
    expect(total).toBe(67_200)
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
    expect(sim('SALE-5', 14)).toEqual(sim('SALE-5', 14))
  })
})

describe('New Year Sale demo data', () => {
  it('SALE-5: a 30-day delay costs $96,000 in lost profit and storage', () => {
    const r = sim('SALE-5', 30)
    const by = (cat: string) => r.calculations.filter((c) => c.category === cat).reduce((s, c) => s + c.result, 0)
    // $10,000 extra sales a day × 30% margin = $3,000 lost profit a day, plus $200 a day storage.
    expect(by('gross-profit')).toBe(90_000)
    expect(by('cost')).toBe(6_000)
    expect(by('gross-profit') + by('cost')).toBe(96_000)
    // The engine's total counts the delayed sales themselves, not the profit on them.
    expect(r.totals).toMatchObject({ revenue: 300_000, grossProfit: 90_000, cost: 6_000, total: 306_000 })
  })

  it('SALE-5 reaches both money lines and both sale goals through the dependency chain', () => {
    const r = sim('SALE-5', 30)
    const ids = r.affected.map((a) => a.id)
    expect(ids).toEqual(expect.arrayContaining(['SALE-6', 'SALE-7', 'SALE-9', 'SALE-11', 'e-store', 'm-sale-start', 'g-sale-start', 'g-sale-revenue']))
    expect(r.affected.find((a) => a.id === 'm-sale-start')?.delayDays).toBe(30)
    expect(r.calculations.map((c) => c.profileId).sort()).toEqual(['fp-sale-sales', 'fp-sale-sales', 'fp-sale-storage'])
  })

  it('escalating DEC-01 wins back 20 of 30 days and avoids $204,000', () => {
    const base = sim('SALE-5', 30)
    const spec: InterventionSpec = {
      id: 'escalate',
      title: 'Escalate',
      description: '',
      daysRecovered: 20,
      cost: zeroCost('owner time'),
      risk: 'low',
      riskNote: '',
      jira: { project: 'SALE', issueType: 'Task', summary: '', assigneeId: 'leo', links: [], labels: [] },
    }
    const [ev] = evaluateInterventions(base, [spec], (d) => sim('SALE-5', d))
    expect(ev.avoided.result).toBe(204_000)
    expect(ev.recommended).toBe(true)
  })

  it('a stock delay also delays the sale start', () => {
    const r = sim('SALE-10', 5)
    expect(r.affected.some((a) => a.id === 'e-stock')).toBe(true)
    expect(r.affected.find((a) => a.id === 'm-sale-start')?.delayDays).toBe(5)
    expect(r.totals.total).toBe(51_000)
  })

  it('the stock goal is not on the path of the sales money', () => {
    const r = sim('m-sale-start', 1)
    expect(r.affected.some((a) => a.id === 'g-sale-stock')).toBe(false)
  })
})
