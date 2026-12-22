import { describe, expect, it } from 'vitest'
import { createActions } from '../src/actions'
import { K } from '../src/storage/keys'
import { ALICE, BOB, fakeJira, setup } from './fakes'

const actions = () => createActions(setup().deps)

describe('Rovo actions', () => {
  it('find-target resolves plain words and Jira keys to ids', async () => {
    const a = actions()
    const r = (await a.findTarget({ query: 'Get the online store ready' })) as any
    expect(r.matches[0]).toMatchObject({ id: 'e-store', kind: 'project' })
    const byKey = (await a.findTarget({ query: 'what about SALE-5?' })) as any
    expect(byKey.matches[0].id).toBe('SALE-5')
    const none = (await a.findTarget({ query: 'zzzz' })) as any
    expect(none.matches).toEqual([])
  })

  it('simulate-delay returns pre-formatted figures with their formulas — nothing to compute', async () => {
    const r = (await actions().simulate({ targetId: 'SALE-5', days: 30 })) as any
    expect(r.totals.cost).toBe('$6,000')
    expect(r.calculations.some((c: any) => c.formula === '30 days × $200/day = $6,000')).toBe(true)
    expect(r.calculations.some((c: any) => c.formula === '$300,000 × 30% margin ≈ $90,000')).toBe(true)
    expect(r.headline).toMatch(/^\$[\d,]+ exposure from a 30-day slip/)
    // Every money value is already a string; the agent never sees a raw number to manipulate.
    for (const v of Object.values(r.totals)) expect(typeof v).toBe('string')
  })

  it('accepts days as a string, since tool inputs arrive loosely typed', async () => {
    const r = (await actions().simulate({ targetId: 'SALE-5', days: '30' })) as any
    expect(r.delayDays).toBe(30)
  })

  it('gives the agent an actionable error instead of failing', async () => {
    const a = actions()
    expect(await a.simulate({ targetId: 'Get the online store ready', days: 14 })).toMatchObject({
      error: expect.stringMatching(/Call find-target first/),
      figuresAvailable: false,
    })
    expect(await a.simulate({ targetId: 'e-store', days: -3 })).toMatchObject({ error: expect.stringMatching(/whole number/) })
  })

  it('list-stalled-decisions reproduces the pinned $67,200 with each formula', async () => {
    const r = (await actions().stalled({})) as any
    expect(r).toMatchObject({ thresholdDays: 14, count: 1, totalDeferred: '$67,200' })
    expect(r.decisions[0].formula).toMatch(/× \$[\d,]+\/day/)
  })

  it('list-interventions recommends one option and explains what it avoids', async () => {
    const r = (await actions().interventions({ targetId: 'SALE-5', days: 30 })) as any
    expect(r.options.filter((o: any) => o.recommended)).toHaveLength(1)
    // The pinned scenario: escalating DEC-01 to Leo recovers 20 days and avoids $204,000.
    expect(r.options.find((o: any) => o.id === 'escalate')).toMatchObject({ daysRecovered: 20, exposureAvoided: '$204,000' })
  })

  it('explain-path walks the dependency chain with sources', async () => {
    const r = (await actions().explainPath({ fromId: 'e-store', toId: 'g-sale-revenue' })) as any
    expect(r.connected).toBe(true)
    expect(r.steps.at(-1).to).toBe('Earn $300,000 in extra sales in January')
    expect(r.steps.every((s: any) => ['jira', 'confluence', 'ai-inferred'].includes(s.source))).toBe(true)
  })

  it('draft-jira-action only ever drafts', async () => {
    const r = (await actions().draftJira({ targetId: 'SALE-5', days: 30, interventionId: 'escalate' })) as any
    expect(r.draftOnly).toBe(true)
    expect(r.createsNothing).toMatch(/Nothing has been created/)
    expect(r.draft.summary).toMatch(/^Escalation:/)
  })

  it('get-executive-brief returns the same headline and recommendation as the Brief screen', async () => {
    const r = (await actions().brief({})) as any
    expect(r.valueAtRisk).toBe('$373,200')
    expect(r.headline).toMatch(/^\$373K of planned value is at risk\. The biggest single cause is Update sale prices in the online store \(SALE-5\)/)
    expect(r.biggestCause.waitingOnDecision).toMatch(/^DEC-01 /)
    expect(r.recommendation).toMatchObject({ interventionId: 'escalate', daysRecovered: '20 of 30 days', lossAvoided: '$204,000', cost: '$0' })
    expect(r.goals.map((g: any) => g.light)).toEqual(['red', 'amber', 'green'])
    expect(r.goalsOnTrack).toBe('1 of 3')
  })

  it('team-capacity flags teams over the threshold', async () => {
    const r = (await actions().capacity({})) as any
    expect(r.warningThresholdPct).toBe(100)
    expect(r.teams[0].plannedCapacityPct).toBeGreaterThanOrEqual(r.teams.at(-1).plannedCapacityPct)
  })
})

describe('Rovo actions in live mode', () => {
  const issue = (key: string) => ({
    id: key,
    key,
    fields: { summary: key, issuetype: { name: 'Task' }, status: { statusCategory: { key: 'new' } }, project: { key: 'OPS' }, issuelinks: [] },
  })

  it("cache live data under the calling user, never a shared key", async () => {
    const { deps, kv, jira } = setup({ jira: fakeJira({ issues: [issue('OPS-2')] }) })
    await kv.set(K.config, { mode: 'live', projectKeys: ['OPS'] })
    const a = createActions(deps)

    await a.capacity({}, { principal: { accountId: ALICE } })
    expect(await kv.get(K.liveCacheFor(ALICE))).toBeTruthy()
    expect(await kv.get(K.liveCache)).toBeUndefined()

    // With no known caller there is nothing safe to cache.
    jira.issues = [issue('OPS-2'), issue('OPS-7')]
    await a.capacity({})
    expect(await kv.get(K.liveCacheFor(BOB))).toBeUndefined()
    expect(((await kv.get<{ parts: number }>(K.liveCacheFor(ALICE))) ?? { parts: 0 }).parts).toBe(1)
  })
})
