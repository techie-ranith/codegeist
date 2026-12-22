import { describe, expect, it } from 'vitest'
import { validateConfigPatch } from '../src/config'
import { ACTIVITY_CAP, K } from '../src/storage/keys'
import { MAX_VALUE_BYTES, memoryKv } from '../src/storage/kv'
import { loadWorkspace, patchOf, saveWorkspace } from '../src/storage/repo'
import { seedForSite, seedWorkspace } from '../src/storage/seed'
import { seedState } from '../src/shared/services/store.core'

const now = new Date('2026-11-17T00:00:00Z')

describe('workspace storage', () => {
  it('round-trips the seeded workspace exactly', async () => {
    const kv = memoryKv()
    await seedWorkspace(kv, { by: 'system', now })
    expect(await loadWorkspace(kv)).toEqual(seedState())
  })

  it('keeps every stored value well inside Forge’s 240 KiB limit', async () => {
    const kv = memoryKv()
    await seedWorkspace(kv, { siteUrl: 'https://acme.atlassian.net', by: 'system', now })
    for (const [key, value] of Object.entries(kv.dump())) {
      expect(Buffer.byteLength(JSON.stringify(value)), key).toBeLessThan(MAX_VALUE_BYTES / 2)
    }
  })

  it('writes only what changed, splits audit trails, and caps activity', async () => {
    const kv = memoryKv()
    await seedWorkspace(kv, { by: 'system', now })
    const before = await loadWorkspace(kv)
    const writes = kv.writes

    const after = {
      ...before,
      profiles: before.profiles.map((p, i) =>
        i === 0 ? { ...p, dailyCost: 1, audit: [...p.audit, { date: '2026-11-17', by: 'x', field: 'Daily cost', before: 'a', after: 'b' }] } : p,
      ),
      activity: Array.from({ length: ACTIVITY_CAP + 50 }, (_, n) => ({ ...before.activity[0], id: `a${n}` })),
    }
    const changed = await saveWorkspace(kv, before, after)
    expect(changed.sort()).toEqual(['activity', 'profiles'])
    // profiles list + one audit key + activity — not every collection.
    expect(kv.writes - writes).toBe(3)
    expect((await kv.get<unknown[]>(K.activity))!.length).toBe(ACTIVITY_CAP)
    expect(patchOf(after, changed).activity).toHaveLength(ACTIVITY_CAP)

    const reloaded = await loadWorkspace(kv)
    expect(reloaded.profiles[0].audit).toEqual(after.profiles[0].audit)
    expect(reloaded.profiles[1].audit).toEqual(before.profiles[1].audit)
  })

  it('stores published snapshots apart from the report list', async () => {
    const kv = memoryKv()
    await seedWorkspace(kv, { by: 'system', now })
    const before = await loadWorkspace(kv)
    const snapshot = { targetId: 'SALE-5', delayDays: 1, affected: [], absorbed: [], pathEdgeIds: [], calculations: [], totals: { cost: 1, revenue: 0, grossProfit: 0, benefit: 0, total: 1 }, confidence: { confirmed: 0, inferred: 0, confirmedPct: 100 } }
    const after = { ...before, reports: before.reports.map((r, i) => (i === 0 ? { ...r, snapshot } : r)) }
    await saveWorkspace(kv, before, after)
    expect((await kv.get<any[]>(K.reports))![0]).toMatchObject({ hasSnapshot: true })
    expect((await kv.get<any[]>(K.reports))![0]).not.toHaveProperty('snapshot')
    expect((await loadWorkspace(kv)).reports[0].snapshot).toEqual(snapshot)
  })

  it('can skip derived collections (live mode)', async () => {
    const kv = memoryKv()
    await seedWorkspace(kv, { by: 'system', now })
    const before = await loadWorkspace(kv)
    const changed = await saveWorkspace(kv, before, { ...before, issues: [] }, { skip: ['issues'] })
    expect(changed).toEqual(['issues'])
    expect((await loadWorkspace(kv)).issues).toEqual(before.issues)
  })

  it('refuses oversized values like Forge does', async () => {
    await expect(memoryKv().set('big', 'x'.repeat(MAX_VALUE_BYTES))).rejects.toThrow(/MAX_SIZE/)
  })

  it('seeding is idempotent unless forced, and rebases fixture links', async () => {
    const kv = memoryKv()
    expect(await seedWorkspace(kv, { by: 'system', now })).toBe(true)
    expect(await seedWorkspace(kv, { by: 'system', now })).toBe(false)
    expect(await seedWorkspace(kv, { by: 'admin', now, force: true })).toBe(true)
    const s = seedForSite('https://acme.atlassian.net/')
    expect(s.decisions.every((d) => d.confluencePage.url.startsWith('https://acme.atlassian.net/wiki/'))).toBe(true)
    expect(s.reports.filter((r) => r.confluenceUrl).every((r) => r.confluenceUrl!.startsWith('https://acme.atlassian.net/'))).toBe(true)
  })
})

describe('config validation', () => {
  it('normalises good input', () => {
    expect(
      validateConfigPatch({
        projectKeys: ['sale', ' ops ', 'sale'],
        projectTeam: { sale: 'platform' },
        fields: { startDate: 'customfield_10015', flagged: '' },
        groupRoles: { 'finance-leads': 'cfo' },
      }),
    ).toEqual({
      projectKeys: ['SALE', 'OPS'],
      projectTeam: { SALE: 'platform' },
      fields: { startDate: 'customfield_10015', flagged: '' },
      groupRoles: { 'finance-leads': 'cfo' },
    })
  })

  it.each([
    [{ mode: 'turbo' }, /Mode/],
    [{ projectTeam: { SALE: 'marketing' } }, /not a team/],
    [{ fields: { startDate: 'start' } }, /custom field/],
    [{ reportParentPageId: 'abc' }, /numeric/],
    [{ groupRoles: { g: 'king' } }, /not a role/],
    [{ maxIssues: 5000 }, /between/],
    [{ whatever: 1 }, /Unknown setting/],
  ])('rejects %j', (patch, msg) => {
    expect(() => validateConfigPatch(patch)).toThrow(msg)
  })
})
