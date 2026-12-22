import { describe, expect, it } from 'vitest'
import { BRIEF_SLIP_DAYS, briefNow, deferredSummaryNow, kpisNow } from './index'

describe('executive brief (New Year Sale demo)', () => {
  const brief = briefNow('nina')

  it('value at risk is the same figure as the Home KPI', () => {
    const kpi = kpisNow().find((k) => k.id === 'value-at-risk')!
    expect(brief.valueAtRisk.total).toBe(kpi.value)
    // $67,200 deferred by DEC-01 + $306,000 for a 30-day slip of SALE-5.
    expect(brief.valueAtRisk.total).toBe(373200)
    expect(brief.valueAtRisk.calculations.length).toBeGreaterThan(0)
  })

  it('stalled decisions match DecisionOS', () => {
    const d = deferredSummaryNow()
    expect(brief.stalled).toEqual({ count: d.count, total: d.total, threshold: d.threshold })
    expect(brief.stalled).toMatchObject({ count: 1, total: 67200 })
  })

  it('the top risk is SALE-5, traced back to the stalled discount decision', () => {
    expect(brief.topRisk?.targetId).toBe('SALE-5')
    expect(brief.topRisk?.value).toBe(306000)
    expect(brief.topRisk?.ownerName).toBe('Dinesh Perera')
    expect(brief.topRisk?.waitingOn?.key).toBe('DEC-01')
    expect(brief.headline).toBe(
      '$373K of planned value is at risk. The biggest single cause is Update sale prices in the online store (SALE-5). ' +
        'It is blocked on the critical path, and a 30-day slip would cost $306K. ' +
        'It is waiting on DEC-01 “Give 20% off in the New Year Sale”, which has had no update in 21 days.',
    )
  })

  it('recommends asking Leo for the sale product list, with a Jira draft ready to approve', () => {
    const r = brief.recommendation!
    expect(r.id).toBe('escalate')
    expect(r.title).toBe('Escalate DEC-01 to Leo Martin')
    expect(r.description).toMatch(/Ask Leo to send it, with a reply due within 2 days/)
    expect(r.recommended).toBe(true)
    expect(r.slipDays).toBe(BRIEF_SLIP_DAYS)
    expect(r.daysRecovered).toBe(20)
    expect(r.avoided.result).toBe(204000)
    expect(r.cost.result).toBe(0)
    expect(r.jira).toMatchObject({ project: 'SALE', assigneeId: 'leo' })
    expect(r.jira.summary).toContain('DEC-01')
  })

  it('lists goals as plain-language traffic lights', () => {
    expect(brief.goals.map((g) => [g.title, g.health])).toEqual([
      ['Start the New Year Sale on 1 Jan 2027', 'attention'],
      ['Earn $300,000 in extra sales in January', 'watch'],
      ['Have sale stock ready by 30 Dec 2026', 'healthy'],
    ])
    expect(brief.goalsOnTrack).toBe(1)
    expect(brief.goals.every((g) => g.status.length > 0)).toBe(true)
  })

  it('shows only the decisions escalated to the viewer', () => {
    expect(briefNow('grace').awaitingYou.map((d) => d.key)).toEqual(['DEC-01'])
    expect(brief.awaitingYou).toEqual([])
    expect(briefNow().awaitingYou).toEqual([])
  })
})
