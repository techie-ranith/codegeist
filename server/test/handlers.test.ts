import { describe, expect, it } from 'vitest'
import { toEnvelopeError } from '../src/errors'
import { createHandlers } from '../src/handlers'
import { K } from '../src/storage/keys'
import { ALICE, BOB, SITE, fakeConfluence, fakeJira, setup } from './fakes'

/** Runs a handler and returns the error code it failed with (or 'OK'). */
async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'OK'
  } catch (e) {
    return toEnvelopeError(e).code
  }
}

const asRole = async (kv: ReturnType<typeof setup>['kv'], accountId: string, role: string) =>
  kv.set(K.roles, { ...((await kv.get<Record<string, string>>(K.roles)) ?? {}), [accountId]: role })

describe('boot', () => {
  it('seeds the demo workspace lazily on first use and returns it', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    expect(await kv.get(K.seed)).toBeUndefined()

    const { context, snapshot } = await h.boot(null, ctx())
    expect(await kv.get(K.seed)).toMatchObject({ version: 1, by: ALICE })
    expect(snapshot.state.decisions).toHaveLength(10)
    expect(snapshot.state.issues.length).toBeGreaterThan(30)
    expect(snapshot.org.today).toBe('2026-11-09') // frozen demo clock
    // Fixture links are rebased onto this site rather than the fictional one.
    expect(snapshot.state.decisions[0].confluencePage.url.startsWith(SITE)).toBe(true)
    expect(context).toMatchObject({ accountId: ALICE, displayName: 'Alice Ng', role: 'viewer', admin: false, mode: 'demo' })
    expect(context.capabilities).toEqual(['financials.view', 'simulator.run'])
  })

  it('seeds only once', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await h.boot(null, ctx())
    const writes = kv.writes
    await h.boot(null, ctx())
    expect(kv.writes).toBe(writes)
  })

  it('makes Jira administrators PMO + app admin by default', async () => {
    const { deps, jira, ctx } = setup()
    jira.admins.add(ALICE)
    const { context } = await createHandlers(deps).boot(null, ctx())
    expect(context).toMatchObject({ role: 'pmo', roleSource: 'site-admin', admin: true })
    expect(context.capabilities).toContain('rules.edit')
    expect(context.capabilities).toContain('admin')
  })

  it('maps Atlassian groups to roles', async () => {
    const { deps, jira, kv, ctx } = setup()
    jira.groups[ALICE] = ['finance-leads']
    await kv.set(K.config, { groupRoles: { 'finance-leads': 'cfo' } })
    const { context } = await createHandlers(deps).boot(null, ctx())
    expect(context).toMatchObject({ role: 'cfo', roleSource: 'group' })
  })

  it('asks Jira for the site URL when the call context lacks it', async () => {
    const { deps } = setup()
    const { context, snapshot } = await createHandlers(deps).boot(null, { accountId: ALICE })
    expect(context.siteUrl).toBe(SITE)
    expect(snapshot.state.decisions[0].confluencePage.url.startsWith(SITE)).toBe(true)
  })

  it('refuses anonymous calls', async () => {
    const { deps } = setup()
    expect(await code(createHandlers(deps).boot(null, { siteUrl: SITE }))).toBe('FORBIDDEN')
  })
})

describe('financial inputs', () => {
  it('lets a CFO edit, records a real audit entry, and persists it', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'cfo')

    const res = await h['financials.update']({ id: 'fp-erp', field: 'dailyCost', value: 40000 }, ctx())
    const profile = res.patch.profiles!.find((p) => p.id === 'fp-erp')!
    expect(profile.dailyCost).toBe(40000)
    expect(profile.audit.at(-1)).toMatchObject({ by: ALICE, field: 'Daily cost', before: '$35,000', after: '$40,000' })
    expect(res.patch.activity![0]).toMatchObject({ actorId: ALICE, kind: 'input-updated' })
    expect(res.patch.activity![0].text).toBe(`Alice Ng updated daily cost on ${profile.name}.`)

    // Audit lives in its own key; the profile list doesn't carry it.
    expect((await kv.get<unknown[]>(K.audit('fp-erp')))!.length).toBe(profile.audit.length)
    expect((await kv.get<any[]>(K.profiles))!.every((p) => !('audit' in p))).toBe(true)

    // A fresh load sees the change and the stitched-back audit trail.
    const { snapshot } = await h.boot(null, ctx())
    const reloaded = snapshot.state.profiles.find((p) => p.id === 'fp-erp')!
    expect(reloaded.dailyCost).toBe(40000)
    expect(reloaded.audit).toEqual(profile.audit)
    expect(snapshot.directory[ALICE]).toBe('Alice Ng')
  })

  it('lets a CFO set a demo decision’s value per day and keeps it', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'cfo')
    await h['decisions.setValue']({ id: 'd-idp', valuePerDay: 25000 }, ctx())
    const { snapshot } = await h.boot(null, ctx())
    const d = snapshot.state.decisions.find((x) => x.id === 'd-idp')!
    expect(d.valuePerDay).toBe(25000)
    expect(d.changeLog.at(-1)).toMatchObject({ field: 'Value per day', before: '$20,000', after: '$25,000' })
    expect(await code(h['decisions.setValue']({ id: 'd-nope', valuePerDay: 1 }, ctx()))).toBe('NOT_FOUND')
  })

  it('refuses everyone else server-side, whatever the UI shows', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    expect(await code(h['financials.update']({ id: 'fp-erp', field: 'dailyCost', value: 1 }, ctx()))).toBe('FORBIDDEN')
    await asRole(kv, ALICE, 'lead')
    expect(await code(h['financials.update']({ id: 'fp-erp', field: 'dailyCost', value: 1 }, ctx()))).toBe('FORBIDDEN')
    // Nothing was written.
    const { snapshot } = await h.boot(null, ctx())
    expect(snapshot.state.profiles.find((p) => p.id === 'fp-erp')!.dailyCost).toBe(35000)
  })

  it('rejects bad fields and values', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'cfo')
    expect(await code(h['financials.update']({ id: 'fp-erp', field: 'ownerId', value: 'x' }, ctx()))).toBe('BAD_REQUEST')
    expect(await code(h['financials.update']({ id: 'fp-erp', field: 'dailyCost', value: 'lots' }, ctx()))).toBe('BAD_REQUEST')
    expect(await code(h['financials.update']({ id: 'nope', field: 'dailyCost', value: 1 }, ctx()))).toBe('NOT_FOUND')
  })
})

describe('relationship review and rules', () => {
  it('accepts an AI-inferred link as CTO and returns only the changed collection', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'cto')
    const { snapshot } = await h.boot(null, ctx())
    const pending = snapshot.state.relationships.find((r) => r.source === 'ai-inferred' && !r.confirmed && !r.rejected)!

    const res = await h['relationships.accept']({ id: pending.id }, ctx())
    expect(Object.keys(res.patch)).toEqual(['relationships'])
    expect(res.patch.relationships!.find((r) => r.id === pending.id)).toMatchObject({ confirmed: true, rejected: false })
  })

  it('validates relationship edits', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'pmo')
    expect(await code(h['relationships.edit']({ id: 'r-1', patch: { label: 'x', kind: 'teleports' } }, ctx()))).toBe('BAD_REQUEST')
  })

  it('lets PMO change rules, with type checking, and the change feeds derived figures', async () => {
    const { deps, kv, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'pmo')
    expect(await code(h['rules.update']({ patch: { stallThresholdDays: 'soon' } }, ctx()))).toBe('BAD_REQUEST')
    const res = await h['rules.update']({ patch: { stallThresholdDays: 30, hackerField: true } }, ctx())
    expect(res.patch.rules).toMatchObject({ stallThresholdDays: 30 })
    expect(res.patch.rules).not.toHaveProperty('hackerField')

    // A 30-day threshold changes what Ask reports, through the same engine.
    const answer = await h.ask({ prompt: 'Which decisions are stalling?' }, ctx())
    expect(answer.paragraphs[0]).toMatch(/30\+ days/)
  })
})

describe('Jira write-back', () => {
  const draft = {
    project: 'PLAT',
    issueType: 'Task',
    summary: 'Escalation: DEC-07 unblock Auth Session Rewrite',
    assigneeId: 'sam',
    links: [{ type: 'relates to', key: 'PLAT-101' }],
    labels: ['impactmesh', 'escalation'],
  }

  it("needs a default project when the draft's project doesn't exist on this site", async () => {
    const { deps, kv, ctx } = setup()
    await asRole(kv, ALICE, 'lead')
    expect(await code(createHandlers(deps)['jira.createIssue']({ draft }, ctx()))).toBe('CONFIG')
  })

  it('creates a real issue in the fallback project, skips unknown links, and records it', async () => {
    const { deps, kv, jira, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'lead')
    await kv.set(K.config, { defaultProjectKey: 'OPS' })

    const res = await h['jira.createIssue']({ draft }, ctx())
    expect(jira.created).toHaveLength(1)
    const { fields, key } = jira.created[0]
    expect(fields).toMatchObject({ project: { key: 'OPS' }, issuetype: { id: '10001' }, summary: draft.summary, labels: ['impactmesh', 'escalation'] })
    // `sam` is a demo person, not an accountId: suggested in the description, never assigned.
    expect(fields.assignee).toBeUndefined()
    expect(JSON.stringify(fields.description)).toContain('Suggested assignee: Sam')

    expect(res.created).toMatchObject({ key, url: `${SITE}/browse/${key}` })
    expect(res.linksSkipped).toEqual(['PLAT-101'])
    expect(res.notes.join(' ')).toMatch(/Created in OPS because PLAT doesn't exist/)
    expect(res.patch.created!.at(-1)!.key).toBe(key)
    expect(res.patch.activity![0].text).toBe(`Alice Ng approved ${key} “${draft.summary}” in Jira.`)
  })

  it('assigns real accountIds and refuses viewers', async () => {
    const { deps, kv, jira, ctx } = setup()
    const h = createHandlers(deps)
    jira.projects.add('PLAT')
    expect(await code(h['jira.createIssue']({ draft }, ctx()))).toBe('FORBIDDEN')
    await asRole(kv, ALICE, 'cto')
    await h['jira.createIssue']({ draft: { ...draft, assigneeId: BOB, links: [] } }, ctx())
    expect(jira.created[0].fields).toMatchObject({ project: { key: 'PLAT' }, assignee: { accountId: BOB } })
  })

  it('rejects malformed drafts', async () => {
    const { deps, kv, ctx } = setup()
    await asRole(kv, ALICE, 'cto')
    expect(await code(createHandlers(deps)['jira.createIssue']({ draft: { ...draft, issueType: 'Saga' } }, ctx()))).toBe('BAD_REQUEST')
  })
})

describe('reports', () => {
  it('needs a report space before publishing', async () => {
    const { deps, kv, ctx } = setup()
    await asRole(kv, ALICE, 'cto')
    expect(await code(createHandlers(deps)['reports.publish']({ id: 'rep-auth' }, ctx()))).toBe('CONFIG')
  })

  it('publishes a real page whose figures match the engine, and freezes them', async () => {
    const { deps, kv, confluence, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'cto')
    await kv.set(K.config, { reportSpaceKey: 'PMO', reportParentPageId: '42' })

    const res = await h['reports.publish']({ id: 'rep-erp' }, ctx())
    expect(confluence.pages).toHaveLength(1)
    const page = confluence.pages[0]
    expect(page).toMatchObject({ spaceId: '98765', parentId: '42', title: 'ERP cutover slip — 15 days' })
    // The pinned demo figure: a 15-day ERP core slip costs $525,000.
    expect(page.storage).toContain('$525,000')
    expect(page.storage).toContain('15 days × $35,000/day')
    expect(confluence.labels[res.pageId]).toEqual(['impactmesh'])

    const report = res.patch.reports!.find((r) => r.id === 'rep-erp')!
    expect(report).toMatchObject({ published: true, confluenceUrl: res.url, publishedPageId: res.pageId })
    expect(report.snapshot!.totals.cost).toBe(525000)

    // The frozen snapshot survives a reload and ignores later input changes.
    await asRole(kv, ALICE, 'cfo')
    await h['financials.update']({ id: 'fp-erp', field: 'dailyCost', value: 99000 }, ctx())
    const { snapshot } = await h.boot(null, ctx())
    expect(snapshot.state.reports.find((r) => r.id === 'rep-erp')!.snapshot!.totals.cost).toBe(525000)
    expect(await kv.get(K.reportSnapshot('rep-erp'))).toBeTruthy()
  })

  it('publishes an executive brief with the headline and recommendation ahead of the evidence', async () => {
    const { deps, kv, confluence, ctx } = setup()
    const h = createHandlers(deps)
    await asRole(kv, ALICE, 'cfo')
    await kv.set(K.config, { reportSpaceKey: 'PMO' })

    const { report } = await h['reports.create']({ title: 'Executive brief', targetId: 'e-auth', delayDays: 30, kind: 'brief' }, ctx())
    expect(report.kind).toBe('brief')
    expect(report.summary).toMatch(/^\$3\.4M of planned value is at risk\./)

    await h['reports.publish']({ id: report.id }, ctx())
    const storage = confluence.pages[0].storage
    const at = (s: string) => storage.indexOf(s)
    expect(at('Recommendation: Escalate DEC-07 to Sam Adeyemi')).toBeGreaterThan(-1)
    expect(storage).toContain('$1,061,195')
    expect(at('Strategic goals')).toBeLessThan(at('Evidence: the biggest single cause'))
    expect(at('Evidence: the biggest single cause')).toBeLessThan(at('Exposure and formulas'))
  })

  it('creates reports for anyone who can run the simulator, validating the target', async () => {
    const { deps, ctx } = setup()
    const h = createHandlers(deps)
    const res = await h['reports.create']({ title: 'Auth slip', targetId: 'e-auth', delayDays: 14 }, ctx())
    expect(res.report).toMatchObject({ title: 'Auth slip', authorId: ALICE, published: false })
    expect(await code(h['reports.create']({ title: 'x', targetId: 'nope', delayDays: 1 }, ctx()))).toBe('NOT_FOUND')
  })
})

describe('Ask runs the same engine as the UI', () => {
  it('answers the stalled-decisions question with the pinned $2.1M', async () => {
    const { deps, ctx } = setup()
    const a = await createHandlers(deps).ask({ prompt: 'Which decisions are stalling and who owns them?' }, ctx())
    expect(a.paragraphs[0]).toContain('$2,100,000')
    expect(a.list).toHaveLength(7)
  })

  it('resolves entities it has no script for', async () => {
    const { deps, ctx } = setup()
    const a = await createHandlers(deps).ask({ prompt: 'what if the billing integration slips 3 weeks' }, ctx())
    expect(a.sim).toMatchObject({ targetId: 'e-bill', days: 21 })
  })
})

describe('scenarios are per user', () => {
  it('keeps each person’s saved scenarios apart', async () => {
    const { deps, ctx } = setup()
    const h = createHandlers(deps)
    const s = { id: 'sc-1', name: 'Auth · 14d', targetId: 'e-auth', days: 14, includeAi: true, savedAt: '2026-11-17' }
    expect(await h['scenarios.save']({ scenario: s }, ctx(ALICE))).toEqual([s])
    expect((await h.boot(null, ctx(BOB))).snapshot.scenarios).toEqual([])
    expect((await h.boot(null, ctx(ALICE))).snapshot.scenarios).toEqual([s])
    expect(await h['scenarios.delete']({ id: 'sc-1' }, ctx(ALICE))).toEqual([])
  })
})

describe('admin', () => {
  it('is limited to Jira administrators', async () => {
    const { deps, jira, ctx } = setup()
    const h = createHandlers(deps)
    expect(await code(h['admin.setRole']({ accountId: BOB, role: 'cfo' }, ctx()))).toBe('FORBIDDEN')
    jira.admins.add(ALICE)
    expect(await h['admin.setRole']({ accountId: BOB, role: 'cfo' }, ctx())).toEqual([{ accountId: BOB, role: 'cfo', name: 'Bob Ortiz' }])
    expect(await code(h['admin.setRole']({ accountId: BOB, role: 'emperor' }, ctx()))).toBe('BAD_REQUEST')
    expect(await h['admin.setRole']({ accountId: BOB, role: null }, ctx())).toEqual([])
  })

  it('validates config and rejects unknown settings', async () => {
    const { deps, jira, ctx } = setup()
    const h = createHandlers(deps)
    jira.admins.add(ALICE)
    expect(await code(h['admin.setConfig']({ patch: { projectKeys: ['not a key'] } }, ctx()))).toBe('BAD_REQUEST')
    expect(await code(h['admin.setConfig']({ patch: { surprise: 1 } }, ctx()))).toBe('BAD_REQUEST')
    const cfg = await h['admin.setConfig']({ patch: { projectKeys: ['ops'], reportSpaceKey: 'PMO' } }, ctx())
    expect(cfg).toMatchObject({ projectKeys: ['OPS'], reportSpaceKey: 'PMO', mode: 'demo' })
  })

  it('resets demo data on request', async () => {
    const { deps, jira, kv, ctx } = setup()
    const h = createHandlers(deps)
    jira.admins.add(ALICE)
    await asRole(kv, ALICE, 'cfo')
    await h['financials.update']({ id: 'fp-erp', field: 'dailyCost', value: 1 }, ctx())
    expect(await h['admin.seed']({ force: true }, ctx())).toEqual({ seeded: true })
    const { snapshot } = await h.boot(null, ctx())
    expect(snapshot.state.profiles.find((p) => p.id === 'fp-erp')!.dailyCost).toBe(35000)
  })
})

describe('live mode', () => {
  const issue = (key: string, extra: Record<string, unknown> = {}) => ({
    id: key,
    key,
    fields: {
      summary: `Work ${key}`,
      issuetype: { name: 'Story' },
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      assignee: { accountId: BOB },
      project: { key: 'OPS' },
      parent: { key: 'OPS-1', fields: { summary: 'Ops platform epic' } },
      created: '2026-11-01T10:00:00.000+0000',
      duedate: '2026-11-30',
      issuelinks: [],
      ...extra,
    },
  })

  it('reads issues from Jira and decisions from Confluence, joined with stored app data', async () => {
    const jira = fakeJira({
      issues: [
        issue('OPS-2', { issuelinks: [{ type: { name: 'Blocks' }, outwardIssue: { key: 'OPS-3' } }] }),
        issue('OPS-3', {
          issuelinks: [{ type: { name: 'Blocks' }, inwardIssue: { key: 'OPS-2', fields: { status: { statusCategory: { key: 'indeterminate' } } } } }],
        }),
      ],
    })
    const confluence = fakeConfluence()
    confluence.decisions = [
      {
        id: '777',
        title: 'ADR-3 Move ops to the new queue',
        space: { key: 'ENG' },
        history: { createdDate: '2026-10-01T00:00:00Z', createdBy: { accountId: BOB } },
        version: { when: '2026-10-05T00:00:00Z', number: 2 },
        body: { storage: { value: '<h2>Decision</h2><p>We move to the new queue.</p><p>Tracked in OPS-2.</p>' } },
        _links: { webui: '/spaces/ENG/pages/777' },
      },
    ]
    const { deps, kv, ctx } = setup({ jira, confluence })
    await kv.set(K.config, { mode: 'live', projectKeys: ['OPS'], projectTeam: { OPS: 'operations' }, decisionSpaceKeys: ['ENG'] })
    const h = createHandlers(deps)

    const { snapshot, context } = await h.boot(null, ctx())
    expect(context.mode).toBe('live')
    expect(snapshot.state.issues.map((i) => i.key)).toEqual(['OPS-2', 'OPS-3'])
    expect(snapshot.state.issues[1].status).toBe('blocked') // blocked by an unresolved issue
    expect(snapshot.state.issues[0]).toMatchObject({ blocks: ['OPS-3'], teamId: 'operations', epicId: 'epic:OPS-1' })
    expect(snapshot.org.epics.find((e) => e.id === 'epic:OPS-1')).toMatchObject({ title: 'Ops platform epic', initiativeId: 'i-live' })
    expect(snapshot.org.people.find((p) => p.id === BOB)?.name).toBe('Bob Ortiz')

    const d = snapshot.state.decisions[0]
    expect(d).toMatchObject({ id: 'dec:777', key: 'ADR-3', text: 'We move to the new queue.', linkedIssueKeys: ['OPS-2'], valuePerDay: 0 })
    expect(d.confluencePage.url).toBe(`${SITE}/wiki/spaces/ENG/pages/777`)

    // Writes in live mode never persist the derived Jira/Confluence collections.
    await asRole(kv, ALICE, 'pmo')
    await h['rules.update']({ patch: { stallThresholdDays: 20 } }, ctx())
    expect((await kv.get<unknown[]>(K.issues))!.length).toBeGreaterThan(30) // still the seed
  })

  const decisionPage = (id: string, title: string) => ({
    id,
    title,
    space: { key: 'IMPACT' },
    history: { createdDate: '2026-09-01T00:00:00Z', createdBy: { accountId: BOB } },
    version: { when: '2026-10-01T00:00:00Z', number: 1 },
    body: { storage: { value: '<h2>Decision</h2><p>Decided.</p>' } },
    _links: { webui: `/spaces/IMPACT/pages/${id}` },
  })

  async function liveDecisions(titles: Record<string, string>) {
    const confluence = fakeConfluence()
    confluence.decisions = Object.entries(titles).map(([id, title]) => decisionPage(id, title))
    const env = setup({ jira: fakeJira({ issues: [issue('OPS-2')] }), confluence })
    await env.kv.set(K.config, { mode: 'live', projectKeys: ['OPS'], decisionSpaceKeys: ['IMPACT'] })
    return env
  }

  it('gives pages that mirror the demo decision keys the demo value per day, and every other page $0', async () => {
    const { deps, ctx } = await liveDecisions({
      '801': 'DEC-07 — Consolidate on a single identity provider',
      '802': 'DEC-9 Standardise on Kong',
      '803': 'Pricing review',
    })
    const { snapshot } = await createHandlers(deps).boot(null, ctx())
    const byId = Object.fromEntries(snapshot.state.decisions.map((d) => [d.id, d]))
    expect(byId['dec:801']).toMatchObject({ key: 'DEC-07', valuePerDay: 20000, epicIds: ['e-auth'] })
    expect(byId['dec:801'].valueBasis).toMatch(/^Demo value — /)
    expect(byId['dec:802'].valuePerDay).toBe(15500) // DEC-9 is the demo's DEC-09
    expect(byId['dec:803']).toMatchObject({ valuePerDay: 0, epicIds: [] })
  })

  it('lets a CFO set a live decision’s value per day, which outlives the cached pull', async () => {
    const { deps, kv, ctx } = await liveDecisions({ '801': 'DEC-07 — Consolidate on a single identity provider' })
    const h = createHandlers(deps)
    await h.boot(null, ctx()) // warm this user's cache

    expect(await code(h['decisions.setValue']({ id: 'dec:801', valuePerDay: 30000 }, ctx()))).toBe('FORBIDDEN')
    await asRole(kv, ALICE, 'cfo')
    expect(await code(h['decisions.setValue']({ id: 'dec:801', valuePerDay: -5 }, ctx()))).toBe('BAD_REQUEST')
    expect(await code(h['decisions.setValue']({ id: 'dec:801', valuePerDay: '30000' }, ctx()))).toBe('BAD_REQUEST')

    const res = await h['decisions.setValue']({ id: 'dec:801', valuePerDay: 30000, valueBasis: 'Checkout revenue at risk' }, ctx())
    expect(res.patch.decisions!.find((d) => d.id === 'dec:801')).toMatchObject({ valuePerDay: 30000, valueBasis: 'Checkout revenue at risk' })
    const meta = (await kv.get<Record<string, { valuePerDay: number; changeLog: unknown[] }>>(K.decisionMeta))!
    expect(meta['dec:801']).toMatchObject({ valuePerDay: 30000, changeLog: [{ field: 'Value per day', before: '$20,000', after: '$30,000' }] })

    const { snapshot } = await h.boot(null, ctx())
    expect(snapshot.state.decisions[0]).toMatchObject({ valuePerDay: 30000, valueBasis: 'Checkout revenue at risk' })
  })

  it('serves the cached pull until it expires', async () => {
    const jira = fakeJira({ issues: [issue('OPS-2')] })
    const { deps, kv, ctx } = setup({ jira })
    await kv.set(K.config, { mode: 'live', projectKeys: ['OPS'] })
    const h = createHandlers(deps)
    await h.boot(null, ctx())
    jira.issues = [issue('OPS-2'), issue('OPS-9')]
    expect((await h.boot(null, ctx())).snapshot.state.issues).toHaveLength(1)
    expect((await h['snapshot.get']({ fresh: true }, ctx())).state.issues).toHaveLength(2)
  })

  it("never serves one user's cached pull to another, since each pull is read as its user", async () => {
    const jira = fakeJira({ issues: [issue('OPS-2')] })
    const { deps, kv, ctx } = setup({ jira })
    await kv.set(K.config, { mode: 'live', projectKeys: ['OPS'] })
    const h = createHandlers(deps)
    expect((await h.boot(null, ctx(ALICE))).snapshot.state.issues).toHaveLength(1)

    // Bob can see more than Alice. He must get his own pull, not Alice's cache…
    jira.me = BOB
    jira.issues = [issue('OPS-2'), issue('OPS-9')]
    expect((await h.boot(null, ctx(BOB))).snapshot.state.issues).toHaveLength(2)
    // …and his pull must not leak into Alice's view either.
    jira.me = ALICE
    jira.issues = [issue('OPS-2')]
    jira.issues.push(issue('OPS-5'))
    expect((await h.boot(null, ctx(ALICE))).snapshot.state.issues.map((i) => i.key)).toEqual(['OPS-2'])

    // An admin config change invalidates every user's cache at once.
    jira.admins.add(ALICE)
    await h['admin.setConfig']({ patch: { maxIssues: 100 } }, ctx(ALICE))
    expect((await h.boot(null, ctx(ALICE))).snapshot.state.issues.map((i) => i.key)).toEqual(['OPS-2', 'OPS-5'])
  })

  it('explains what is missing when live mode has no projects', async () => {
    const { deps, kv, ctx } = setup()
    await kv.set(K.config, { mode: 'live' })
    expect(await code(createHandlers(deps).boot(null, ctx()))).toBe('CONFIG')
  })
})
