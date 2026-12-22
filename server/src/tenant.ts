/**
 * Assembles one installation's workspace: config, org, state and name directory.
 *
 * Demo mode: the seeded ImpactMesh workspace from Forge Storage, on the frozen
 * demo clock, so the $2.1M story and the pinned figures hold exactly.
 *
 * Live mode: Jira is authoritative for issues, Confluence for decision prose, and
 * Forge Storage for everything Atlassian has no field for (relationships,
 * financial inputs, rules, reports, decision value metadata). The pull is bounded
 * by `config.projectKeys` / `maxIssues` and cached for five minutes, because a
 * resolver has 25 seconds and every module mounts its own iframe.
 */
import type { AppConfig } from './config'
import { notConfigured, toEnvelopeError } from './errors'
import type { ConfluenceClient } from './product/confluence'
import type { JiraClient } from './product/jira'
import { decisionKey, mapDecision, type ConfluencePageJson, type DecisionMeta } from './product/mapDecision'
import { epicIdFor, mapIssue, referencedAccounts, searchFields, type IssueMeta } from './product/mapIssue'
import { DECISIONS } from './shared/data/decisions'
import { SEED_ORG, type Org } from './shared/data/org'
import type { Decision, Epic, Initiative, Issue, Person, TeamId } from './shared/data/types'
import type { WorkspaceState } from './shared/services/store.core'
import { K, LIVE_CACHE_TTL_MS, assertKeyPart } from './storage/keys'
import { MAX_VALUE_BYTES, type KV } from './storage/kv'
import { loadWorkspace } from './storage/repo'
import { isSeeded, seedWorkspace } from './storage/seed'

export type EpicRef = { key: string; title: string; teamId: TeamId }

export type LiveData = {
  at: string
  issues: Issue[]
  decisions: Decision[]
  names: Record<string, string>
  epics: Record<string, EpicRef>
}

export type Tenant = {
  config: AppConfig
  org: Org
  state: WorkspaceState
  directory: Record<string, string>
  /** True when this call seeded the demo workspace (first use). */
  justSeeded: boolean
  live?: { at: string; issues: number; decisions: number }
  /**
   * Set when live mode is on but the Jira/Confluence read failed and the caller
   * asked for a fallback: the tenant then holds the demo workspace, and this says
   * why, in words safe to show the user.
   */
  liveError?: string
}

export type TenantDeps = {
  kv: KV
  jira: () => JiraClient
  confluence: () => ConfluenceClient
  now: () => Date
}

export async function loadTenant(
  deps: TenantDeps,
  opts: {
    config: AppConfig
    siteUrl?: string
    actorId?: string
    fresh?: boolean
    /**
     * Called when the live read fails. With it, the tenant falls back to the demo
     * workspace and carries `liveError`, so the app still opens and an admin can
     * reach Connections to fix the cause. Without it, the error is thrown.
     */
    onLiveError?: (e: unknown) => void
  },
): Promise<Tenant> {
  const { kv } = deps
  const now = deps.now()
  // Lazy seed: covers the case where the install trigger never ran.
  const seededNow = (await isSeeded(kv)) ? false : await seedWorkspace(kv, { siteUrl: opts.siteUrl, by: opts.actorId ?? 'system', now })

  const [state, directory] = await Promise.all([loadWorkspace(kv), kv.get<Record<string, string>>(K.directory)])
  const today = opts.config.clock === 'live' ? now.toISOString().slice(0, 10) : SEED_ORG.today
  let org: Org = { ...SEED_ORG, today }

  if (opts.config.mode !== 'live') {
    return { config: opts.config, org, state, directory: directory ?? {}, justSeeded: seededNow }
  }

  let live: LiveData
  try {
    live = await liveData(deps, opts.config, state.rules.stallThresholdDays, today, opts.fresh ?? false, opts.actorId)
  } catch (e) {
    if (!opts.onLiveError) throw e
    opts.onLiveError(e)
    // The demo's figures assume its own date, whatever the clock setting says.
    return {
      config: opts.config,
      org: { ...SEED_ORG },
      state,
      directory: directory ?? {},
      justSeeded: seededNow,
      liveError: toEnvelopeError(e).message,
    }
  }
  org = withLiveOrg(org, live)
  return {
    config: opts.config,
    org,
    state: { ...state, issues: live.issues, decisions: live.decisions },
    directory: { ...(directory ?? {}), ...live.names },
    justSeeded: seededNow,
    live: { at: live.at, issues: live.issues.length, decisions: live.decisions.length },
  }
}

// ── Live pull ──────────────────────────────────────────────────────────────

/**
 * Jira and Confluence are read as the calling user, so what one person may see is
 * not what another may: the cache is per account. Without a known caller there is
 * nothing safe to share, so the pull is neither read from nor written to a cache.
 */
async function liveData(
  deps: TenantDeps,
  config: AppConfig,
  stallThresholdDays: number,
  today: string,
  fresh: boolean,
  accountId: string | undefined,
): Promise<LiveData> {
  if (!config.projectKeys.length) {
    throw notConfigured('Live mode needs at least one Jira project. Add one in Admin → Connections, or switch back to demo mode.')
  }
  const now = deps.now()
  const owner = accountId && accountId !== 'system' ? accountId : undefined
  if (owner) assertKeyPart(owner, 'account id')
  const generation = owner ? ((await deps.kv.get<string>(K.liveCacheGeneration)) ?? '0') : '0'
  if (owner && !fresh) {
    const cached = await readCache(deps.kv, owner, generation)
    if (cached && now.getTime() - Date.parse(cached.at) < LIVE_CACHE_TTL_MS) return cached
  }

  const jira = deps.jira()
  const [issueMeta, decisionMeta] = await Promise.all([
    deps.kv.get<Record<string, IssueMeta>>(K.issueMeta),
    deps.kv.get<Record<string, DecisionMeta>>(K.decisionMeta),
  ])
  const ctx = {
    today,
    projectTeam: config.projectTeam,
    blockedStatusNames: config.blockedStatusNames,
    fields: config.fields,
    // Lets a site that mirrors the demo's epic keys keep its curated relationships.
    epicIdByKey: new Map(SEED_ORG.epics.map((e) => [e.key, e.id])),
    meta: issueMeta ?? {},
  }

  const jql = `project in (${config.projectKeys.map((k) => `"${k}"`).join(', ')}) ORDER BY updated DESC`
  const raw = await jira.search(jql, searchFields(ctx), config.maxIssues)
  const histories = await jira.changelogs(raw.map((i) => i.key))
  const issues = raw.map((i) => mapIssue(i, histories[i.key] ?? [], ctx))

  // Epics the app doesn't know yet, named from the parent field Jira returned.
  const epics: Record<string, EpicRef> = {}
  for (const i of raw) {
    const projectKey = i.fields.project?.key ?? i.key.split('-')[0]
    const parent = i.fields.parent
    const id = epicIdFor(parent?.key, projectKey, ctx)
    if (SEED_ORG.epics.some((e) => e.id === id) || epics[id]) continue
    epics[id] = {
      key: parent?.key ?? projectKey,
      title: parent?.fields?.summary ?? `${projectKey} work without an epic`,
      teamId: config.projectTeam[projectKey] ?? 'platform',
    }
  }

  let decisions: Decision[] = []
  if (config.decisionSpaceKeys.length) {
    const { pages, wikiBase } = await deps.confluence().decisionPages(config.decisionSpaceKeys, config.decisionLabels, 100)
    const issueStatus = new Map(issues.map((i) => [i.key, i.status]))
    const meta = withDemoDecisionValues(pages, decisionMeta ?? {})
    decisions = pages.map((p) => mapDecision(p, { today, wikiBase, stallThresholdDays, issueStatus, meta }))
  }

  const accountIds = [...new Set([...referencedAccounts(issues), ...decisions.map((d) => d.ownerId)])].filter(
    (id) => id && id !== 'system',
  )
  const users = accountIds.length ? await jira.usersBulk(accountIds) : []
  const names = Object.fromEntries(users.map((u) => [u.accountId, u.displayName]))

  const data: LiveData = { at: now.toISOString(), issues, decisions, names, epics }
  if (owner) await writeCache(deps.kv, owner, generation, data)
  return data
}

/** "DEC-01" and "DEC-1" are the same decision. */
function decisionNumber(key: string): string | null {
  const m = key.match(/^DEC-(\d+)$/i)
  return m ? `DEC-${parseInt(m[1], 10)}` : null
}

const DEMO_DECISIONS = new Map(DECISIONS.map((d) => [decisionNumber(d.key), d]))

/**
 * Like `epicIdByKey` for epics: a site that mirrors the demo's decision keys (the
 * seed script writes DEC-01 … DEC-03) starts with the demo's value per day, epics,
 * milestone and escalation. Anything a person has stored wins; every other page
 * keeps $0 until someone enters a value. The basis says it is a demo value.
 */
export function withDemoDecisionValues(pages: ConfluencePageJson[], stored: Record<string, DecisionMeta>): Record<string, DecisionMeta> {
  const out: Record<string, DecisionMeta> = { ...stored }
  for (const page of pages) {
    const id = `dec:${page.id}`
    const number = decisionNumber(decisionKey(page.title, page.id))
    const demo = number ? DEMO_DECISIONS.get(number) : undefined
    if (!demo) continue
    out[id] = {
      valuePerDay: demo.valuePerDay,
      valueBasis: `Demo value — ${demo.valueBasis}`,
      epicIds: demo.epicIds,
      ...(demo.milestoneId ? { milestoneId: demo.milestoneId } : {}),
      ...(demo.escalation ? { escalation: demo.escalation } : {}),
      ...stored[id],
    }
  }
  return out
}

/** Adds the synthetic epics/initiative and the people the live pull referenced, so every lookup resolves. */
export function withLiveOrg(org: Org, live: LiveData): Org {
  const LIVE_INITIATIVE = 'i-live'
  const epics: Epic[] = Object.entries(live.epics).map(([id, ref]) => {
    const mine = live.issues.filter((i) => i.epicId === id)
    const starts = mine.map((i) => i.startDate).sort()
    const dues = mine.map((i) => i.dueDate).sort()
    const blocked = mine.some((i) => i.status === 'blocked')
    return {
      id,
      key: ref.key,
      title: ref.title,
      initiativeId: LIVE_INITIATIVE,
      teamId: ref.teamId,
      ownerId: '',
      openTickets: mine.filter((i) => i.status !== 'done').length,
      totalTickets: mine.length,
      health: blocked ? 'attention' : 'info',
      grade: blocked ? 'C' : 'B',
      startDate: starts[0] ?? org.today,
      dueDate: dues.at(-1) ?? org.today,
    }
  })
  const initiatives: Initiative[] = epics.length
    ? [
        ...org.initiatives,
        {
          id: LIVE_INITIATIVE,
          title: 'Work in Jira',
          portfolio: 'Delivery Portfolio',
          ownerId: '',
          teamId: 'platform',
          goalIds: [],
          epicIds: epics.map((e) => e.id),
          health: epics.some((e) => e.health === 'attention') ? 'attention' : 'info',
          grade: 'B',
        },
      ]
    : org.initiatives

  const known = new Set(org.people.map((p) => p.id))
  const people: Person[] = Object.entries(live.names)
    .filter(([id]) => !known.has(id))
    .map(([id, name]) => ({
      id,
      name,
      initials: name
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      role: 'Atlassian user',
      teamId: live.issues.find((i) => i.assigneeId === id)?.teamId ?? 'platform',
    }))

  return { ...org, epics: [...org.epics, ...epics], initiatives, people: [...org.people, ...people] }
}

// ── Per-user cache, chunked to respect the 240 KiB per-value ceiling ────────
//
// Invalidation is site-wide: clearLiveCache() bumps a generation counter, and a
// head written under an older generation is a miss. Stale entries are simply
// overwritten by that user's next pull.

type CacheHead = { at: string; generation: string; parts: number; names: Record<string, string>; epics: Record<string, EpicRef> }
type CachePart = { issues: Issue[]; decisions: Decision[] }

const headKey = (accountId: string) => K.liveCacheFor(accountId)
const partKey = (accountId: string, n: number) => `${K.liveCacheFor(accountId)}:${n}`
const SAFE_BYTES = Math.floor(MAX_VALUE_BYTES * 0.8)

async function readCache(kv: KV, accountId: string, generation: string): Promise<LiveData | null> {
  const head = await kv.get<CacheHead>(headKey(accountId))
  if (!head || head.generation !== generation) return null
  const parts = await kv.getMany<CachePart>(Array.from({ length: head.parts }, (_, i) => partKey(accountId, i)))
  if (parts.size !== head.parts) return null
  const all = [...parts.values()]
  return { at: head.at, names: head.names, epics: head.epics, issues: all.flatMap((p) => p.issues), decisions: all.flatMap((p) => p.decisions) }
}

async function writeCache(kv: KV, accountId: string, generation: string, data: LiveData) {
  const parts: CachePart[] = []
  let cur: CachePart = { issues: [], decisions: [] }
  let size = 0
  const push = (kind: 'issues' | 'decisions', item: Issue | Decision) => {
    const bytes = Buffer.byteLength(JSON.stringify(item))
    if (size + bytes > SAFE_BYTES && (cur.issues.length || cur.decisions.length)) {
      parts.push(cur)
      cur = { issues: [], decisions: [] }
      size = 0
    }
    ;(cur[kind] as (Issue | Decision)[]).push(item)
    size += bytes
  }
  for (const i of data.issues) push('issues', i)
  for (const d of data.decisions) push('decisions', d)
  parts.push(cur)
  await kv.setMany([
    ...parts.map((value, n) => ({ key: partKey(accountId, n), value })),
    {
      key: headKey(accountId),
      value: { at: data.at, generation, parts: parts.length, names: data.names, epics: data.epics } satisfies CacheHead,
    },
  ])
}

/** Invalidates every user's cached pull (config changed, demo reset). */
export async function clearLiveCache(kv: KV) {
  await kv.set(K.liveCacheGeneration, new Date().toISOString())
  // The pre-per-user shared cache, if this site still has one.
  await kv.delete(K.liveCache)
}
