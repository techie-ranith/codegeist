import { describe, expect, it } from 'vitest'
import { BRIEF_SLIP_DAYS, briefNow, deferredSummaryNow, kpisNow } from './index'

describe('executive brief (demo workspace)', () => {
  const brief = briefNow('elena')

  it('value at risk is the same figure as the Home KPI', () => {
    const kpi = kpisNow().find((k) => k.id === 'value-at-risk')!
    expect(brief.valueAtRisk.total).toBe(kpi.value)
    expect(brief.valueAtRisk.total).toBe(3429292)
    expect(brief.valueAtRisk.calculations.length).toBeGreaterThan(0)
  })

  it('stalled decisions match DecisionOS', () => {
    const d = deferredSummaryNow()
    expect(brief.stalled).toEqual({ count: d.count, total: d.total, threshold: d.threshold })
    expect(brief.stalled.total).toBe(2100000)
  })

  it('the top risk is the blocked auth epic, traced back to the stalled identity decision', () => {
    expect(brief.topRisk?.targetId).toBe('e-auth')
    expect(brief.topRisk?.value).toBe(1329292)
    expect(brief.topRisk?.waitingOn?.key).toBe('DEC-07')
    expect(brief.headline).toBe(
      '$3.4M of planned value is at risk. The biggest single cause is Auth Session Rewrite (PLAT-100). ' +
        'It is blocked on the critical path, and a 30-day slip would cost $1.3M. ' +
        'It is waiting on DEC-07 “Consolidate on a single identity provider”, which has had no update in 26 days.',
    )
  })

  it('recommends escalating the decision, with a Jira draft ready to approve', () => {
    const r = brief.recommendation!
    expect(r.id).toBe('escalate')
    expect(r.recommended).toBe(true)
    expect(r.slipDays).toBe(BRIEF_SLIP_DAYS)
    expect(r.daysRecovered).toBe(20)
    expect(r.avoided.result).toBe(1061195)
    expect(r.cost.result).toBe(0)
    expect(r.jira.summary).toContain('DEC-07')
  })

  it('lists goals as plain-language traffic lights', () => {
    expect(brief.goals.map((g) => [g.title, g.health])).toEqual([
      ['Cut operating cost 20%', 'watch'],
      ['Grow digital revenue $5M', 'attention'],
      ['Launch new onboarding experience', 'watch'],
    ])
    expect(brief.goalsOnTrack).toBe(0)
    expect(brief.goals.every((g) => g.status.length > 0)).toBe(true)
  })

  it('shows only the decisions escalated to the viewer', () => {
    expect(brief.awaitingYou.map((d) => d.key)).toEqual(['DEC-09', 'DEC-14'])
    expect(briefNow('nina').awaitingYou).toEqual([])
    expect(briefNow().awaitingYou).toEqual([])
  })
})
