/**
 * Reads and writes the workspace (the client's MockState shape) to Forge Storage.
 *
 * Writes are diff-based: only collections that actually changed are written, and
 * the two unbounded pieces are stored apart from their parents — each financial
 * profile's audit trail, and each published report's frozen simulation — then
 * stitched back on read, so callers always see the plain MockState types.
 */
import type { AuditEntry, FinancialProfile, Report } from '../shared/data/types'
import type { SimulationResult } from '../shared/lib/impact'
import { seedState, type WorkspaceState } from '../shared/services/store.core'
import { ACTIVITY_CAP, CREATED_CAP, K, assertKeyPart } from './keys'
import type { KV } from './kv'

type StoredReport = Omit<Report, 'snapshot'> & { hasSnapshot?: boolean }

/** Collections that are derived from Jira/Confluence in live mode and so must not be persisted then. */
export const DERIVED_IN_LIVE: (keyof WorkspaceState)[] = ['issues', 'decisions']

const COLLECTIONS = ['relationships', 'profiles', 'rules', 'reports', 'decisions', 'issues', 'activity', 'created'] as const

export async function loadWorkspace(kv: KV): Promise<WorkspaceState> {
  const base = await kv.getMany<unknown>(COLLECTIONS.map((c) => K[c]))
  const empty = seedState()
  const get = <T>(c: (typeof COLLECTIONS)[number], fallback: T): T => (base.has(K[c]) ? (base.get(K[c]) as T) : fallback)

  const profiles = get<FinancialProfile[]>('profiles', [])
  const reports = get<StoredReport[]>('reports', [])

  const extraKeys = [
    ...profiles.map((p) => K.audit(p.id)),
    ...reports.filter((r) => r.hasSnapshot).map((r) => K.reportSnapshot(r.id)),
  ]
  const extra = extraKeys.length ? await kv.getMany<unknown>(extraKeys) : new Map<string, unknown>()

  return {
    relationships: get('relationships', []),
    profiles: profiles.map((p) => ({ ...p, audit: (extra.get(K.audit(p.id)) as AuditEntry[] | undefined) ?? [] })),
    rules: { ...empty.rules, ...get('rules', empty.rules) },
    reports: reports.map(({ hasSnapshot, ...r }) => {
      const snapshot = hasSnapshot ? (extra.get(K.reportSnapshot(r.id)) as SimulationResult | undefined) : undefined
      return snapshot ? { ...r, snapshot } : r
    }),
    decisions: get('decisions', []),
    issues: get('issues', []),
    activity: get('activity', []),
    created: get('created', []),
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Persists what changed between `before` and `after`.
 * @returns the names of the collections that changed — the patch to send the client.
 */
export async function saveWorkspace(
  kv: KV,
  before: WorkspaceState,
  after: WorkspaceState,
  opts: { skip?: (keyof WorkspaceState)[] } = {},
): Promise<(keyof WorkspaceState)[]> {
  const skip = new Set(opts.skip ?? [])
  const writes: { key: string; value: unknown }[] = []
  const changed: (keyof WorkspaceState)[] = []

  for (const c of COLLECTIONS) {
    if (same(before[c], after[c])) continue
    changed.push(c)
    if (skip.has(c)) continue
    switch (c) {
      case 'profiles': {
        const prev = new Map(before.profiles.map((p) => [p.id, p]))
        writes.push({ key: K.profiles, value: after.profiles.map(({ audit: _audit, ...p }) => p) })
        for (const p of after.profiles) {
          if (!same(prev.get(p.id)?.audit, p.audit)) {
            assertKeyPart(p.id, 'profile id')
            writes.push({ key: K.audit(p.id), value: p.audit })
          }
        }
        break
      }
      case 'reports': {
        const prev = new Map(before.reports.map((r) => [r.id, r]))
        writes.push({
          key: K.reports,
          value: after.reports.map(({ snapshot, ...r }) => (snapshot ? { ...r, hasSnapshot: true } : r)),
        })
        for (const r of after.reports) {
          if (r.snapshot && !same(prev.get(r.id)?.snapshot, r.snapshot)) {
            assertKeyPart(r.id, 'report id')
            writes.push({ key: K.reportSnapshot(r.id), value: r.snapshot })
          }
        }
        break
      }
      case 'activity':
        writes.push({ key: K.activity, value: after.activity.slice(0, ACTIVITY_CAP) })
        break
      case 'created':
        writes.push({ key: K.created, value: after.created.slice(-CREATED_CAP) })
        break
      default:
        writes.push({ key: K[c], value: after[c] })
    }
  }
  if (writes.length) await kv.setMany(writes)
  return changed
}

/** The changed collections of `after`, trimmed the way storage trims them. */
export function patchOf(after: WorkspaceState, changed: (keyof WorkspaceState)[]): Partial<WorkspaceState> {
  const patch: Partial<WorkspaceState> = {}
  for (const c of changed) {
    if (c === 'activity') patch.activity = after.activity.slice(0, ACTIVITY_CAP)
    else if (c === 'created') patch.created = after.created.slice(-CREATED_CAP)
    else (patch as Record<string, unknown>)[c] = after[c]
  }
  return patch
}

/** Remembers display names of people who write, so activity and audit can name them. */
export async function rememberName(kv: KV, accountId: string, name: string) {
  const dir = (await kv.get<Record<string, string>>(K.directory)) ?? {}
  if (dir[accountId] === name) return
  dir[accountId] = name
  await kv.set(K.directory, dir)
}
